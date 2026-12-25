from rest_framework import serializers
from apps.notifications.models import WhatsAppLog


class WhatsAppLogSerializer(serializers.ModelSerializer):
    batch_code = serializers.CharField(source="batch.batch_code", read_only=True)
    customer_name = serializers.CharField(source="customer.name", read_only=True)

    class Meta:
        model = WhatsAppLog
        fields = [
            "id",
            "batch",
            "batch_code",
            "customer",
            "customer_name",
            "recipient_phone",
            "template_name",
            "payload_json",
            "media_ids_json",
            "meta_message_id",
            "status",
            "error_code",
            "error_message",
            "retry_count",
            "sent_at",
            "delivered_at",
            "created_at",
        ]
