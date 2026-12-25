from django.contrib import admin
from apps.purchases.models import Purchase


@admin.register(Purchase)
class PurchaseAdmin(admin.ModelAdmin):
    list_display = ("id", "purchase_date", "supplier_name", "marga_count", "marga_cost_per_kg", "margee_count", "margee_cost_per_kg")
    list_filter = ("purchase_date",)
