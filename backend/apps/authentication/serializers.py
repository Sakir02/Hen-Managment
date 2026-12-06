from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import serializers
from rest_framework_simplejwt.tokens import RefreshToken
from .models import OTP

User = get_user_model()


class UserSummarySerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    roles = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ('id', 'email', 'phone', 'first_name', 'last_name', 'full_name', 'is_active', 'is_staff', 'is_superuser', 'roles', 'date_joined')
        read_only_fields = ('id', 'date_joined')

    def get_roles(self, obj):
        return list(
            obj.user_roles.filter(role__is_deleted=False)
            .values_list('role__code', flat=True)
        )


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(required=False, allow_blank=True)
    email = serializers.CharField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        identifier = (attrs.get('username') or attrs.get('email') or '').strip()
        password = attrs.get('password') or ''
        if not identifier or not password:
            raise serializers.ValidationError('Identifier (email/phone) and password are required.')

        user = User.objects.filter(Q(email__iexact=identifier) | Q(phone=identifier)).first()
        if not user or not user.check_password(password):
            raise serializers.ValidationError('Invalid credentials.')
        if not user.is_active:
            raise serializers.ValidationError('This account is inactive.')

        refresh = RefreshToken.for_user(user)
        attrs['user'] = user
        attrs['tokens'] = {
            'access': str(refresh.access_token),
            'refresh': str(refresh),
        }
        return attrs


class SendOTPSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=20)
    purpose = serializers.ChoiceField(choices=OTP.PURPOSE_CHOICES, default='LOGIN')


class VerifyOTPSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=20)
    otp = serializers.CharField(max_length=10)
    purpose = serializers.ChoiceField(choices=OTP.PURPOSE_CHOICES, default='LOGIN')
