from decimal import Decimal
from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from apps.batches.models import Batch
from apps.customers.models import Customer


class Bill(models.Model):
    """Immutable bill snapshot generated when a batch is submitted."""

    class Status(models.TextChoices):
        UNPAID = "UNPAID", "Unpaid"
        PARTIAL = "PARTIAL", "Partially Paid"
        PAID = "PAID", "Paid"
        VOID = "VOID", "Void"

    bill_number = models.CharField(max_length=30, unique=True)
    batch = models.OneToOneField(Batch, on_delete=models.PROTECT, related_name="bill")
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="bills")
    marga_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    margee_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    adjustment_total = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    net_payable = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    paid_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.UNPAID)
    void_reason = models.TextField(blank=True, null=True)
    voided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="voided_bills"
    )
    voided_at = models.DateTimeField(null=True, blank=True)
    issued_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "bills"
        indexes = [
            models.Index(fields=["customer", "status"], name="idx_bills_customer_status"),
        ]
        ordering = ["-issued_at", "-id"]

    def recalculate_net(self):
        self.net_payable = (self.total_amount + self.adjustment_total).quantize(Decimal("0.01"))
        if self.net_payable < Decimal("0.00"):
            self.net_payable = Decimal("0.00")

    def __str__(self) -> str:
        return f"{self.bill_number} - {self.customer.name} (₹{self.net_payable})"


class BillAdjustment(models.Model):
    """Traceable adjustment against a bill (never silently edit historical bills)."""

    bill = models.ForeignKey(Bill, on_delete=models.PROTECT, related_name="adjustments")
    adjustment_amount = models.DecimalField(max_digits=12, decimal_places=2)
    reason = models.TextField()
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="bill_adjustments")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "bill_adjustments"
        ordering = ["-created_at"]


class Payment(models.Model):
    """Customer payment entry supporting partial and multiple payments."""

    class Method(models.TextChoices):
        CASH = "CASH", "Cash"
        UPI = "UPI", "UPI"
        BANK_TRANSFER = "BANK_TRANSFER", "Bank Transfer"
        OTHER = "OTHER", "Other"

    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="payments")
    bill = models.ForeignKey(Bill, on_delete=models.PROTECT, null=True, blank=True, related_name="payments")
    payment_date = models.DateTimeField()
    amount = models.DecimalField(
        max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))]
    )
    method = models.CharField(max_length=20, choices=Method.choices, default=Method.CASH)
    reference_no = models.CharField(max_length=100, blank=True, null=True)
    notes = models.TextField(blank=True, null=True)
    client_request_id = models.CharField(max_length=64, blank=True, null=True, db_index=True)
    is_reversed = models.BooleanField(default=False)
    reversal_reason = models.TextField(blank=True, null=True)
    reversed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="reversed_payments"
    )
    reversed_at = models.DateTimeField(null=True, blank=True)
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="recorded_payments")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "payments"
        indexes = [
            models.Index(fields=["customer", "payment_date"], name="idx_payments_customer_date"),
        ]
        ordering = ["-payment_date", "-id"]
