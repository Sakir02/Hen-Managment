from decimal import Decimal
from rest_framework import serializers
from .models import Payment


class PaymentSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.name', read_only=True)

    class Meta:
        model = Payment
        fields = (
            'id',
            'customer',
            'customer_name',
            'amount',
            'payment_date',
            'transaction_ref',
            'notes',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'customer', 'customer_name', 'created_at', 'updated_at')

    def validate_amount(self, value):
        if value <= Decimal('0.00'):
            raise serializers.ValidationError('Payment amount must be greater than zero.')
        return value
