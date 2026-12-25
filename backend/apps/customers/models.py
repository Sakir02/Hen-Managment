from django.conf import settings
from django.core.validators import RegexValidator
from django.db import models

whatsapp_validator = RegexValidator(
    regex=r"^\+?[1-9]\d{7,14}$",
    message="Enter a valid WhatsApp mobile number (8 to 15 digits, optional leading '+').",
)


class Customer(models.Model):
    """Customer record with required name & WhatsApp number."""

    class Preference(models.TextChoices):
        MARGA = "MARGA", "Marga (Male)"
        MARGEE = "MARGEE", "Margee (Female)"
        BOTH = "BOTH", "Both"

    name = models.CharField(max_length=120)
    whatsapp_number = models.CharField(max_length=20, unique=True, validators=[whatsapp_validator])
    address = models.TextField(blank=True, null=True)
    preference = models.CharField(max_length=10, choices=Preference.choices, default=Preference.BOTH)
    credit_limit = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "customers"
        indexes = [
            models.Index(fields=["name"], name="idx_customers_name"),
        ]
        ordering = ["name"]

    def __str__(self) -> str:
        return f"{self.name} ({self.whatsapp_number})"


class CustomerAssignment(models.Model):
    """Assigns a customer to a cutting person (User) so they can view & create batches for that customer."""

    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name="assignments")
    assigned_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="customer_assignments"
    )
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="created_customer_assignments"
    )
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "customer_assignments"
        constraints = [
            models.UniqueConstraint(fields=["customer", "assigned_user"], name="uq_customer_assigned_user"),
        ]
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.customer.name} -> {self.assigned_user.full_name}"
