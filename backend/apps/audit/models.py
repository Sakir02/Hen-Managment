from django.db import models
from django.conf import settings
from django.core.validators import validate_ipv46_address
from django.core.exceptions import ValidationError

class AuditLog(models.Model):
    ACTION_CHOICES = (
        ('CREATE', 'Created'),
        ('UPDATE', 'Updated'),
        ('DELETE', 'Deleted'),
        ('LOGIN', 'User Login'),
        ('LOGOUT', 'User Logout'),
        ('RATE_CHANGE', 'Rate Change'),
        ('PAYMENT', 'Payment Received'),
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='audit_entries'
    )
    action = models.CharField(max_length=50, choices=ACTION_CHOICES, db_index=True)
    entity_type = models.CharField(max_length=50, db_index=True)
    entity_id = models.CharField(max_length=100, db_index=True)
    old_values = models.JSONField(null=True, blank=True)
    new_values = models.JSONField(null=True, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)
    timestamp = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'audit_logs'
        ordering = ['-timestamp']

    def __str__(self):
        user_name = self.user.email if self.user else "System"
        return f"[{self.timestamp.strftime('%Y-%m-%d %H:%M')}] {user_name} - {self.action} on {self.entity_type} #{self.entity_id}"

    @classmethod
    def log(cls, action, entity_type, entity_id, user=None, old_values=None, new_values=None, request=None):
        ip = None
        ua = ""
        if request:
            raw_ip = request.META.get('HTTP_X_FORWARDED_FOR') or request.META.get('REMOTE_ADDR') or ''
            if ',' in raw_ip:
                raw_ip = raw_ip.split(',')[0].strip()
            else:
                raw_ip = raw_ip.strip()
            if raw_ip:
                try:
                    validate_ipv46_address(raw_ip)
                    ip = raw_ip
                except ValidationError:
                    ip = None
            ua = request.META.get('HTTP_USER_AGENT', '')
            if not user and hasattr(request, 'user') and request.user.is_authenticated:
                user = request.user

        return cls.objects.create(
            user=user,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id),
            old_values=old_values,
            new_values=new_values,
            ip_address=ip,
            user_agent=ua
        )
