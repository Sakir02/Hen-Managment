from datetime import timedelta
from decimal import Decimal
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdminRole
from apps.audit.utils import log_audit
from apps.billing.models import Bill, BillAdjustment, Payment
from apps.billing.serializers import (
    BillAdjustmentSerializer,
    BillSerializer,
    PaymentSerializer,
    sync_bill_payment_status,
)
from apps.customers.models import Customer
from apps.customers.serializers import CustomerAdminSerializer


class BillListView(generics.ListAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = BillSerializer
    queryset = Bill.objects.select_related("customer", "batch").prefetch_related("adjustments").all()


class BillDetailView(generics.RetrieveAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = BillSerializer
    queryset = Bill.objects.select_related("customer", "batch").prefetch_related("adjustments").all()


class BillAdjustmentCreateView(APIView):
    permission_classes = [IsAdminRole]

    @transaction.atomic
    def post(self, request, pk):
        bill = generics.get_object_or_404(Bill.objects.select_for_update(), pk=pk)
        if bill.status == Bill.Status.VOID:
            return Response({"detail": "Cannot adjust a voided bill."}, status=status.HTTP_400_BAD_REQUEST)

        serializer = BillAdjustmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        adj = serializer.save(bill=bill, created_by=request.user)

        total_adj = bill.adjustments.aggregate(total=Sum("adjustment_amount")).get("total") or Decimal("0.00")
        bill.adjustment_total = total_adj
        bill.recalculate_net()
        bill.save(update_fields=["adjustment_total", "net_payable", "updated_at"])
        sync_bill_payment_status(bill)

        log_audit(
            actor=request.user,
            action="BILL_ADJUSTED",
            entity_type="Bill",
            entity_id=bill.id,
            new_values={"adjustment_amount": str(adj.adjustment_amount), "reason": adj.reason},
            request=request,
        )
        return Response(BillSerializer(bill).data, status=status.HTTP_201_CREATED)


class PaymentListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = PaymentSerializer

    def get_queryset(self):
        qs = Payment.objects.select_related("customer", "recorded_by").all()
        customer_id = self.request.query_params.get("customer_id")
        if customer_id:
            qs = qs.filter(customer_id=customer_id)
        return qs

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        v = serializer.validated_data
        client_req_id = (v.get("client_request_id") or "").strip() or None
        if client_req_id:
            existing = (
                Payment.objects.select_for_update()
                .filter(customer=v["customer"], client_request_id=client_req_id)
                .first()
            )
            if existing is not None:
                return Response(PaymentSerializer(existing).data, status=status.HTTP_200_OK)

        cutoff = timezone.now() - timedelta(seconds=10)
        dup_exists = Payment.objects.filter(
            customer=v["customer"],
            bill=v.get("bill"),
            amount=v["amount"],
            method=v["method"],
            reference_no=v.get("reference_no"),
            is_reversed=False,
            created_at__gte=cutoff,
        ).exists()
        if dup_exists:
            return Response(
                {"detail": "Duplicate payment submission prevented. Verify payment history before retrying."},
                status=status.HTTP_409_CONFLICT,
            )
        self.perform_create(serializer)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @transaction.atomic
    def perform_create(self, serializer):
        payment = serializer.save(recorded_by=self.request.user)
        if payment.bill:
            sync_bill_payment_status(payment.bill)
        log_audit(
            actor=self.request.user,
            action="PAYMENT_RECORDED",
            entity_type="Payment",
            entity_id=payment.id,
            new_values={"customer_id": payment.customer_id, "amount": str(payment.amount), "method": payment.method},
            request=self.request,
        )


class PaymentReverseView(APIView):
    permission_classes = [IsAdminRole]

    @transaction.atomic
    def post(self, request, pk):
        payment = generics.get_object_or_404(Payment.objects.select_for_update(), pk=pk)
        if payment.is_reversed:
            return Response({"detail": "Payment is already reversed."}, status=status.HTTP_400_BAD_REQUEST)
        reason = (request.data.get("reversal_reason") or "").strip()
        if not reason:
            return Response({"reversal_reason": ["Reversal reason is required."]}, status=status.HTTP_400_BAD_REQUEST)

        payment.is_reversed = True
        payment.reversal_reason = reason
        payment.reversed_by = request.user
        payment.reversed_at = timezone.now()
        payment.save(update_fields=["is_reversed", "reversal_reason", "reversed_by", "reversed_at", "updated_at"])
        if payment.bill:
            sync_bill_payment_status(payment.bill)

        log_audit(
            actor=request.user,
            action="PAYMENT_REVERSED",
            entity_type="Payment",
            entity_id=payment.id,
            new_values={"reversal_reason": reason},
            request=request,
        )
        return Response(PaymentSerializer(payment).data)


class CustomerLedgerView(APIView):
    """Returns total billed, payments received, and outstanding balance for a customer."""

    permission_classes = [IsAdminRole]

    def get(self, request, pk):
        customer = generics.get_object_or_404(Customer, pk=pk)
        bills = Bill.objects.filter(customer=customer).select_related("batch").prefetch_related("adjustments")
        payments = Payment.objects.filter(customer=customer).select_related("recorded_by")

        total_billed = (
            bills.exclude(status=Bill.Status.VOID).aggregate(total=Sum("net_payable")).get("total")
            or Decimal("0.00")
        )
        total_paid = (
            payments.filter(is_reversed=False).aggregate(total=Sum("amount")).get("total")
            or Decimal("0.00")
        )
        outstanding = (total_billed - total_paid).quantize(Decimal("0.01"))

        from apps.batches.models import Batch
        from apps.batches.serializers import BatchAdminSerializer

        order_batches = list(
            Batch.objects.filter(customer=customer)
            .select_related("customer", "assigned_user")
            .prefetch_related("items__weight_entries", "photos", "bill")
            .order_by("-batch_date", "-id")[:50]
        )
        serialized_orders = BatchAdminSerializer(order_batches, many=True, context={"request": request}).data
        orders_payload = []
        for batch_obj, order_dict in zip(order_batches, serialized_orders):
            item_dict = dict(order_dict)
            bill_obj = getattr(batch_obj, "bill", None)
            item_dict["bill_id"] = bill_obj.id if bill_obj else None
            item_dict["bill_number"] = bill_obj.bill_number if bill_obj else None
            item_dict["bill_amount"] = str(bill_obj.net_payable) if bill_obj else item_dict.get("estimated_total")
            item_dict["bill_status"] = bill_obj.status if bill_obj else None
            orders_payload.append(item_dict)

        return Response(
            {
                "customer": CustomerAdminSerializer(customer).data,
                "summary": {
                    "total_billed": str(total_billed),
                    "total_paid": str(total_paid),
                    "outstanding_balance": str(outstanding),
                },
                "orders": orders_payload,
                "bills": BillSerializer(bills, many=True).data,
                "payments": PaymentSerializer(payments, many=True).data,
            }
        )
