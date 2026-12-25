from django.db.models import Count, Q
from rest_framework import generics, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from apps.accounts.models import User
from apps.accounts.permissions import IsAdminRole
from apps.accounts.serializers import (
    AdminResetPasswordSerializer,
    AdminUserManageSerializer,
    ChangePasswordSerializer,
    CustomTokenObtainPairSerializer,
    UserPublicSerializer,
    generate_temp_password,
)
from apps.audit.utils import log_audit
from apps.batches.models import Batch
from apps.chat.models import ChatThread


class LoginView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return Response({"detail": "Refresh token is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
        except Exception:
            return Response({"detail": "Invalid or expired refresh token."}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"detail": "Logged out successfully."}, status=status.HTTP_200_OK)


class ProfileView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = UserPublicSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_object(self):
        return self.request.user


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        if not user.check_password(serializer.validated_data["old_password"]):
            return Response({"old_password": ["Current password is incorrect."]}, status=status.HTTP_400_BAD_REQUEST)
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password", "updated_at"])
        log_audit(actor=user, action="PASSWORD_CHANGED", entity_type="User", entity_id=user.id, request=request)
        return Response({"detail": "Password updated successfully."}, status=status.HTTP_200_OK)


class AdminUserListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = AdminUserManageSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = User.objects.annotate(assigned_batch_count=Count("assigned_batches")).order_by("-created_at", "id")
        search = (self.request.query_params.get("search") or "").strip()
        status_param = (self.request.query_params.get("status") or "").upper()
        role_param = (self.request.query_params.get("role") or "").upper()

        if search:
            qs = qs.filter(
                Q(full_name__icontains=search) | Q(phone__icontains=search) | Q(username__icontains=search)
            )
        if status_param == "ACTIVE":
            qs = qs.filter(is_active=True)
        elif status_param == "INACTIVE":
            qs = qs.filter(is_active=False)
        if role_param in dict(User.Role.choices):
            qs = qs.filter(role=role_param)
        return qs

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        # Automatically create 1:1 Admin<->User chat thread
        ChatThread.objects.get_or_create(admin=request.user, user=user)

        log_audit(
            actor=request.user,
            action="USER_CREATED",
            entity_type="User",
            entity_id=user.id,
            new_values={"username": user.username, "role": user.role, "is_active": user.is_active},
            request=request,
        )

        data = AdminUserManageSerializer(user, context={"request": request}).data
        temp_pw = getattr(user, "_generated_temp_password", None)
        if temp_pw:
            data["temporary_password"] = temp_pw
        return Response(data, status=status.HTTP_201_CREATED)


class AdminUserDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = AdminUserManageSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    queryset = User.objects.annotate(assigned_batch_count=Count("assigned_batches")).all()

    def retrieve(self, request, *args, **kwargs):
        user = self.get_object()
        data = AdminUserManageSerializer(user, context={"request": request}).data
        recent_batches = list(
            Batch.objects.filter(assigned_user=user)
            .select_related("customer")
            .order_by("-batch_date", "-id")[:20]
            .values("id", "batch_code", "batch_date", "status", "customer__name")
        )
        data["assigned_batches"] = [
            {
                "id": b["id"],
                "batch_code": b["batch_code"],
                "batch_date": str(b["batch_date"]),
                "status": b["status"],
                "customer_name": b["customer__name"],
            }
            for b in recent_batches
        ]
        return Response(data)

    def update(self, request, *args, **kwargs):
        user = self.get_object()
        if user.id == request.user.id and request.data.get("is_active") in [False, "false", "False", "0", 0]:
            return Response({"detail": "Admin cannot deactivate their own account."}, status=status.HTTP_400_BAD_REQUEST)

        old_data = {
            "full_name": user.full_name,
            "phone": user.phone,
            "is_active": user.is_active,
            "can_view_customer_phone": user.can_view_customer_phone,
            "can_view_rates": user.can_view_rates,
        }
        partial = kwargs.pop("partial", True)
        serializer = self.get_serializer(user, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        updated_user = serializer.save()

        new_data = {
            "full_name": updated_user.full_name,
            "phone": updated_user.phone,
            "is_active": updated_user.is_active,
            "can_view_customer_phone": updated_user.can_view_customer_phone,
            "can_view_rates": updated_user.can_view_rates,
        }
        log_audit(
            actor=request.user,
            action="USER_UPDATED",
            entity_type="User",
            entity_id=updated_user.id,
            old_values=old_data,
            new_values=new_data,
            request=request,
        )
        return Response(AdminUserManageSerializer(updated_user, context={"request": request}).data)


class AdminUserResetPasswordView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        target_user = generics.get_object_or_404(User, pk=pk)
        serializer = AdminResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        gen = serializer.validated_data.get("generate_temp_password", False)
        pw = (serializer.validated_data.get("new_password") or "").strip()
        temp_pw = None
        if gen or not pw:
            temp_pw = generate_temp_password()
            pw = temp_pw

        target_user.set_password(pw)
        target_user.save(update_fields=["password", "updated_at"])

        log_audit(
            actor=request.user,
            action="USER_PASSWORD_RESET",
            entity_type="User",
            entity_id=target_user.id,
            request=request,
        )

        resp = {"detail": "Password reset successfully."}
        if temp_pw:
            resp["temporary_password"] = temp_pw
        return Response(resp, status=status.HTTP_200_OK)
