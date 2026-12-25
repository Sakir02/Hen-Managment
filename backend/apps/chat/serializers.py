from django.conf import settings
from rest_framework import serializers

from apps.chat.models import ChatMessage, ChatThread


class ChatThreadSerializer(serializers.ModelSerializer):
    admin_name = serializers.CharField(source="admin.full_name", read_only=True)
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    admin_photo = serializers.SerializerMethodField()
    user_photo = serializers.SerializerMethodField()
    last_message_preview = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()

    class Meta:
        model = ChatThread
        fields = [
            "id",
            "admin",
            "admin_name",
            "admin_photo",
            "user",
            "user_name",
            "user_photo",
            "last_message_at",
            "last_message_preview",
            "unread_count",
            "created_at",
        ]

    def _photo_url(self, user_obj):
        photo = getattr(user_obj, "profile_photo", None)
        if not photo:
            return None
        request = self.context.get("request")
        try:
            url = photo.url
        except Exception:
            return None
        return request.build_absolute_uri(url) if request else url

    def get_admin_photo(self, obj):
        return self._photo_url(obj.admin)

    def get_user_photo(self, obj):
        return self._photo_url(obj.user)

    def get_last_message_preview(self, obj):
        msgs = list(obj.messages.all())
        if not msgs:
            return None
        last = msgs[-1]
        if last.message_type == ChatMessage.MessageType.IMAGE:
            return "📷 Photo"
        if last.message_type == ChatMessage.MessageType.AUDIO:
            return f"🎤 Voice Note ({last.duration_seconds}s)" if last.duration_seconds else "🎤 Voice Note"
        return last.body_text

    def get_unread_count(self, obj) -> int:
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return 0
        return sum(1 for m in obj.messages.all() if not m.is_read and m.sender_id != request.user.id)


class ChatMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.CharField(source="sender.full_name", read_only=True)
    sender_role = serializers.CharField(source="sender.role", read_only=True)

    class Meta:
        model = ChatMessage
        fields = [
            "id",
            "thread",
            "sender",
            "sender_name",
            "sender_role",
            "message_type",
            "body_text",
            "media_file",
            "duration_seconds",
            "client_temp_id",
            "is_read",
            "read_at",
            "created_at",
        ]
        read_only_fields = ["id", "thread", "sender", "sender_name", "sender_role", "is_read", "read_at", "created_at"]

    def validate(self, attrs):
        msg_type = attrs.get("message_type", ChatMessage.MessageType.TEXT)
        body_text = (attrs.get("body_text") or "").strip()
        media_file = attrs.get("media_file")

        if msg_type == ChatMessage.MessageType.TEXT:
            if not body_text:
                raise serializers.ValidationError({"body_text": "Message text cannot be empty."})
            attrs["body_text"] = body_text
        else:
            if not media_file:
                raise serializers.ValidationError({"media_file": f"A media file is required for {msg_type} messages."})
            if media_file.size > settings.MAX_UPLOAD_SIZE_BYTES:
                raise serializers.ValidationError({"media_file": "Media file exceeds maximum allowed size."})
        return attrs
