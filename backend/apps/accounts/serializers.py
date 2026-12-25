import secrets
import string
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from apps.accounts.models import User


def generate_temp_password(length: int = 10) -> str:
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


class UserPublicSerializer(serializers.ModelSerializer):
    """Minimal user info for signed-in profile and batch assignment labels."""

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "phone",
            "full_name",
            "profile_photo",
            "role",
            "is_active",
            "can_view_customer_phone",
            "can_view_rates",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "username",
            "role",
            "is_active",
            "can_view_customer_phone",
            "can_view_rates",
            "created_at",
        ]


class AdminUserManageSerializer(serializers.ModelSerializer):
    """Admin-only serializer for creating/updating cutting staff and permissions."""

    password = serializers.CharField(write_only=True, required=False, allow_blank=True, min_length=6)
    generate_temp_password = serializers.BooleanField(write_only=True, required=False, default=False)
    assigned_batch_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "phone",
            "full_name",
            "profile_photo",
            "password",
            "generate_temp_password",
            "role",
            "is_active",
            "can_view_customer_phone",
            "can_view_rates",
            "assigned_batch_count",
            "last_login",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "role", "assigned_batch_count", "last_login", "created_at", "updated_at"]

    def validate_profile_photo(self, file):
        if file and file.size > settings.MAX_UPLOAD_SIZE_BYTES:
            raise serializers.ValidationError("Profile photo exceeds maximum allowed size.")
        return file

    def validate_password(self, value: str) -> str:
        if value:
            validate_password(value)
        return value

    def create(self, validated_data):
        gen_temp = validated_data.pop("generate_temp_password", False)
        password = (validated_data.pop("password", "") or "").strip()

        if not password and not gen_temp:
            raise serializers.ValidationError({"password": "Password is required unless generating a temporary password."})

        temp_pw = None
        if gen_temp or not password:
            temp_pw = generate_temp_password()
            password = temp_pw

        # Automatically assign role as USER (Cutting Person) and Active by default
        validated_data["role"] = User.Role.USER
        validated_data.setdefault("is_active", True)

        user = User(**validated_data)
        user.set_password(password)
        user.save()
        # Attach transient attribute for one-time response display only (never persisted)
        user._generated_temp_password = temp_pw
        return user

    def update(self, instance, validated_data):
        validated_data.pop("generate_temp_password", None)
        password = (validated_data.pop("password", "") or "").strip()
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class AdminResetPasswordSerializer(serializers.Serializer):
    new_password = serializers.CharField(write_only=True, required=False, allow_blank=True, min_length=6)
    generate_temp_password = serializers.BooleanField(write_only=True, required=False, default=False)

    def validate_new_password(self, value: str) -> str:
        if value:
            validate_password(value)
        return value

    def validate(self, attrs):
        pw = (attrs.get("new_password") or "").strip()
        gen = attrs.get("generate_temp_password", False)
        if not pw and not gen:
            raise serializers.ValidationError({"new_password": "Provide a new password or choose generate_temp_password."})
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(required=True, write_only=True)
    new_password = serializers.CharField(required=True, write_only=True, min_length=6)

    def validate_new_password(self, value: str) -> str:
        validate_password(value, user=self.context["request"].user)
        return value


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Returns JWT tokens along with sanitized user profile and role."""

    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = UserPublicSerializer(self.user, context=self.context).data
        return data
