from decimal import Decimal
from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers
from apps.access_control.permissions import CanViewPayment, CanCreatePayment, CanDeletePayment
from apps.audit.models import AuditLog
from apps.customers.models import Customer
from .models import Payment
from .serializers import PaymentSerializer


class CustomerPaymentListCreateView(generics.ListCreateAPIView):
    serializer_class = PaymentSerializer

    def get_permissions(self):
        if self.request.method == 'POST':
            return [CanCreatePayment()]
        return [CanViewPayment()]

    def get_queryset(self):
        return Payment.objects.filter(
            customer_id=self.kwargs.get('customer_id')
        ).select_related('customer')

    def perform_create(self, serializer):
        with transaction.atomic():
            customer = get_object_or_404(
                Customer.objects.select_for_update(),
                id=self.kwargs.get('customer_id')
            )
            amount = serializer.validated_data['amount']
            payment_date = self.request.data.get('date') or serializer.validated_data.get('payment_date') or timezone.localdate()

            if not getattr(settings, 'ALLOW_OVERPAYMENT', False):
                total_billed = sum((h.total_amount for h in customer.hens.all()), Decimal('0.00'))
                total_paid = sum((p.amount for p in customer.payments.all()), Decimal('0.00'))
                payable = max(Decimal('0.00'), total_billed - total_paid)
                if amount > payable:
                    raise serializers.ValidationError({
                        'amount': f'Payment amount (₹{amount}) exceeds outstanding balance (₹{payable}).'
                    })

            method = str(self.request.data.get('method', '')).strip()
            notes = serializer.validated_data.get('notes', '')
            if method and not notes:
                notes = f'Method: {method}'

            payment = serializer.save(
                customer=customer,
                payment_date=payment_date,
                notes=notes,
                created_by=self.request.user,
            )

        AuditLog.log(
            action='PAYMENT',
            entity_type='Payment',
            entity_id=str(payment.id),
            user=self.request.user,
            new_values={'amount': str(payment.amount), 'customer_id': str(customer.id)},
            request=self.request,
        )


class GlobalPaymentListView(generics.ListAPIView):
    queryset = Payment.objects.select_related('customer').all()
    serializer_class = PaymentSerializer
    permission_classes = [CanViewPayment]


class PaymentDetailView(generics.RetrieveDestroyAPIView):
    queryset = Payment.objects.select_related('customer').all()
    serializer_class = PaymentSerializer

    def get_permissions(self):
        if self.request.method == 'DELETE':
            return [CanDeletePayment()]
        return [CanViewPayment()]

    def perform_destroy(self, instance):
        AuditLog.log(
            action='DELETE',
            entity_type='Payment',
            entity_id=str(instance.id),
            user=self.request.user,
            old_values={'amount': str(instance.amount), 'customer_id': str(instance.customer_id)},
            request=self.request,
        )
        instance.delete()
