from datetime import date
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.batches.models import Batch
from apps.chat.models import ChatMessage, ChatThread
from apps.customers.models import Customer


class UserManagementTests(APITestCase):
    """Covers all 10 User Management test scenarios from the specification."""

    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin_mgr",
            phone="+919800000100",
            full_name="Owner Admin",
            password="AdminPass123!",
            role=User.Role.ADMIN,
        )
        self.customer = Customer.objects.create(
            name="City Grill", whatsapp_number="+919800000199", preference=Customer.Preference.BOTH
        )

    def _login(self, username, password):
        return self.client.post(reverse("auth-login"), {"username": username, "password": password}, format="json")

    def _auth(self, username, password):
        r = self._login(username, password)
        self.assertEqual(r.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return r

    def test_full_user_management_lifecycle(self):
        self._auth("admin_mgr", "AdminPass123!")

        # 1. Admin creates a User successfully (role auto-set to USER, active by default)
        create_resp = self.client.post(
            reverse("admin-user-list-create"),
            {
                "full_name": "Kiran Cutter",
                "phone": "+919811223344",
                "username": "kiran_c",
                "password": "UserPass123!",
            },
            format="json",
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        user_id = create_resp.data["id"]
        self.assertEqual(create_resp.data["role"], User.Role.USER)
        self.assertTrue(create_resp.data["is_active"])
        self.assertNotIn("password", create_resp.data)

        # Chat integration: 1:1 ChatThread auto-created
        thread = ChatThread.objects.get(admin=self.admin, user_id=user_id)
        ChatMessage.objects.create(thread=thread, sender=self.admin, message_type="TEXT", body_text="Welcome Kiran")

        # 2. Duplicate username is rejected
        dup_resp = self.client.post(
            reverse("admin-user-list-create"),
            {
                "full_name": "Another",
                "phone": "+919811223355",
                "username": "kiran_c",
                "password": "UserPass123!",
            },
            format="json",
        )
        self.assertEqual(dup_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Invalid mobile number is rejected
        bad_phone = self.client.post(
            reverse("admin-user-list-create"),
            {
                "full_name": "Bad Phone",
                "phone": "abc123",
                "username": "badphone_u",
                "password": "UserPass123!",
            },
            format="json",
        )
        self.assertEqual(bad_phone.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Created User can log in (same endpoint used by mobile app) & logout blacklists refresh token
        login_res = self._auth("kiran_c", "UserPass123!")
        logout_res = self.client.post(reverse("auth-logout"), {"refresh": login_res.data["refresh"]}, format="json")
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.client.post(reverse("auth-refresh"), {"refresh": login_res.data["refresh"]}, format="json").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self._auth("kiran_c", "UserPass123!")

        # 5. User cannot access Admin User Management
        self.assertEqual(self.client.get(reverse("admin-user-list-create")).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post(reverse("admin-user-reset-password", args=[user_id]), {"generate_temp_password": True}).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # 6. Admin can edit User details
        self._auth("admin_mgr", "AdminPass123!")
        edit_resp = self.client.patch(
            reverse("admin-user-detail", args=[user_id]),
            {"full_name": "Kiran Updated", "phone": "+919811223345"},
            format="json",
        )
        self.assertEqual(edit_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(edit_resp.data["full_name"], "Kiran Updated")

        # Assign a batch to Kiran before deactivation
        batch_resp = self.client.post(
            reverse("batch-list-create"),
            {
                "batch_date": str(date(2026, 12, 6)),
                "customer_id": self.customer.id,
                "assigned_user_id": user_id,
                "items": [{"hen_type": "MARGA", "hen_count": 2, "selling_rate_per_kg": "220.00"}],
            },
            format="json",
        )
        self.assertEqual(batch_resp.status_code, status.HTTP_201_CREATED)

        # 7. Admin resets User password (temp password) -> old fails, new works
        reset_resp = self.client.post(
            reverse("admin-user-reset-password", args=[user_id]),
            {"generate_temp_password": True},
            format="json",
        )
        self.assertEqual(reset_resp.status_code, status.HTTP_200_OK)
        temp_pw = reset_resp.data["temporary_password"]
        self.assertEqual(self._login("kiran_c", "UserPass123!").status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self._login("kiran_c", temp_pw).status_code, status.HTTP_200_OK)

        # Deactivate User
        self._auth("admin_mgr", "AdminPass123!")
        deact = self.client.patch(reverse("admin-user-detail", args=[user_id]), {"is_active": False}, format="json")
        self.assertEqual(deact.status_code, status.HTTP_200_OK)
        self.assertFalse(deact.data["is_active"])

        # 8. Inactive User cannot log in
        self.assertEqual(self._login("kiran_c", temp_pw).status_code, status.HTTP_401_UNAUTHORIZED)

        # 9. Inactive User does not appear in ACTIVE filter and cannot be assigned new batches
        active_list = self.client.get(reverse("admin-user-list-create") + "?status=ACTIVE&role=USER")
        self.assertFalse(any(u["id"] == user_id for u in active_list.data["results"]))
        bad_assign = self.client.post(
            reverse("batch-list-create"),
            {
                "batch_date": str(date(2026, 12, 6)),
                "customer_id": self.customer.id,
                "assigned_user_id": user_id,
                "items": [{"hen_type": "MARGA", "hen_count": 1, "selling_rate_per_kg": "220.00"}],
            },
            format="json",
        )
        self.assertEqual(bad_assign.status_code, status.HTTP_400_BAD_REQUEST)

        # 10. Existing batches and chat history remain preserved after deactivation
        detail = self.client.get(reverse("admin-user-detail", args=[user_id]))
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(len(detail.data["assigned_batches"]), 1)
        self.assertTrue(Batch.objects.filter(assigned_user_id=user_id).exists())
        self.assertTrue(ChatMessage.objects.filter(thread=thread, body_text="Welcome Kiran").exists())
