import io
from datetime import date
from decimal import Decimal
from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.batches.models import Batch, BatchPhoto, HenRate, HenRateHistory
from apps.billing.models import Bill
from apps.customers.models import Customer


def _dummy_img(name="p.jpg"):
    buf = io.BytesIO()
    Image.new("RGB", (10, 10), color="green").save(buf, format="JPEG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/jpeg")


class HenRateManagementTests(APITestCase):
    """Covers all 6 Admin-Only Hen Rate Management test requirements."""

    def setUp(self):
        self.admin = User.objects.create_user(
            username="rate_admin", phone="+919800000201", full_name="Rate Admin", password="Password123!", role=User.Role.ADMIN
        )
        self.cutter = User.objects.create_user(
            username="rate_user", phone="+919800000202", full_name="Rate Cutter", password="Password123!", role=User.Role.USER
        )
        self.customer = Customer.objects.create(
            name="Fresh Mart", whatsapp_number="+919800000299", preference=Customer.Preference.BOTH
        )

    def _auth(self, user):
        r = self.client.post(reverse("auth-login"), {"username": user.username, "password": "Password123!"}, format="json")
        self.assertEqual(r.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")

    def test_admin_rate_management_permissions_and_bill_snapshot(self):
        self._auth(self.admin)

        # 1. Admin adds Marga and Margee rates (and invalid/negative rate is rejected)
        bad = self.client.post(
            reverse("hen-rate-list-create"),
            {"hen_type": "MARGA", "selling_rate_per_kg": "-10.00", "effective_date": "2026-12-06"},
            format="json",
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)

        r_marga = self.client.post(
            reverse("hen-rate-list-create"),
            {"hen_type": "MARGA", "selling_rate_per_kg": "220.00", "effective_date": "2026-12-06"},
            format="json",
        )
        self.assertEqual(r_marga.status_code, status.HTTP_201_CREATED)
        marga_id = r_marga.data["id"]

        r_margee = self.client.post(
            reverse("hen-rate-list-create"),
            {"hen_type": "MARGEE", "selling_rate_per_kg": "250.00", "effective_date": "2026-12-06"},
            format="json",
        )
        self.assertEqual(r_margee.status_code, status.HTTP_201_CREATED)

        # 2. Admin edits Marga rate -> history records previous (220.00) -> new (230.00)
        upd = self.client.patch(
            reverse("hen-rate-detail", args=[marga_id]),
            {"selling_rate_per_kg": "230.00"},
            format="json",
        )
        self.assertEqual(upd.status_code, status.HTTP_200_OK)
        self.assertEqual(HenRateHistory.objects.filter(hen_rate_id=marga_id).count(), 2)

        # 3 & 4. User cannot view, add, edit, or delete rates via direct API requests
        self._auth(self.cutter)
        self.assertEqual(self.client.get(reverse("hen-rate-list-create")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post(
                reverse("hen-rate-list-create"),
                {"hen_type": "MARGA", "selling_rate_per_kg": "100.00", "effective_date": "2026-12-06"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.patch(
                reverse("hen-rate-detail", args=[marga_id]),
                {"selling_rate_per_kg": "100.00"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(self.client.delete(reverse("hen-rate-detail", args=[marga_id])).status_code, status.HTTP_403_FORBIDDEN)

        # 5. Batch allocated without explicit rate auto-applies current Marga (230) & Margee (250) rates
        self._auth(self.admin)
        b_resp = self.client.post(
            reverse("batch-list-create"),
            {
                "batch_date": "2026-12-06",
                "customer_id": self.customer.id,
                "assigned_user_id": self.cutter.id,
                "items": [
                    {"hen_type": "MARGA", "hen_count": 2, "before_cutting_weight_kg": "5.000"},
                    {"hen_type": "MARGEE", "hen_count": 1, "before_cutting_weight_kg": "2.000"},
                ],
            },
            format="json",
        )
        self.assertEqual(b_resp.status_code, status.HTTP_201_CREATED)
        batch_id = b_resp.data["id"]

        # Set after-cutting weights & photos, then submit
        self.client.patch(
            reverse("batch-detail", args=[batch_id]),
            {
                "items": [
                    {"hen_type": "MARGA", "after_cutting_weight_kg": "4.000"},
                    {"hen_type": "MARGEE", "after_cutting_weight_kg": "1.600"},
                ]
            },
            format="json",
        )
        batch = Batch.objects.get(pk=batch_id)
        BatchPhoto.objects.create(batch=batch, photo_stage="BEFORE_CUTTING", image=_dummy_img("b.jpg"), uploaded_by=self.cutter)
        BatchPhoto.objects.create(batch=batch, photo_stage="AFTER_CUTTING", image=_dummy_img("a.jpg"), uploaded_by=self.cutter)

        with self.captureOnCommitCallbacks(execute=True):
            sub_resp = self.client.post(reverse("batch-submit", args=[batch_id]))
        self.assertEqual(sub_resp.status_code, status.HTTP_200_OK)

        bill = Bill.objects.get(batch=batch)
        # 5.0 * 230 = 1150.00; 2.0 * 250 = 500.00; Total = 1650.00
        self.assertEqual(bill.marga_amount, Decimal("1150.00"))
        self.assertEqual(bill.margee_amount, Decimal("500.00"))
        self.assertEqual(bill.net_payable, Decimal("1650.00"))

        # 6. Admin updates rates later -> previous bill remains unchanged
        self.client.patch(reverse("hen-rate-detail", args=[marga_id]), {"selling_rate_per_kg": "300.00"}, format="json")
        bill.refresh_from_db()
        self.assertEqual(bill.marga_amount, Decimal("1150.00"))
        self.assertEqual(bill.net_payable, Decimal("1650.00"))
