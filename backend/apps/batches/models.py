from decimal import Decimal
from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from apps.customers.models import Customer
from apps.purchases.models import Purchase


class Batch(models.Model):
    """Daily customer order allocation and cutting workflow."""

    class Status(models.TextChoices):
        ALLOCATED = "ALLOCATED", "Allocated"
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        SUBMITTED = "SUBMITTED", "Submitted"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"

    batch_code = models.CharField(max_length=30, unique=True)
    batch_date = models.DateField()
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="batches")
    assigned_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="assigned_batches",
    )
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.ALLOCATED)
    submitted_at = models.DateTimeField(null=True, blank=True)
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="submitted_batches",
    )
    cancelled_reason = models.TextField(blank=True, null=True)
    cancelled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="cancelled_batches",
    )
    cancelled_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True, null=True)
    client_request_id = models.CharField(max_length=64, blank=True, null=True, db_index=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="created_batches",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "batches"
        indexes = [
            models.Index(fields=["batch_date", "status"], name="idx_batches_date_status"),
            models.Index(fields=["assigned_user", "batch_date"], name="idx_batches_assigned_date"),
        ]
        ordering = ["-batch_date", "-id"]

    def __str__(self) -> str:
        return f"{self.batch_code} - {self.customer.name}"


class BatchItem(models.Model):
    """Separate Marga / Margee line per batch with snapshotted selling rate."""

    class HenType(models.TextChoices):
        MARGA = "MARGA", "Marga (Male)"
        MARGEE = "MARGEE", "Margee (Female)"

    batch = models.ForeignKey(Batch, on_delete=models.CASCADE, related_name="items")
    hen_type = models.CharField(max_length=10, choices=HenType.choices)
    hen_count = models.PositiveIntegerField(default=0)
    before_cutting_weight_kg = models.DecimalField(
        max_digits=10, decimal_places=3, default=Decimal("0.000"), validators=[MinValueValidator(Decimal("0.000"))]
    )
    after_cutting_weight_kg = models.DecimalField(
        max_digits=10, decimal_places=3, null=True, blank=True, validators=[MinValueValidator(Decimal("0.000"))]
    )
    selling_rate_per_kg = models.DecimalField(
        max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0.00"))]
    )
    purchase = models.ForeignKey(Purchase, on_delete=models.SET_NULL, null=True, blank=True, related_name="batch_items")
    purchase_cost_per_kg_snapshot = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    line_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    profit_amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "batch_items"
        constraints = [
            models.UniqueConstraint(fields=["batch", "hen_type"], name="uq_batch_hen_type"),
        ]

    def recalculate_line_amount(self) -> Decimal:
        """Bill calculation is strictly based on BEFORE-cutting weight."""
        self.line_amount = (self.before_cutting_weight_kg * self.selling_rate_per_kg).quantize(Decimal("0.01"))
        if self.purchase_cost_per_kg_snapshot is not None:
            self.profit_amount = (
                (self.selling_rate_per_kg - self.purchase_cost_per_kg_snapshot) * self.before_cutting_weight_kg
            ).quantize(Decimal("0.01"))
        else:
            self.profit_amount = None
        return self.line_amount

    def save(self, *args, **kwargs):
        self.recalculate_line_amount()
        super().save(*args, **kwargs)


MAX_BATCH_PHOTOS = 10


class BatchWeightEntry(models.Model):
    """Individual hen before-cutting weight entry linked to a Batch and BatchItem."""

    batch = models.ForeignKey(Batch, on_delete=models.CASCADE, related_name="weight_entries")
    batch_item = models.ForeignKey(BatchItem, on_delete=models.CASCADE, related_name="weight_entries")
    hen_type = models.CharField(max_length=10, choices=BatchItem.HenType.choices)
    entry_index = models.PositiveIntegerField()
    before_cutting_weight_kg = models.DecimalField(
        max_digits=10, decimal_places=3, validators=[MinValueValidator(Decimal("0.001"))]
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "batch_weight_entries"
        constraints = [
            models.UniqueConstraint(fields=["batch_item", "entry_index"], name="uq_batch_item_entry_idx"),
        ]
        ordering = ["hen_type", "entry_index", "id"]


class BatchPhoto(models.Model):
    """Before-cutting and after-cutting evidence photos."""

    class PhotoStage(models.TextChoices):
        BEFORE_CUTTING = "BEFORE_CUTTING", "Before Cutting"
        AFTER_CUTTING = "AFTER_CUTTING", "After Cutting"

    class HenType(models.TextChoices):
        MARGA = "MARGA", "Marga"
        MARGEE = "MARGEE", "Margee"
        COMBINED = "COMBINED", "Combined"

    batch = models.ForeignKey(Batch, on_delete=models.CASCADE, related_name="photos")
    photo_stage = models.CharField(max_length=20, choices=PhotoStage.choices)
    hen_type = models.CharField(max_length=10, choices=HenType.choices, default=HenType.COMBINED)
    image = models.ImageField(upload_to="batches/%Y/%m/%d/", max_length=500)
    mime_type = models.CharField(max_length=50, blank=True)
    file_size_bytes = models.PositiveIntegerField(default=0)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="uploaded_photos")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "batch_photos"
        indexes = [
            models.Index(fields=["batch", "photo_stage"], name="idx_batch_photos_stage"),
        ]
        ordering = ["created_at"]


class HenRate(models.Model):
    """Admin-managed selling rate per kg for Marga and Margee."""

    hen_type = models.CharField(max_length=10, choices=BatchItem.HenType.choices)
    selling_rate_per_kg = models.DecimalField(
        max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))]
    )
    effective_date = models.DateField()
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True, null=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="created_rates")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "hen_rates"
        indexes = [
            models.Index(fields=["hen_type", "effective_date"], name="idx_rate_type_date"),
        ]
        ordering = ["-effective_date", "-updated_at", "-id"]

    def __str__(self) -> str:
        return f"{self.hen_type}: ₹{self.selling_rate_per_kg}/kg (from {self.effective_date})"


class HenRateHistory(models.Model):
    """Immutable audit history of all rate additions and updates."""

    hen_rate = models.ForeignKey(HenRate, on_delete=models.CASCADE, related_name="history")
    hen_type = models.CharField(max_length=10, choices=BatchItem.HenType.choices)
    previous_rate_per_kg = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    new_rate_per_kg = models.DecimalField(max_digits=10, decimal_places=2)
    effective_date = models.DateField()
    reason = models.CharField(max_length=255, blank=True, null=True)
    changed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="rate_changes")
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "hen_rate_history"
        ordering = ["-changed_at", "-id"]
