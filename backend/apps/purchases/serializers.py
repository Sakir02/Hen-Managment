from rest_framework import serializers
from apps.purchases.models import Purchase


class PurchaseSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)

    class Meta:
        model = Purchase
        fields = [
            "id",
            "purchase_date",
            "supplier_name",
            "marga_count",
            "marga_total_weight_kg",
            "marga_cost_per_kg",
            "margee_count",
            "margee_total_weight_kg",
            "margee_cost_per_kg",
            "total_purchase_amount",
            "payment_status",
            "notes",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "total_purchase_amount", "created_by", "created_by_name", "created_at", "updated_at"]

    def validate(self, attrs):
        marga_count = attrs.get("marga_count", getattr(self.instance, "marga_count", 0))
        margee_count = attrs.get("margee_count", getattr(self.instance, "margee_count", 0))
        if marga_count == 0 and margee_count == 0:
            raise serializers.ValidationError("At least one of marga_count or margee_count must be greater than 0.")
        return attrs
