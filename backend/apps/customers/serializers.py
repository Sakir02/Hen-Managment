from decimal import Decimal
from django.db.models import Sum
from rest_framework import serializers
from apps.accounts.models import User
from apps.customers.models import Customer, CustomerAssignment


class CustomerAdminSerializer(serializers.ModelSerializer):
    total_billed = serializers.SerializerMethodField()
    total_paid = serializers.SerializerMethodField()
    outstanding_balance = serializers.SerializerMethodField()
    order_count = serializers.SerializerMethodField()

    class Meta:
        model = Customer
        fields = [
            "id",
            "name",
            "whatsapp_number",
            "address",
            "preference",
            "credit_limit",
            "is_active",
            "total_billed",
            "total_paid",
            "outstanding_balance",
            "order_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "total_billed",
            "total_paid",
            "outstanding_balance",
            "order_count",
            "created_at",
            "updated_at",
        ]

    def _billed(self, obj) -> Decimal:
        total = sum((b.net_payable for b in obj.bills.all() if b.status != "VOID"), Decimal("0.00"))
        return total

    def _paid(self, obj) -> Decimal:
        total = sum((p.amount for p in obj.payments.all() if not p.is_reversed), Decimal("0.00"))
        return total

    def get_total_billed(self, obj) -> str:
        return str(self._billed(obj).quantize(Decimal("0.01")))

    def get_total_paid(self, obj) -> str:
        return str(self._paid(obj).quantize(Decimal("0.01")))

    def get_outstanding_balance(self, obj) -> str:
        return str((self._billed(obj) - self._paid(obj)).quantize(Decimal("0.01")))

    def get_order_count(self, obj) -> int:
        return len(obj.batches.all())


class CustomerForBatchUserSerializer(serializers.ModelSerializer):
    """Role-filtered customer representation for cutting staff on assigned batches/customers."""

    whatsapp_number = serializers.SerializerMethodField()

    class Meta:
        model = Customer
        fields = ["id", "name", "address", "preference", "whatsapp_number"]

    def get_whatsapp_number(self, obj):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if user and (user.is_admin or user.can_view_customer_phone):
            return obj.whatsapp_number
        return None


class CustomerAssignmentSerializer(serializers.ModelSerializer):
    customer_detail = CustomerForBatchUserSerializer(source="customer", read_only=True)
    assigned_user_name = serializers.CharField(source="assigned_user.full_name", read_only=True)

    class Meta:
        model = CustomerAssignment
        fields = [
            "id",
            "customer",
            "customer_detail",
            "assigned_user",
            "assigned_user_name",
            "is_active",
            "notes",
            "created_at",
        ]
        read_only_fields = ["id", "customer_detail", "assigned_user_name", "created_at"]

    def validate_assigned_user(self, value: User) -> User:
        if not value.is_active or value.role != User.Role.USER:
            raise serializers.ValidationError("Assignments can only target active cutting staff (USER).")
        return value
