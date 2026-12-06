from decimal import Decimal
from rest_framework import serializers
from .models import Customer
from apps.access_control.field_permissions import FieldPermissionSerializerMixin


class CustomerSerializer(FieldPermissionSerializerMixin, serializers.ModelSerializer):
    total_hens = serializers.SerializerMethodField()
    total_weight = serializers.SerializerMethodField()
    total_billed = serializers.SerializerMethodField()
    total_paid = serializers.SerializerMethodField()
    payable_amount = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta:
        model = Customer
        fields = (
            'id',
            'name',
            'phone',
            'notes',
            'assigned_to',
            'total_hens',
            'total_weight',
            'total_billed',
            'total_paid',
            'payable_amount',
            'status',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'created_at', 'updated_at')

    def validate_phone(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Phone number is required.')
        qs = Customer.objects.filter(phone=cleaned)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('A customer with this phone number already exists.')
        return cleaned

    def _compute_financials(self, obj):
        if hasattr(obj, '_cached_financials'):
            return obj._cached_financials

        hens = obj.hens.all()
        payments = obj.payments.all()

        total_hens = len(hens)
        total_weight = sum((h.weight for h in hens), Decimal('0.000'))
        total_billed = sum((h.total_amount for h in hens), Decimal('0.00'))
        total_paid = sum((p.amount for p in payments), Decimal('0.00'))
        payable_amount = max(Decimal('0.00'), total_billed - total_paid)
        status_label = 'SETTLED' if payable_amount <= Decimal('0.00') else 'DUE'

        obj._cached_financials = {
            'total_hens': total_hens,
            'total_weight': total_weight,
            'total_billed': total_billed,
            'total_paid': total_paid,
            'payable_amount': payable_amount,
            'status': status_label,
        }
        return obj._cached_financials

    def get_total_hens(self, obj):
        return self._compute_financials(obj)['total_hens']

    def get_total_weight(self, obj):
        return str(self._compute_financials(obj)['total_weight'])

    def get_total_billed(self, obj):
        return str(self._compute_financials(obj)['total_billed'])

    def get_total_paid(self, obj):
        return str(self._compute_financials(obj)['total_paid'])

    def get_payable_amount(self, obj):
        return str(self._compute_financials(obj)['payable_amount'])

    def get_status(self, obj):
        return self._compute_financials(obj)['status']
