from datetime import date
from decimal import Decimal
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.batches.models import Batch, BatchItem
from apps.customers.models import Customer
from apps.purchases.models import Purchase


class Stage3ApiTests(APITestCase):
    """Tests for Stage 3: Auth, RBAC, Customers, Purchases, Rates, and Batch Allocation."""

    def setUp(self):
        self.admin = User.objects.create_user(
            username="owner",
            phone="+919876543210",
            full_name="Business Owner",
            password="StrongPass123!",
            role=User.Role.ADMIN,
        )
        self.cutter = User.objects.create_user(
            username="cutter1",
            phone="+919876543211",
            full_name="Raju Cutter",
            password="StrongPass123!",
            role=User.Role.USER,
        )
        self.other_cutter = User.objects.create_user(
            username="cutter2",
            phone="+919876543212",
            full_name="Suresh Cutter",
            password="StrongPass123!",
            role=User.Role.USER,
        )
        self.customer = Customer.objects.create(
            name="Hotel Taj",
            whatsapp_number="+919988776655",
            preference=Customer.Preference.BOTH,
        )
        self.purchase = Purchase.objects.create(
            purchase_date=date(2026, 12, 6),
            marga_count=20,
            marga_total_weight_kg=Decimal("50.000"),
            marga_cost_per_kg=Decimal("160.00"),
            margee_count=15,
            margee_total_weight_kg=Decimal("30.000"),
            margee_cost_per_kg=Decimal("180.00"),
            created_by=self.admin,
        )

    def _auth_as(self, user):
        resp = self.client.post(
            reverse("auth-login"),
            {"username": user.username, "password": "StrongPass123!"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.data['access']}")

    def test_user_cannot_access_admin_endpoints(self):
        self._auth_as(self.cutter)
        self.assertEqual(self.client.get(reverse("customer-list-create")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(reverse("purchase-list-create")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(reverse("admin-user-list-create")).status_code, status.HTTP_403_FORBIDDEN)

    def test_batch_allocation_and_rbac_field_hiding(self):
        self._auth_as(self.admin)
        payload = {
            "batch_date": "2026-12-06",
            "customer_id": self.customer.id,
            "assigned_user_id": self.cutter.id,
            "items": [
                {
                    "hen_type": "MARGA",
                    "hen_count": 2,
                    "before_cutting_weight_kg": "5.200",
                    "selling_rate_per_kg": "220.00",
                    "purchase_id": self.purchase.id,
                },
                {
                    "hen_type": "MARGEE",
                    "hen_count": 1,
                    "before_cutting_weight_kg": "2.400",
                    "selling_rate_per_kg": "250.00",
                    "purchase_id": self.purchase.id,
                },
            ],
        }
        resp = self.client.post(reverse("batch-list-create"), payload, format="json")
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        batch_id = resp.data["id"]
        # 5.2 * 220 + 2.4 * 250 = 1144.00 + 600.00 = 1744.00
        self.assertEqual(resp.data["estimated_total"], "1744.00")

        # Assigned cutter sees batch, but phone and rates are hidden
        self._auth_as(self.cutter)
        user_resp = self.client.get(reverse("batch-detail", args=[batch_id]))
        self.assertEqual(user_resp.status_code, status.HTTP_200_OK)
        self.assertIsNone(user_resp.data["customer"]["whatsapp_number"])
        self.assertIsNone(user_resp.data["items"][0]["selling_rate_per_kg"])
        self.assertIsNone(user_resp.data["items"][0]["line_amount"])

        # Unassigned cutter cannot access this batch
        self._auth_as(self.other_cutter)
        other_resp = self.client.get(reverse("batch-detail", args=[batch_id]))
        self.assertEqual(other_resp.status_code, status.HTTP_403_FORBIDDEN)

        # Purchase total & profit snapshot auto-calculated
        # Purchase: 50*160 + 30*180 = 8000 + 5400 = 13400.00
        self.assertEqual(self.purchase.total_purchase_amount, Decimal("13400.00"))
        marga_item = BatchItem.objects.get(batch_id=batch_id, hen_type="MARGA")
        # Profit: (220 - 160) * 5.2 = 312.00
        self.assertEqual(marga_item.profit_amount, Decimal("312.00"))

        # Duplicate customer WhatsApp number rejected
        self._auth_as(self.admin)
        dup_cust = self.client.post(
            reverse("customer-list-create"),
            {"name": "Duplicate", "whatsapp_number": "+919988776655", "preference": "BOTH"},
            format="json",
        )
        self.assertEqual(dup_cust.status_code, status.HTTP_400_BAD_REQUEST)
