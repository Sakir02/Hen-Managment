import io
from datetime import date
from decimal import Decimal
from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.batches.models import Batch, BatchItem, BatchPhoto
from apps.billing.models import Bill
from apps.customers.models import Customer
from apps.notifications.models import WhatsAppLog


def _dummy_image(name="photo.jpg"):
    buf = io.BytesIO()
    Image.new("RGB", (10, 10), color="blue").save(buf, format="JPEG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/jpeg")


class Stage6BillingAndWhatsAppTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="owner6", phone="+919800000001", full_name="Owner", password="Password123!", role=User.Role.ADMIN
        )
        self.cutter = User.objects.create_user(
            username="cutter6", phone="+919800000002", full_name="Cutter", password="Password123!", role=User.Role.USER
        )
        self.customer = Customer.objects.create(
            name="Royal Kitchen", whatsapp_number="+919811111111", preference=Customer.Preference.BOTH
        )
        self.batch = Batch.objects.create(
            batch_code="B-20261206-901",
            batch_date=date(2026, 12, 6),
            customer=self.customer,
            assigned_user=self.cutter,
            created_by=self.admin,
        )
        BatchItem.objects.create(
            batch=self.batch,
            hen_type=BatchItem.HenType.MARGA,
            hen_count=2,
            before_cutting_weight_kg=Decimal("5.200"),
            after_cutting_weight_kg=Decimal("4.100"),
            selling_rate_per_kg=Decimal("220.00"),
        )
        BatchItem.objects.create(
            batch=self.batch,
            hen_type=BatchItem.HenType.MARGEE,
            hen_count=1,
            before_cutting_weight_kg=Decimal("2.400"),
            after_cutting_weight_kg=Decimal("1.900"),
            selling_rate_per_kg=Decimal("250.00"),
        )

    def _auth(self, user):
        r = self.client.post(reverse("auth-login"), {"username": user.username, "password": "Password123!"}, format="json")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")

    def test_submit_requires_before_and_after_photos_and_calculates_bill(self):
        self._auth(self.cutter)
        # Missing before-cutting photo -> 400
        resp = self.client.post(reverse("batch-submit", args=[self.batch.id]))
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

        # Upload before-cutting photo
        BatchPhoto.objects.create(
            batch=self.batch, photo_stage=BatchPhoto.PhotoStage.BEFORE_CUTTING, image=_dummy_image("b.jpg"), uploaded_by=self.cutter
        )

        with self.captureOnCommitCallbacks(execute=True):
            resp2 = self.client.post(reverse("batch-submit", args=[self.batch.id]))
        self.assertEqual(resp2.status_code, status.HTTP_200_OK)

        bill = Bill.objects.get(batch=self.batch)
        # Brief example: 5.2 * 220 = 1144.00; 2.4 * 250 = 600.00; combined = 1744.00
        self.assertEqual(bill.marga_amount, Decimal("1144.00"))
        self.assertEqual(bill.margee_amount, Decimal("600.00"))
        self.assertEqual(bill.net_payable, Decimal("1744.00"))

        # WhatsApp log created (fails gracefully when .env Meta tokens are empty)
        wa_log = WhatsAppLog.objects.get(batch=self.batch)
        self.assertEqual(wa_log.status, WhatsAppLog.Status.FAILED)
        self.assertEqual(wa_log.error_code, "WHATSAPP_NOT_CONFIGURED")

        # Partial payment & adjustment by Admin
        self._auth(self.admin)
        pay_resp = self.client.post(
            reverse("payment-list-create"),
            {
                "customer": self.customer.id,
                "bill": bill.id,
                "payment_date": "2026-12-06T12:00:00Z",
                "amount": "1000.00",
                "method": "UPI",
            },
            format="json",
        )
        self.assertEqual(pay_resp.status_code, status.HTTP_201_CREATED)
        bill.refresh_from_db()
        self.assertEqual(bill.status, Bill.Status.PARTIAL)
        self.assertEqual(bill.paid_amount, Decimal("1000.00"))

        ledger = self.client.get(reverse("customer-ledger", args=[self.customer.id]))
        self.assertEqual(ledger.data["summary"]["outstanding_balance"], "744.00")

        # Traceable bill adjustment (+50.00 -> net_payable 1794.00)
        adj_resp = self.client.post(
            reverse("bill-adjustment-create", args=[bill.id]),
            {"adjustment_amount": "50.00", "reason": "Extra cleaning charge"},
            format="json",
        )
        self.assertEqual(adj_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(adj_resp.data["net_payable"], "1794.00")

        # Payment reversal restores outstanding balance to 1794.00
        pay_id = pay_resp.data["id"]
        rev_resp = self.client.post(
            reverse("payment-reverse", args=[pay_id]),
            {"reversal_reason": "Entered by mistake"},
            format="json",
        )
        self.assertEqual(rev_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(rev_resp.data["reversed_by"], self.admin.id)
        self.assertIsNotNone(rev_resp.data["reversed_at"])
        bill.refresh_from_db()
        self.assertEqual(bill.status, Bill.Status.UNPAID)
        self.assertEqual(bill.paid_amount, Decimal("0.00"))

        # Invalid dashboard date returns 400 instead of 500
        bad_date = self.client.get(reverse("dashboard-summary") + "?date=not-a-date")
        self.assertEqual(bad_date.status_code, status.HTTP_400_BAD_REQUEST)

        # Security: User cannot access billing, payments, ledger, or whatsapp logs
        self._auth(self.cutter)
        self.assertEqual(self.client.get(reverse("bill-list")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(reverse("payment-list-create")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(reverse("customer-ledger", args=[self.customer.id])).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(reverse("whatsapp-log-list")).status_code, status.HTTP_403_FORBIDDEN)
