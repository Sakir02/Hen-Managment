from rest_framework import generics
from .models import Role, Permission, FieldPermission
from .serializers import RoleSerializer, PermissionSerializer, FieldPermissionSerializer
from .permissions import IsAdminRole, CanManageRoles


class RoleListCreateView(generics.ListCreateAPIView):
    queryset = Role.objects.prefetch_related('permissions').all()
    serializer_class = RoleSerializer
    permission_classes = [IsAdminRole | CanManageRoles]


class PermissionListView(generics.ListAPIView):
    queryset = Permission.objects.all()
    serializer_class = PermissionSerializer
    permission_classes = [IsAdminRole | CanManageRoles]


class FieldPermissionListCreateView(generics.ListCreateAPIView):
    queryset = FieldPermission.objects.select_related('role').all()
    serializer_class = FieldPermissionSerializer
    permission_classes = [IsAdminRole | CanManageRoles]
