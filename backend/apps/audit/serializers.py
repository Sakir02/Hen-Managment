from rest_framework import serializers
from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    user_email = serializers.CharField(source='user.email', read_only=True, default='System')

    class Meta:
        model = AuditLog
        fields = (
            'id',
            'user',
            'user_email',
            'action',
            'entity_type',
            'entity_id',
            'old_values',
            'new_values',
            'ip_address',
            'timestamp',
        )
