import io
import tempfile
from datetime import date
from decimal import Decimal
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.batches.models import BatchItem, HenRate
from apps.billing.models import Payment
from apps.customers.models import Customer, CustomerAssignment


def _jpeg(name="p.jpg"):
    buf = io.BytesIO()
    Image.new("RGB", (32, 32), color="teal").save(buf, format="JPEG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/jpeg")


TEMP_MEDIA = tempfile.mkdtemp()


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class CombinedCustomersAndPaymentsTests(APITestCase):
    """Tests Customer CRUD, enriched order history, partial/full payments, idempotency, and RBAC."""

    def setUp(self):
        self.admin = User.objects.create_user(
            username="cp_admin", phone="+919700000101", full_name="Owner Admin", password="Password123!", role=User.Role.ADMIN
        )
        self.cutter = User.objects.create_user(
            username="cp_cutter", phone="+919700000102", full_name="Cutting Staff", password="Password123!", role=User.Role.USER
        )
        HenRate.objects.create(
            hen_type=BatchItem.HenType.MARGA,
            selling_rate_per_kg=Decimal("250.00"),
            effective_date=date(2026, 1, 1),
            is_active=True,
            created_by=self.admin,
        )
        HenRate.objects.create(
            hen_type=BatchItem.HenType.MARGEE,
            selling_rate_per_kg=Decimal("250.00"),
            effective_date=date(2026, 1, 1),
            is_active=True,
            created_by=self.admin,
        )

    def _login(self, user):
        resp = self.client.post(
            reverse("auth-login"),
            {"username": user.username, "password": "Password123!"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")

    def test_admin_customer_crud_order_history_partial_full_payments_and_idempotency(self):
        self._login(self.admin)

        # Add customer
        c_resp = self.client.post(
            reverse("customer-list-create"),
            {"name": "Star Biryani", "whatsapp_number": "+919711111111", "address": "Main Road", "preference": "BOTH"},
            format="json",
        )
        self.assertEqual(c_resp.status_code, status.HTTP_201_CREATED)
        cid = c_resp.data["id"]

        # Edit customer
        u_resp = self.client.patch(
            reverse("customer-detail", kwargs={"pk": cid}),
            {"name": "Star Biryani Palace", "address": "Market Square"},
            format="json",
        )
        self.assertEqual(u_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(u_resp.data["name"], "Star Biryani Palace")

        # Assign to cutter so cutter creates a batch totaling ₹5,000.00 (10 kg + 10 kg at 250/kg)
        CustomerAssignment.objects.create(
            customer_id=cid, assigned_user=self.cutter, assigned_by=self.admin, is_active=True
        )
        self._login(self.cutter)
        b_resp = self.client.post(
            reverse("batch-list-create"),
            {
                "batch_date": "2026-12-15",
                "customer_id": cid,
                "items": [
                    {"hen_type": "MARGA", "weight_entries": ["4.000", "6.000"]},
                    {"hen_type": "MARGEE", "weight_entries": ["5.000", "5.000"]},
                ],
            },
            format="json",
        )
        self.assertEqual(b_resp.status_code, status.HTTP_201_CREATED)
        bid = b_resp.data["id"]

        self.client.patch(
            reverse("batch-detail", kwargs={"pk": bid}),
            {
                "items": [
                    {"hen_type": "MARGA", "after_cutting_weight_kg": "8.000"},
                    {"hen_type": "MARGEE", "after_cutting_weight_kg": "8.000"},
                ]
            },
            format="json",
        )
        self.client.post(
            reverse("batch-photo-upload", kwargs={"pk": bid}),
            {"photo_stage": "BEFORE_CUTTING", "hen_type": "COMBINED", "image": _jpeg("before.jpg")},
            format="multipart",
        )
        self.client.post(
            reverse("batch-photo-upload", kwargs={"pk": bid}),
            {"photo_stage": "AFTER_CUTTING", "hen_type": "COMBINED", "image": _jpeg("after.jpg")},
            format="multipart",
        )
        with self.captureOnCommitCallbacks(execute=True), patch("apps.notifications.services.dispatch_whatsapp_for_batch"):
            sub_resp = self.client.post(reverse("batch-submit", kwargs={"pk": bid}))
        self.assertEqual(sub_resp.status_code, status.HTTP_200_OK)

        # Admin views Customer Ledger -> verify enriched orders (items, weights, rates, bill amount, photos) + ₹5,000 total
        self._login(self.admin)
        led1 = self.client.get(reverse("customer-ledger", kwargs={"pk": cid}))
        self.assertEqual(led1.status_code, status.HTTP_200_OK)
        self.assertEqual(led1.data["summary"]["total_billed"], "5000.00")
        self.assertEqual(led1.data["summary"]["outstanding_balance"], "5000.00")
        order = led1.data["orders"][0]
        self.assertEqual(order["bill_amount"], "5000.00")
        self.assertEqual(order["combined_before_weight_kg"], "20.000")
        self.assertEqual(len(order["photos"]), 2)
        self.assertEqual(len(order["items"][0]["weight_entries"]), 2)
        self.assertEqual(order["items"][0]["selling_rate_per_kg"], "250.00")

        # Record partial payment ₹3,000 -> Outstanding ₹2,000
        p1 = self.client.post(
            reverse("payment-list-create"),
            {
                "customer": cid,
                "payment_date": "2026-12-15T12:00:00Z",
                "amount": "3000.00",
                "method": "CASH",
                "notes": "First installment",
                "client_request_id": "pay-req-3000",
            },
            format="json",
        )
        self.assertEqual(p1.status_code, status.HTTP_201_CREATED)

        # Retry with same client_request_id -> prevented (no duplicate)
        p1_dup = self.client.post(
            reverse("payment-list-create"),
            {
                "customer": cid,
                "payment_date": "2026-12-15T12:00:00Z",
                "amount": "3000.00",
                "method": "CASH",
                "notes": "First installment",
                "client_request_id": "pay-req-3000",
            },
            format="json",
        )
        self.assertEqual(p1_dup.status_code, status.HTTP_200_OK)
        self.assertEqual(p1_dup.data["id"], p1.data["id"])
        self.assertEqual(Payment.objects.filter(customer_id=cid).count(), 1)

        # Record ₹1,000 -> Paid ₹4,000, Outstanding ₹1,000
        p2 = self.client.post(
            reverse("payment-list-create"),
            {
                "customer": cid,
                "payment_date": "2026-12-15T13:00:00Z",
                "amount": "1000.00",
                "method": "UPI",
                "reference_no": "UPI12345",
            },
            format="json",
        )
        self.assertEqual(p2.status_code, status.HTTP_201_CREATED)

        led2 = self.client.get(reverse("customer-ledger", kwargs={"pk": cid}))
        self.assertEqual(led2.data["summary"]["total_paid"], "4000.00")
        self.assertEqual(led2.data["summary"]["outstanding_balance"], "1000.00")

        # Record remaining full ₹1,000 -> Paid ₹5,000, Outstanding ₹0.00
        p3 = self.client.post(
            reverse("payment-list-create"),
            {
                "customer": cid,
                "payment_date": "2026-12-15T14:00:00Z",
                "amount": "1000.00",
                "method": "BANK_TRANSFER",
            },
            format="json",
        )
        self.assertEqual(p3.status_code, status.HTTP_201_CREATED)

        # Customer list (shared by Web & Mobile) reflects same synchronized totals
        cust_list = self.client.get(reverse("customer-list-create"), {"search": "Star Biryani"})
        self.assertEqual(cust_list.status_code, status.HTTP_200_OK)
        cust_row = cust_list.data["results"][0]
        self.assertEqual(cust_row["total_billed"], "5000.00")
        self.assertEqual(cust_row["total_paid"], "5000.00")
        self.assertEqual(cust_row["outstanding_balance"], "0.00")

        # Reverse payment 3 -> Outstanding returns to ₹1,000.00
        rev = self.client.post(
            reverse("payment-reverse", kwargs={"pk": p3.data["id"]}),
            {"reversal_reason": "Cheque bounced"},
            format="json",
        )
        self.assertEqual(rev.status_code, status.HTTP_200_OK)
        led3 = self.client.get(reverse("customer-ledger", kwargs={"pk": cid}))
        self.assertEqual(led3.data["summary"]["total_paid"], "4000.00")
        self.assertEqual(led3.data["summary"]["outstanding_balance"], "1000.00")

    def test_cutter_cannot_access_customer_or_payment_endpoints(self):
        cust = Customer.objects.create(name="Blocked Cust", whatsapp_number="+919722222222")
        self._login(self.cutter)

        self.assertEqual(self.client.get(reverse("customer-list-create")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post(reverse("customer-list-create"), {"name": "X", "whatsapp_number": "+919733333333"}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.get(reverse("customer-ledger", kwargs={"pk": cust.id})).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(self.client.get(reverse("payment-list-create")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post(
                reverse("payment-list-create"),
                {"customer": cust.id, "payment_date": "2026-12-15T12:00:00Z", "amount": "100.00", "method": "CASH"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
