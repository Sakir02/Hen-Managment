from django.conf import settings
from django.db import models


class ChatThread(models.Model):
    """Strict 1:1 private chat thread between Admin and a single User (no group chats)."""

    admin = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="admin_threads")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="user_threads")
    last_message_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "chat_threads"
        constraints = [
            models.UniqueConstraint(fields=["admin", "user"], name="uq_chat_admin_user"),
        ]
        ordering = ["-last_message_at", "-created_at"]

    def __str__(self) -> str:
        return f"Chat: {self.admin.full_name} <-> {self.user.full_name}"


class ChatMessage(models.Model):
    """Text, photo, or voice/audio message inside a 1:1 ChatThread."""

    class MessageType(models.TextChoices):
        TEXT = "TEXT", "Text"
        IMAGE = "IMAGE", "Image"
        AUDIO = "AUDIO", "Audio"

    thread = models.ForeignKey(ChatThread, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="sent_messages")
    message_type = models.CharField(max_length=10, choices=MessageType.choices, default=MessageType.TEXT)
    body_text = models.TextField(blank=True, null=True)
    media_file = models.FileField(upload_to="chat/%Y/%m/%d/", max_length=500, blank=True, null=True)
    duration_seconds = models.PositiveIntegerField(null=True, blank=True)
    client_temp_id = models.CharField(max_length=64, blank=True, null=True, db_index=True)
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "chat_messages"
        indexes = [
            models.Index(fields=["thread", "created_at"], name="idx_chat_msg_thread_time"),
        ]
        ordering = ["created_at", "id"]
