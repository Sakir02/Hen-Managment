from rest_framework import generics
from apps.access_control.permissions import IsAdminRole, CanViewAuditLogs
from .models import AuditLog
from .serializers import AuditLogSerializer


class AuditLogListView(generics.ListAPIView):
    queryset = AuditLog.objects.select_related('user').all()
    serializer_class = AuditLogSerializer
    permission_classes = [IsAdminRole | CanViewAuditLogs]
