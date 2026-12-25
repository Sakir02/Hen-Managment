from decimal import Decimal
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from apps.accounts.models import User
from apps.batches.models import (
    MAX_BATCH_PHOTOS,
    Batch,
    BatchItem,
    BatchPhoto,
    BatchWeightEntry,
    HenRate,
    HenRateHistory,
)
from apps.customers.models import Customer, CustomerAssignment
from apps.customers.serializers import CustomerAdminSerializer, CustomerForBatchUserSerializer
from apps.purchases.models import Purchase


class BatchPhotoSerializer(serializers.ModelSerializer):
    class Meta:
        model = BatchPhoto
        fields = ["id", "photo_stage", "hen_type", "image", "mime_type", "file_size_bytes", "uploaded_by", "created_at"]
        read_only_fields = ["id", "mime_type", "file_size_bytes", "uploaded_by", "created_at"]

    def validate_image(self, file):
        if file.size > settings.MAX_UPLOAD_SIZE_BYTES:
            raise serializers.ValidationError(f"Image exceeds max size of {settings.MAX_UPLOAD_SIZE_BYTES // (1024 * 1024)} MB.")
        content_type = getattr(file, "content_type", "")
        if content_type and not content_type.startswith("image/"):
            raise serializers.ValidationError("Only valid image files are allowed.")
        return file


class BatchWeightEntrySerializer(serializers.ModelSerializer):
    weight_kg = serializers.DecimalField(
        source="before_cutting_weight_kg", max_digits=10, decimal_places=3, read_only=True
    )

    class Meta:
        model = BatchWeightEntry
        fields = [
            "id",
            "entry_index",
            "hen_type",
            "before_cutting_weight_kg",
            "weight_kg",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


def _save_weight_entries(batch_item: BatchItem, entries: list) -> None:
    """Replaces and bulk-inserts ordered before-cutting weight rows for a BatchItem."""
    batch_item.weight_entries.all().delete()
    if entries:
        BatchWeightEntry.objects.bulk_create(
            [
                BatchWeightEntry(
                    batch=batch_item.batch,
                    batch_item=batch_item,
                    hen_type=batch_item.hen_type,
                    entry_index=idx + 1,
                    before_cutting_weight_kg=Decimal(str(w)).quantize(Decimal("0.001")),
                )
                for idx, w in enumerate(entries)
            ]
        )


class BatchItemAdminSerializer(serializers.ModelSerializer):
    weight_entries = BatchWeightEntrySerializer(many=True, read_only=True)

    class Meta:
        model = BatchItem
        fields = [
            "id",
            "hen_type",
            "hen_count",
            "before_cutting_weight_kg",
            "after_cutting_weight_kg",
            "selling_rate_per_kg",
            "purchase",
            "purchase_cost_per_kg_snapshot",
            "line_amount",
            "profit_amount",
            "weight_entries",
        ]
        read_only_fields = ["id", "purchase_cost_per_kg_snapshot", "line_amount", "profit_amount", "weight_entries"]


class BatchItemUserSerializer(serializers.ModelSerializer):
    """Hides selling_rate_per_kg and line_amount unless User has can_view_rates=True."""

    selling_rate_per_kg = serializers.SerializerMethodField()
    line_amount = serializers.SerializerMethodField()
    weight_entries = BatchWeightEntrySerializer(many=True, read_only=True)

    class Meta:
        model = BatchItem
        fields = [
            "id",
            "hen_type",
            "hen_count",
            "before_cutting_weight_kg",
            "after_cutting_weight_kg",
            "selling_rate_per_kg",
            "line_amount",
            "weight_entries",
        ]

    def get_selling_rate_per_kg(self, obj):
        user = getattr(self.context.get("request"), "user", None)
        if user and (user.is_admin or user.can_view_rates):
            return str(obj.selling_rate_per_kg)
        return None

    def get_line_amount(self, obj):
        user = getattr(self.context.get("request"), "user", None)
        if user and (user.is_admin or user.can_view_rates):
            return str(obj.line_amount)
        return None


class BatchAllocateItemInputSerializer(serializers.Serializer):
    hen_type = serializers.ChoiceField(choices=BatchItem.HenType.choices)
    hen_count = serializers.IntegerField(min_value=1, required=False)
    before_cutting_weight_kg = serializers.DecimalField(
        max_digits=10, decimal_places=3, required=False, default=Decimal("0.000"), min_value=Decimal("0.000")
    )
    weight_entries = serializers.ListField(
        child=serializers.DecimalField(max_digits=10, decimal_places=3, min_value=Decimal("0.001")),
        required=False,
        min_length=1,
        max_length=500,
    )
    selling_rate_per_kg = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.01"), required=False, allow_null=True)
    purchase_id = serializers.PrimaryKeyRelatedField(queryset=Purchase.objects.all(), required=False, allow_null=True)

    def validate(self, attrs):
        entries = attrs.get("weight_entries")
        if entries:
            attrs["hen_count"] = len(entries)
            attrs["before_cutting_weight_kg"] = sum(entries, Decimal("0.000")).quantize(Decimal("0.001"))
        elif not attrs.get("hen_count"):
            raise serializers.ValidationError({"hen_count": "Provide at least one weight entry or a valid hen count."})
        return attrs


class BatchAllocateSerializer(serializers.Serializer):
    """Allocates a customer batch, snapshots rates, and stores optional per-hen weight entries."""

    batch_date = serializers.DateField(default=timezone.localdate)
    customer_id = serializers.PrimaryKeyRelatedField(queryset=Customer.objects.filter(is_active=True))
    assigned_user_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(is_active=True, role=User.Role.USER), required=False, allow_null=True
    )
    notes = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    client_request_id = serializers.CharField(max_length=64, required=False, allow_blank=True, allow_null=True)
    items = BatchAllocateItemInputSerializer(many=True, min_length=1)

    def validate_items(self, items):
        hen_types = [item["hen_type"] for item in items]
        if len(hen_types) != len(set(hen_types)):
            raise serializers.ValidationError("Duplicate hen_type in the same batch is not allowed.")
        return items

    @transaction.atomic
    def create(self, validated_data):
        request = self.context["request"]
        customer = validated_data["customer_id"]
        batch_date = validated_data["batch_date"]
        assigned_user = validated_data.get("assigned_user_id")
        client_request_id = (validated_data.get("client_request_id") or "").strip() or None

        if client_request_id:
            existing = (
                Batch.objects.select_for_update()
                .filter(created_by=request.user, client_request_id=client_request_id)
                .first()
            )
            if existing is not None:
                return existing

        if not request.user.is_admin:
            is_assigned = CustomerAssignment.objects.filter(
                customer=customer, assigned_user=request.user, is_active=True
            ).exists()
            if not is_assigned:
                raise serializers.ValidationError(
                    {"customer_id": "You can only create batches for customers assigned to you."}
                )
            assigned_user = request.user
            for item_data in validated_data["items"]:
                if item_data.get("selling_rate_per_kg") is not None:
                    raise serializers.ValidationError(
                        {"items": "Only Admin can set or modify selling rates."}
                    )
                if item_data.get("purchase_id") is not None:
                    raise serializers.ValidationError(
                        {"items": "Only Admin can link purchase lots."}
                    )

        prefix = f"B-{batch_date.strftime('%Y%m%d')}-"
        last_count = Batch.objects.filter(batch_date=batch_date).count() + 1
        batch_code = f"{prefix}{last_count:03d}"
        while Batch.objects.filter(batch_code=batch_code).exists():
            last_count += 1
            batch_code = f"{prefix}{last_count:03d}"

        batch = Batch.objects.create(
            batch_code=batch_code,
            batch_date=batch_date,
            customer=customer,
            assigned_user=assigned_user,
            notes=validated_data.get("notes"),
            client_request_id=client_request_id,
            created_by=request.user,
        )

        for item_data in validated_data["items"]:
            rate = item_data.get("selling_rate_per_kg")
            if rate is None:
                active_rate = (
                    HenRate.objects.filter(hen_type=item_data["hen_type"], is_active=True, effective_date__lte=batch_date)
                    .order_by("-effective_date", "-updated_at", "-id")
                    .first()
                )
                if not active_rate:
                    raise serializers.ValidationError(
                        {"items": f"No selling rate configured for {item_data['hen_type']}. Add a rate or specify selling_rate_per_kg."}
                    )
                rate = active_rate.selling_rate_per_kg

            purchase = item_data.get("purchase_id")
            cost_snapshot = None
            if purchase:
                cost_snapshot = (
                    purchase.marga_cost_per_kg
                    if item_data["hen_type"] == BatchItem.HenType.MARGA
                    else purchase.margee_cost_per_kg
                )
            batch_item = BatchItem.objects.create(
                batch=batch,
                hen_type=item_data["hen_type"],
                hen_count=item_data["hen_count"],
                before_cutting_weight_kg=item_data.get("before_cutting_weight_kg", Decimal("0.000")),
                selling_rate_per_kg=rate,
                purchase=purchase,
                purchase_cost_per_kg_snapshot=cost_snapshot,
            )
            weight_entries = item_data.get("weight_entries") or []
            if weight_entries:
                _save_weight_entries(batch_item, weight_entries)
        return batch


class BatchSummaryFieldsMixin(serializers.Serializer):
    combined_hen_count = serializers.SerializerMethodField()
    combined_before_weight_kg = serializers.SerializerMethodField()
    photo_count = serializers.SerializerMethodField()
    max_photos = serializers.SerializerMethodField()

    def get_combined_hen_count(self, obj) -> int:
        return sum((item.hen_count for item in obj.items.all()), 0)

    def get_combined_before_weight_kg(self, obj) -> str:
        total = sum((item.before_cutting_weight_kg for item in obj.items.all()), Decimal("0.000"))
        return str(total.quantize(Decimal("0.001")))

    def get_photo_count(self, obj) -> int:
        return obj.photos.count()

    def get_max_photos(self, obj) -> int:
        return MAX_BATCH_PHOTOS


class BatchAdminSerializer(BatchSummaryFieldsMixin, serializers.ModelSerializer):
    customer = CustomerAdminSerializer(read_only=True)
    assigned_user_name = serializers.CharField(source="assigned_user.full_name", read_only=True, default=None)
    items = BatchItemAdminSerializer(many=True, read_only=True)
    photos = BatchPhotoSerializer(many=True, read_only=True)
    estimated_total = serializers.SerializerMethodField()

    class Meta:
        model = Batch
        fields = [
            "id",
            "batch_code",
            "batch_date",
            "customer",
            "assigned_user",
            "assigned_user_name",
            "status",
            "submitted_at",
            "cancelled_reason",
            "cancelled_by",
            "cancelled_at",
            "notes",
            "items",
            "photos",
            "combined_hen_count",
            "combined_before_weight_kg",
            "photo_count",
            "max_photos",
            "estimated_total",
            "created_at",
            "updated_at",
        ]

    def get_estimated_total(self, obj) -> str:
        total = sum((item.line_amount for item in obj.items.all()), Decimal("0.00"))
        return str(total.quantize(Decimal("0.01")))


class BatchUserSerializer(BatchSummaryFieldsMixin, serializers.ModelSerializer):
    """Role-filtered batch view for cutting staff (no rates/amounts/phone by default)."""

    customer = CustomerForBatchUserSerializer(read_only=True)
    items = BatchItemUserSerializer(many=True, read_only=True)
    photos = BatchPhotoSerializer(many=True, read_only=True)

    class Meta:
        model = Batch
        fields = [
            "id",
            "batch_code",
            "batch_date",
            "customer",
            "status",
            "submitted_at",
            "cancelled_reason",
            "cancelled_by",
            "cancelled_at",
            "notes",
            "items",
            "photos",
            "combined_hen_count",
            "combined_before_weight_kg",
            "photo_count",
            "max_photos",
            "created_at",
            "updated_at",
        ]


class BatchItemWorkUpdateSerializer(serializers.Serializer):
    hen_type = serializers.ChoiceField(choices=BatchItem.HenType.choices)
    hen_count = serializers.IntegerField(min_value=1, required=False)
    before_cutting_weight_kg = serializers.DecimalField(max_digits=10, decimal_places=3, min_value=Decimal("0.001"), required=False)
    after_cutting_weight_kg = serializers.DecimalField(max_digits=10, decimal_places=3, min_value=Decimal("0.001"), required=False)
    weight_entries = serializers.ListField(
        child=serializers.DecimalField(max_digits=10, decimal_places=3, min_value=Decimal("0.001")),
        required=False,
        min_length=1,
        max_length=500,
    )
    selling_rate_per_kg = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0.01"), required=False)


class BatchWorkUpdateSerializer(serializers.Serializer):
    """Updates cutting weights/counts (User & Admin) and rates/assignment (Admin only)."""

    assigned_user_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(is_active=True, role=User.Role.USER), required=False, allow_null=True
    )
    status = serializers.ChoiceField(choices=[Batch.Status.ALLOCATED, Batch.Status.IN_PROGRESS, Batch.Status.CANCELLED], required=False)
    cancelled_reason = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    items = BatchItemWorkUpdateSerializer(many=True, required=False)

    @transaction.atomic
    def update(self, instance: Batch, validated_data):
        request = self.context["request"]
        if instance.status in [Batch.Status.SUBMITTED, Batch.Status.COMPLETED, Batch.Status.CANCELLED]:
            raise serializers.ValidationError("Submitted, completed, or cancelled batches cannot be edited.")

        if not request.user.is_admin:
            if "assigned_user_id" in validated_data:
                raise serializers.ValidationError({"assigned_user_id": "Only Admin can reassign batches."})
            if validated_data.get("status") == Batch.Status.CANCELLED:
                raise serializers.ValidationError({"status": "Only Admin can cancel a batch."})

        if "assigned_user_id" in validated_data:
            instance.assigned_user = validated_data["assigned_user_id"]
        if "notes" in validated_data:
            instance.notes = validated_data["notes"]
        if "status" in validated_data:
            instance.status = validated_data["status"]
            if validated_data["status"] == Batch.Status.CANCELLED:
                instance.cancelled_by = request.user
                instance.cancelled_at = timezone.now()
                if "cancelled_reason" in validated_data:
                    instance.cancelled_reason = validated_data["cancelled_reason"]
        elif instance.status == Batch.Status.ALLOCATED and "items" in validated_data:
            instance.status = Batch.Status.IN_PROGRESS

        for item_upd in validated_data.get("items", []):
            try:
                item = instance.items.get(hen_type=item_upd["hen_type"])
            except BatchItem.DoesNotExist:
                raise serializers.ValidationError({"items": f"{item_upd['hen_type']} is not part of this batch."})

            if "selling_rate_per_kg" in item_upd:
                if not request.user.is_admin:
                    raise serializers.ValidationError({"selling_rate_per_kg": "Only Admin can edit selling rates."})
                item.selling_rate_per_kg = item_upd["selling_rate_per_kg"]

            if "weight_entries" in item_upd:
                entries = item_upd["weight_entries"]
                _save_weight_entries(item, entries)
                item.hen_count = len(entries)
                item.before_cutting_weight_kg = sum(entries, Decimal("0.000")).quantize(Decimal("0.001"))
            else:
                if "hen_count" in item_upd:
                    item.hen_count = item_upd["hen_count"]
                if "before_cutting_weight_kg" in item_upd:
                    item.before_cutting_weight_kg = item_upd["before_cutting_weight_kg"]
            if "after_cutting_weight_kg" in item_upd:
                item.after_cutting_weight_kg = item_upd["after_cutting_weight_kg"]

            if item.after_cutting_weight_kg is not None and item.before_cutting_weight_kg > 0:
                if item.after_cutting_weight_kg > item.before_cutting_weight_kg:
                    raise serializers.ValidationError(
                        {"items": f"After-cutting weight cannot exceed before-cutting weight for {item.hen_type}."}
                    )
            item.save()

        instance.save()
        return instance


class HenRateSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)

    class Meta:
        model = HenRate
        fields = [
            "id",
            "hen_type",
            "selling_rate_per_kg",
            "effective_date",
            "is_active",
            "notes",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_by", "created_by_name", "created_at", "updated_at"]


class HenRateHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source="changed_by.full_name", read_only=True)

    class Meta:
        model = HenRateHistory
        fields = [
            "id",
            "hen_rate",
            "hen_type",
            "previous_rate_per_kg",
            "new_rate_per_kg",
            "effective_date",
            "reason",
            "changed_by",
            "changed_by_name",
            "changed_at",
        ]
