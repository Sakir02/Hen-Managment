import io
from datetime import date
from decimal import Decimal
from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.batches.models import HenRate
from apps.billing.models import Bill
from apps.customers.models import Customer


def _img(name="test.jpg"):
    buf = io.BytesIO()
    Image.new("RGB", (12, 12), color="red").save(buf, format="JPEG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/jpeg")


class EndToEndMobileWorkflowTests(APITestCase):
    """Part 7 E2E workflow: Customer Assignment -> Mobile Batch Creation -> Photos -> Submit -> Bill -> Payment."""

    def setUp(self):
        self.admin = User.objects.create_user(
            username="e2e_admin", phone="+919800000301", full_name="E2E Admin", password="Password123!", role=User.Role.ADMIN
        )
        self.cutter = User.objects.create_user(
            username="e2e_cutter", phone="+919800000302", full_name="E2E Cutter", password="Password123!", role=User.Role.USER
        )
        HenRate.objects.create(
            hen_type="MARGA", selling_rate_per_kg=Decimal("220.00"), effective_date=date(2026, 12, 1), created_by=self.admin
        )
        HenRate.objects.create(
            hen_type="MARGEE", selling_rate_per_kg=Decimal("250.00"), effective_date=date(2026, 12, 1), created_by=self.admin
        )

    def _auth(self, user):
        r = self.client.post(reverse("auth-login"), {"username": user.username, "password": "Password123!"}, format="json")
        self.assertEqual(r.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")

    def test_complete_e2e_customer_assignment_and_mobile_batch_workflow(self):
        # 1. Admin creates 2 customers on Web; assigns only Customer 1 to Cutter
        self._auth(self.admin)
        c1 = self.client.post(
            reverse("customer-list-create"),
            {"name": "Assigned Hotel", "whatsapp_number": "+919800000311", "preference": "BOTH"},
            format="json",
        ).data
        c2 = self.client.post(
            reverse("customer-list-create"),
            {"name": "Unassigned Cafe", "whatsapp_number": "+919800000312", "preference": "MARGA"},
            format="json",
        ).data

        # 2. Admin assigns Customer 1 to Cutter
        assign_resp = self.client.post(
            reverse("customer-assignment-list-create"),
            {"customer": c1["id"], "assigned_user": self.cutter.id},
            format="json",
        )
        self.assertEqual(assign_resp.status_code, status.HTTP_201_CREATED)

        # 3 & 4. Cutter logs in on mobile -> sees only Assigned Hotel; cannot assign customers
        self._auth(self.cutter)
        my_assigns = self.client.get(reverse("customer-assignment-list-create"))
        self.assertEqual(my_assigns.status_code, status.HTTP_200_OK)
        self.assertEqual(len(my_assigns.data["results"]), 1)
        self.assertEqual(my_assigns.data["results"][0]["customer"], c1["id"])
        self.assertIsNone(my_assigns.data["results"][0]["customer_detail"]["whatsapp_number"])

        self.assertEqual(
            self.client.post(
                reverse("customer-assignment-list-create"),
                {"customer": c2["id"], "assigned_user": self.cutter.id},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Cutter cannot create batch for unassigned customer or pass custom rates
        self.assertEqual(
            self.client.post(
                reverse("batch-list-create"),
                {"batch_date": "2026-12-15", "customer_id": c2["id"], "items": [{"hen_type": "MARGA", "hen_count": 1}]},
                format="json",
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.post(
                reverse("batch-list-create"),
                {
                    "batch_date": "2026-12-15",
                    "customer_id": c1["id"],
                    "items": [{"hen_type": "MARGA", "hen_count": 1, "selling_rate_per_kg": "10.00"}],
                },
                format="json",
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # 5 & 6. Cutter creates Marga+Margee batch for assigned customer with before-cutting weights
        b_resp = self.client.post(
            reverse("batch-list-create"),
            {
                "batch_date": "2026-12-15",
                "customer_id": c1["id"],
                "items": [
                    {"hen_type": "MARGA", "hen_count": 2, "before_cutting_weight_kg": "5.200"},
                    {"hen_type": "MARGEE", "hen_count": 1, "before_cutting_weight_kg": "2.400"},
                ],
            },
            format="json",
        )
        self.assertEqual(b_resp.status_code, status.HTTP_201_CREATED)
        batch_id = b_resp.data["id"]

        # Update after-cutting weights
        self.client.patch(
            reverse("batch-detail", args=[batch_id]),
            {
                "items": [
                    {"hen_type": "MARGA", "after_cutting_weight_kg": "4.200"},
                    {"hen_type": "MARGEE", "after_cutting_weight_kg": "1.950"},
                ]
            },
            format="json",
        )

        # 7. Upload before & after cutting photos
        self.assertEqual(
            self.client.post(
                reverse("batch-photo-upload", args=[batch_id]),
                {"photo_stage": "BEFORE_CUTTING", "hen_type": "COMBINED", "image": _img("before.jpg")},
                format="multipart",
            ).status_code,
            status.HTTP_201_CREATED,
        )
        self.assertEqual(
            self.client.post(
                reverse("batch-photo-upload", args=[batch_id]),
                {"photo_stage": "AFTER_CUTTING", "hen_type": "COMBINED", "image": _img("after.jpg")},
                format="multipart",
            ).status_code,
            status.HTTP_201_CREATED,
        )

        # 8. Submit batch
        with self.captureOnCommitCallbacks(execute=True):
            sub = self.client.post(reverse("batch-submit", args=[batch_id]))
        self.assertEqual(sub.status_code, status.HTTP_200_OK)

        # Cutter updates profile photo & name
        prof_resp = self.client.patch(
            reverse("user-profile"),
            {"full_name": "E2E Cutter Updated", "profile_photo": _img("avatar.jpg")},
            format="multipart",
        )
        self.assertEqual(prof_resp.status_code, status.HTTP_200_OK)
        self.assertIn("avatar", prof_resp.data["profile_photo"])

        # 9-13. Admin verifies bill, records payment, checks balance
        self._auth(self.admin)
        bill = Bill.objects.get(batch_id=batch_id)
        self.assertEqual(bill.net_payable, Decimal("1744.00"))
        self.client.post(
            reverse("payment-list-create"),
            {"customer": c1["id"], "bill": bill.id, "payment_date": "2026-12-15T15:00:00Z", "amount": "744.00", "method": "CASH"},
            format="json",
        )
        ledger = self.client.get(reverse("customer-ledger", args=[c1["id"]]))
        self.assertEqual(ledger.data["summary"]["outstanding_balance"], "1000.00")
        self.assertEqual(len(ledger.data["orders"]), 1)

        # Customer list shows live synchronized totals
        cust_list = self.client.get(reverse("customer-list-create"))
        c1_row = next(r for r in cust_list.data["results"] if r["id"] == c1["id"])
        self.assertEqual(c1_row["total_billed"], "1744.00")
        self.assertEqual(c1_row["total_paid"], "744.00")
        self.assertEqual(c1_row["outstanding_balance"], "1000.00")
        self.assertEqual(c1_row["order_count"], 1)

        # Duplicate payment within 10s is rejected with 409 Conflict
        dup_pay = self.client.post(
            reverse("payment-list-create"),
            {"customer": c1["id"], "bill": bill.id, "payment_date": "2026-12-15T15:00:00Z", "amount": "744.00", "method": "CASH"},
            format="json",
        )
        self.assertEqual(dup_pay.status_code, status.HTTP_409_CONFLICT)
