from django.db import models
from apps.batches.models import Batch
from apps.customers.models import Customer


class WhatsAppLog(models.Model):
    """Stores every WhatsApp notification attempt, Meta message ID, status, and errors for safe retries."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        QUEUED = "QUEUED", "Queued"
        SENT = "SENT", "Sent"
        DELIVERED = "DELIVERED", "Delivered"
        READ = "READ", "Read"
        FAILED = "FAILED", "Failed"

    batch = models.ForeignKey(Batch, on_delete=models.PROTECT, related_name="whatsapp_logs")
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="whatsapp_logs")
    recipient_phone = models.CharField(max_length=20)
    template_name = models.CharField(max_length=100)
    payload_json = models.JSONField(default=dict)
    media_ids_json = models.JSONField(null=True, blank=True)
    meta_message_id = models.CharField(max_length=150, null=True, blank=True)
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.PENDING)
    error_code = models.CharField(max_length=50, null=True, blank=True)
    error_message = models.TextField(null=True, blank=True)
    retry_count = models.PositiveIntegerField(default=0)
    sent_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "whatsapp_logs"
        indexes = [
            models.Index(fields=["batch"], name="idx_wa_batch"),
            models.Index(fields=["meta_message_id"], name="idx_wa_meta_id"),
            models.Index(fields=["status"], name="idx_wa_status"),
        ]
        ordering = ["-created_at"]
