import io
from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User


class Stage7ChatTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="owner7", phone="+919800000011", full_name="Owner", password="Password123!", role=User.Role.ADMIN
        )
        self.user1 = User.objects.create_user(
            username="cutter7a", phone="+919800000012", full_name="Cutter A", password="Password123!", role=User.Role.USER
        )
        self.user2 = User.objects.create_user(
            username="cutter7b", phone="+919800000013", full_name="Cutter B", password="Password123!", role=User.Role.USER
        )

    def _auth(self, user):
        r = self.client.post(reverse("auth-login"), {"username": user.username, "password": "Password123!"}, format="json")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")

    def test_strict_one_to_one_chat_isolation_and_media(self):
        # User 1 lists threads -> gets only 1:1 thread with Admin
        self._auth(self.user1)
        t_resp = self.client.get(reverse("chat-thread-list"))
        self.assertEqual(t_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(t_resp.data["results"]), 1)
        thread_id = t_resp.data["results"][0]["id"]

        # Send text message with client_temp_id and verify retry deduplication
        m1 = self.client.post(
            reverse("chat-message-list-create", args=[thread_id]),
            {"message_type": "TEXT", "body_text": "Ready for next batch", "client_temp_id": "tmp-123"},
            format="json",
        )
        self.assertEqual(m1.status_code, status.HTTP_201_CREATED)
        m1_dup = self.client.post(
            reverse("chat-message-list-create", args=[thread_id]),
            {"message_type": "TEXT", "body_text": "Ready for next batch", "client_temp_id": "tmp-123"},
            format="json",
        )
        self.assertEqual(m1_dup.status_code, status.HTTP_200_OK)
        self.assertEqual(m1_dup.data["id"], m1.data["id"])

        # User 2 cannot read or post in User 1's thread (403 Forbidden)
        self._auth(self.user2)
        forbidden = self.client.get(reverse("chat-message-list-create", args=[thread_id]))
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Admin can read, mark read, and reply with photo
        self._auth(self.admin)
        read_resp = self.client.post(reverse("chat-mark-read", args=[thread_id]))
        self.assertEqual(read_resp.data["marked_read"], 1)

        buf = io.BytesIO()
        Image.new("RGB", (10, 10), color="teal").save(buf, format="JPEG")
        buf.seek(0)
        img = SimpleUploadedFile("chat.jpg", buf.read(), content_type="image/jpeg")
        m2 = self.client.post(
            reverse("chat-message-list-create", args=[thread_id]),
            {"message_type": "IMAGE", "media_file": img, "body_text": "Check this"},
            format="multipart",
        )
        self.assertEqual(m2.status_code, status.HTTP_201_CREATED)
