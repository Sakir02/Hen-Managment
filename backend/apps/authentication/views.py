from django.contrib.auth import get_user_model
from rest_framework import status, permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.audit.models import AuditLog
from .models import OTP
from .serializers import (
    LoginSerializer,
    UserSummarySerializer,
    SendOTPSerializer,
    VerifyOTPSerializer,
)
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']
        tokens = serializer.validated_data['tokens']

        AuditLog.log(
            action='LOGIN',
            entity_type='User',
            entity_id=str(user.id),
            user=user,
            request=request,
        )

        return Response({
            'success': True,
            'user': UserSummarySerializer(user).data,
            'tokens': tokens,
        }, status=status.HTTP_200_OK)


class CurrentUserView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({
            'success': True,
            'user': UserSummarySerializer(request.user).data,
        }, status=status.HTTP_200_OK)


class SendOTPView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = SendOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        phone = serializer.validated_data['phone'].strip()
        purpose = serializer.validated_data['purpose']

        user = User.objects.filter(phone=phone, is_active=True).first()
        if not user:
            return Response(
                {'success': False, 'message': 'No active user found with this phone number.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        OTP.generate(target=phone, purpose=purpose)
        return Response(
            {'success': True, 'message': 'OTP generated successfully.'},
            status=status.HTTP_200_OK,
        )


class VerifyOTPView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = VerifyOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        phone = serializer.validated_data['phone'].strip()
        otp_code = serializer.validated_data['otp'].strip()
        purpose = serializer.validated_data['purpose']

        otp_obj = OTP.objects.filter(target=phone, purpose=purpose, is_used=False).first()
        if not otp_obj or not otp_obj.is_valid():
            return Response(
                {'success': False, 'message': 'OTP is invalid or expired.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if otp_obj.otp_code != otp_code:
            otp_obj.attempts += 1
            otp_obj.save(update_fields=['attempts'])
            return Response(
                {'success': False, 'message': 'Incorrect OTP code.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = User.objects.filter(phone=phone, is_active=True).first()
        if not user:
            return Response(
                {'success': False, 'message': 'User account not found or inactive.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        otp_obj.is_used = True
        otp_obj.save(update_fields=['is_used'])

        refresh = RefreshToken.for_user(user)
        AuditLog.log(
            action='LOGIN',
            entity_type='User',
            entity_id=str(user.id),
            user=user,
            new_values={'method': 'OTP'},
            request=request,
        )

        return Response({
            'success': True,
            'user': UserSummarySerializer(user).data,
            'tokens': {
                'access': str(refresh.access_token),
                'refresh': str(refresh),
            },
        }, status=status.HTTP_200_OK)
