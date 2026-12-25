from decimal import Decimal
from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class Purchase(models.Model):
    """Admin-only purchase/stock record with per-type costs."""

    class PaymentStatus(models.TextChoices):
        UNPAID = "UNPAID", "Unpaid"
        PARTIAL = "PARTIAL", "Partially Paid"
        PAID = "PAID", "Paid"

    purchase_date = models.DateField()
    supplier_name = models.CharField(max_length=120, blank=True, null=True)
    marga_count = models.PositiveIntegerField(default=0)
    marga_total_weight_kg = models.DecimalField(
        max_digits=10, decimal_places=3, default=Decimal("0.000"), validators=[MinValueValidator(Decimal("0.000"))]
    )
    marga_cost_per_kg = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("0.00"), validators=[MinValueValidator(Decimal("0.00"))]
    )
    margee_count = models.PositiveIntegerField(default=0)
    margee_total_weight_kg = models.DecimalField(
        max_digits=10, decimal_places=3, default=Decimal("0.000"), validators=[MinValueValidator(Decimal("0.000"))]
    )
    margee_cost_per_kg = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal("0.00"), validators=[MinValueValidator(Decimal("0.00"))]
    )
    total_purchase_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    payment_status = models.CharField(max_length=10, choices=PaymentStatus.choices, default=PaymentStatus.UNPAID)
    notes = models.TextField(blank=True, null=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="purchases")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        computed = (
            (self.marga_total_weight_kg * self.marga_cost_per_kg)
            + (self.margee_total_weight_kg * self.margee_cost_per_kg)
        ).quantize(Decimal("0.01"))
        self.total_purchase_amount = computed
        super().save(*args, **kwargs)

    class Meta:
        db_table = "purchases"
        indexes = [
            models.Index(fields=["purchase_date"], name="idx_purchases_date"),
        ]
        ordering = ["-purchase_date", "-id"]

    def __str__(self) -> str:
        return f"Purchase #{self.id} ({self.purchase_date})"
