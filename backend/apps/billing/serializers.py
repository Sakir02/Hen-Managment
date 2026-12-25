from decimal import Decimal
from django.db import transaction
from django.db.models import Sum
from rest_framework import serializers

from apps.billing.models import Bill, BillAdjustment, Payment


class BillAdjustmentSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)

    class Meta:
        model = BillAdjustment
        fields = ["id", "bill", "adjustment_amount", "reason", "created_by", "created_by_name", "created_at"]
        read_only_fields = ["id", "bill", "created_by", "created_by_name", "created_at"]

    def validate_reason(self, value: str) -> str:
        if not value or not value.strip():
            raise serializers.ValidationError("Reason is required for bill adjustments.")
        return value.strip()


class BillSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    batch_code = serializers.CharField(source="batch.batch_code", read_only=True)
    adjustments = BillAdjustmentSerializer(many=True, read_only=True)

    class Meta:
        model = Bill
        fields = [
            "id",
            "bill_number",
            "batch",
            "batch_code",
            "customer",
            "customer_name",
            "marga_amount",
            "margee_amount",
            "total_amount",
            "adjustment_total",
            "net_payable",
            "paid_amount",
            "status",
            "void_reason",
            "voided_by",
            "voided_at",
            "issued_at",
            "adjustments",
            "created_at",
        ]


class PaymentSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    recorded_by_name = serializers.CharField(source="recorded_by.full_name", read_only=True)
    reversed_by_name = serializers.CharField(source="reversed_by.full_name", read_only=True, default=None)

    class Meta:
        model = Payment
        fields = [
            "id",
            "customer",
            "customer_name",
            "bill",
            "payment_date",
            "amount",
            "method",
            "reference_no",
            "notes",
            "client_request_id",
            "is_reversed",
            "reversal_reason",
            "reversed_by",
            "reversed_by_name",
            "reversed_at",
            "recorded_by",
            "recorded_by_name",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "is_reversed",
            "reversal_reason",
            "reversed_by",
            "reversed_by_name",
            "reversed_at",
            "recorded_by",
            "recorded_by_name",
            "created_at",
        ]

    def validate(self, attrs):
        bill = attrs.get("bill")
        customer = attrs.get("customer")
        if bill and customer and bill.customer_id != customer.id:
            raise serializers.ValidationError({"bill": "Selected bill does not belong to this customer."})
        return attrs


def sync_bill_payment_status(bill: Bill):
    """Recalculates bill status (UNPAID / PARTIAL / PAID) from non-reversed payments."""
    if bill.status == Bill.Status.VOID:
        return
    paid = (
        bill.payments.filter(is_reversed=False).aggregate(total=Sum("amount")).get("total")
        or Decimal("0.00")
    )
    bill.paid_amount = paid
    if paid <= Decimal("0.00"):
        bill.status = Bill.Status.UNPAID
    elif paid < bill.net_payable:
        bill.status = Bill.Status.PARTIAL
    else:
        bill.status = Bill.Status.PAID
    bill.save(update_fields=["paid_amount", "status", "updated_at"])
