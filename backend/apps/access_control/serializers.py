from rest_framework import serializers
from .models import Permission, Role, FieldPermission


class PermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Permission
        fields = ('id', 'code', 'name', 'module', 'description')


class RoleSerializer(serializers.ModelSerializer):
    permissions = PermissionSerializer(many=True, read_only=True)

    class Meta:
        model = Role
        fields = ('id', 'code', 'name', 'description', 'is_system', 'permissions', 'created_at')


class FieldPermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = FieldPermission
        fields = ('id', 'role', 'model_name', 'field_name', 'access_level')
