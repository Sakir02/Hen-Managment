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
from apps.batches.models import MAX_BATCH_PHOTOS, Batch, BatchItem, BatchWeightEntry, HenRate
from apps.billing.models import Bill
from apps.customers.models import Customer, CustomerAssignment


def _make_jpeg(name: str = "hen.jpg", color=(37, 99, 235)) -> SimpleUploadedFile:
    buf = io.BytesIO()
    img = Image.new("RGB", (64, 64), color=color)
    img.save(buf, format="JPEG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/jpeg")


TEMP_MEDIA = tempfile.mkdtemp()


@override_settings(MEDIA_ROOT=TEMP_MEDIA)
class BatchWeightsAndPhotosTests(APITestCase):
    """Covers individual Marga/Margee weight entries, combined totals, idempotency, and 10-photo enforcement."""

    def setUp(self):
        self.admin = User.objects.create_user(
            username="wp_admin",
            phone="+919800000101",
            full_name="Rate Admin",
            password="StrongPass123!",
            role=User.Role.ADMIN,
        )
        self.cutter = User.objects.create_user(
            username="wp_cutter",
            phone="+919800000102",
            full_name="Cutting Person",
            password="StrongPass123!",
            role=User.Role.USER,
        )
        self.customer = Customer.objects.create(
            name="Hotel Peacock",
            whatsapp_number="+919800000199",
            preference=Customer.Preference.BOTH,
        )
        CustomerAssignment.objects.create(
            customer=self.customer,
            assigned_user=self.cutter,
            assigned_by=self.admin,
            is_active=True,
        )
        self.marga_rate = HenRate.objects.create(
            hen_type=BatchItem.HenType.MARGA,
            selling_rate_per_kg=Decimal("240.00"),
            effective_date=date(2026, 1, 1),
            is_active=True,
            created_by=self.admin,
        )
        self.margee_rate = HenRate.objects.create(
            hen_type=BatchItem.HenType.MARGEE,
            selling_rate_per_kg=Decimal("260.00"),
            effective_date=date(2026, 1, 1),
            is_active=True,
            created_by=self.admin,
        )

    def _login(self, user):
        resp = self.client.post(
            reverse("auth-login"),
            {"username": user.username, "password": "StrongPass123!"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")

    def test_single_and_multiple_marga_margee_weight_entries_and_combined_totals(self):
        self._login(self.cutter)

        # 1. Single Marga weight entry
        resp1 = self.client.post(
            reverse("batch-list-create"),
            {
                "batch_date": "2026-12-15",
                "customer_id": self.customer.id,
                "items": [{"hen_type": "MARGA", "weight_entries": ["2.500"]}],
            },
            format="json",
        )
        self.assertEqual(resp1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp1.data["combined_hen_count"], 1)
        self.assertEqual(resp1.data["combined_before_weight_kg"], "2.500")
        self.assertEqual(len(resp1.data["items"][0]["weight_entries"]), 1)

        # 2, 3, 4. Multiple Marga weights (2.500 + 2.700 + 2.300 = 7.500) + multiple Margee weights (1.850 + 2.150 = 4.000)
        resp2 = self.client.post(
            reverse("batch-list-create"),
            {
                "batch_date": "2026-12-15",
                "customer_id": self.customer.id,
                "client_request_id": "req-combined-1",
                "items": [
                    {"hen_type": "MARGA", "weight_entries": ["2.500", "2.700", "2.300"]},
                    {"hen_type": "MARGEE", "weight_entries": ["1.850", "2.150"]},
                ],
            },
            format="json",
        )
        self.assertEqual(resp2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp2.data["combined_hen_count"], 5)
        self.assertEqual(resp2.data["combined_before_weight_kg"], "11.500")
        by_type = {it["hen_type"]: it for it in resp2.data["items"]}
        self.assertEqual(by_type["MARGA"]["hen_count"], 3)
        self.assertEqual(by_type["MARGA"]["before_cutting_weight_kg"], "7.500")
        self.assertEqual([e["before_cutting_weight_kg"] for e in by_type["MARGA"]["weight_entries"]], ["2.500", "2.700", "2.300"])
        self.assertEqual(by_type["MARGEE"]["hen_count"], 2)
        self.assertEqual(by_type["MARGEE"]["before_cutting_weight_kg"], "4.000")

        # 10. Duplicate submission prevention via client_request_id
        resp_dup = self.client.post(
            reverse("batch-list-create"),
            {
                "batch_date": "2026-12-15",
                "customer_id": self.customer.id,
                "client_request_id": "req-combined-1",
                "items": [
                    {"hen_type": "MARGA", "weight_entries": ["2.500", "2.700", "2.300"]},
                    {"hen_type": "MARGEE", "weight_entries": ["1.850", "2.150"]},
                ],
            },
            format="json",
        )
        self.assertEqual(resp_dup.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp_dup.data["id"], resp2.data["id"])
        self.assertEqual(Batch.objects.filter(client_request_id="req-combined-1").count(), 1)

    def test_cutter_cannot_modify_rates_and_invalid_weights_rejected(self):
        self._login(self.cutter)
        resp_rate = self.client.post(
            reverse("batch-list-create"),
            {
                "batch_date": "2026-12-15",
                "customer_id": self.customer.id,
                "items": [{"hen_type": "MARGA", "weight_entries": ["2.500"], "selling_rate_per_kg": "100.00"}],
            },
            format="json",
        )
        self.assertEqual(resp_rate.status_code, status.HTTP_400_BAD_REQUEST)

        resp_neg = self.client.post(
            reverse("batch-list-create"),
            {
                "batch_date": "2026-12-15",
                "customer_id": self.customer.id,
                "items": [{"hen_type": "MARGA", "weight_entries": ["2.500", "-1.000"]}],
            },
            format="json",
        )
        self.assertEqual(resp_neg.status_code, status.HTTP_400_BAD_REQUEST)

    def test_edit_remove_weights_photo_limit_10_delete_and_submit_bill_preserves_rate(self):
        self._login(self.cutter)
        create_resp = self.client.post(
            reverse("batch-list-create"),
            {
                "batch_date": "2026-12-15",
                "customer_id": self.customer.id,
                "items": [{"hen_type": "MARGA", "weight_entries": ["2.500", "2.700", "2.300"]}],
            },
            format="json",
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        batch_id = create_resp.data["id"]

        # 5. Edit/remove one weight entry (keep 2 weights: 2.500 + 3.000 = 5.500) and set after_cutting weight
        patch_resp = self.client.patch(
            reverse("batch-detail", kwargs={"pk": batch_id}),
            {
                "items": [
                    {
                        "hen_type": "MARGA",
                        "weight_entries": ["2.500", "3.000"],
                        "after_cutting_weight_kg": "4.200",
                    }
                ]
            },
            format="json",
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_resp.data["combined_hen_count"], 2)
        self.assertEqual(patch_resp.data["combined_before_weight_kg"], "5.500")
        self.assertEqual(BatchWeightEntry.objects.filter(batch_id=batch_id).count(), 2)

        # 6. Upload 9 before-cutting + 1 after-cutting photo = 10 total photos
        before_files = [_make_jpeg(f"before_{i}.jpg") for i in range(9)]
        up_before = self.client.post(
            reverse("batch-photo-upload", kwargs={"pk": batch_id}),
            {"photo_stage": "BEFORE_CUTTING", "hen_type": "COMBINED", "images": before_files},
            format="multipart",
        )
        self.assertEqual(up_before.status_code, status.HTTP_201_CREATED)
        self.assertEqual(up_before.data["photo_count"], 9)

        up_after = self.client.post(
            reverse("batch-photo-upload", kwargs={"pk": batch_id}),
            {"photo_stage": "AFTER_CUTTING", "hen_type": "COMBINED", "image": _make_jpeg("after_1.jpg")},
            format="multipart",
        )
        self.assertEqual(up_after.status_code, status.HTTP_201_CREATED)
        self.assertEqual(up_after.data["photo_count"], MAX_BATCH_PHOTOS)

        # 7. Attempt to upload 11th photo -> rejected 400
        up_11 = self.client.post(
            reverse("batch-photo-upload", kwargs={"pk": batch_id}),
            {"photo_stage": "AFTER_CUTTING", "hen_type": "COMBINED", "image": _make_jpeg("extra_11.jpg")},
            format="multipart",
        )
        self.assertEqual(up_11.status_code, status.HTTP_400_BAD_REQUEST)

        # 8. Delete one photo before submission -> now 9/10, then upload a replacement photo -> 10/10
        photo_to_del = up_before.data["photos"][0]["id"]
        del_resp = self.client.delete(reverse("batch-photo-delete", kwargs={"pk": batch_id, "photo_id": photo_to_del}))
        self.assertEqual(del_resp.status_code, status.HTTP_204_NO_CONTENT)

        up_replacement = self.client.post(
            reverse("batch-photo-upload", kwargs={"pk": batch_id}),
            {"photo_stage": "AFTER_CUTTING", "hen_type": "COMBINED", "image": _make_jpeg("after_2.jpg")},
            format="multipart",
        )
        self.assertEqual(up_replacement.status_code, status.HTTP_201_CREATED)
        self.assertEqual(up_replacement.data["photo_count"], 10)

        # 9. Reopen batch detail and submit; verify persisted weights/photos & bill snapshot
        reopen = self.client.get(reverse("batch-detail", kwargs={"pk": batch_id}))
        self.assertEqual(reopen.status_code, status.HTTP_200_OK)
        self.assertEqual(reopen.data["photo_count"], 10)
        self.assertEqual(len(reopen.data["items"][0]["weight_entries"]), 2)

        with self.captureOnCommitCallbacks(execute=True), patch("apps.notifications.services.dispatch_whatsapp_for_batch") as mock_wa:
            submit_resp = self.client.post(reverse("batch-submit", kwargs={"pk": batch_id}))
        self.assertEqual(submit_resp.status_code, status.HTTP_200_OK)
        mock_wa.assert_called_once()

        # Verify bill total: 5.500 kg * 240.00 = 1320.00
        bill = Bill.objects.get(batch_id=batch_id)
        self.assertEqual(bill.total_amount, Decimal("1320.00"))

        # Update HenRate as Admin afterwards and confirm existing bill stays unchanged
        self._login(self.admin)
        self.client.patch(
            reverse("hen-rate-detail", kwargs={"pk": self.marga_rate.id}),
            {"selling_rate_per_kg": "300.00"},
            format="json",
        )
        bill.refresh_from_db()
        self.assertEqual(bill.total_amount, Decimal("1320.00"))
