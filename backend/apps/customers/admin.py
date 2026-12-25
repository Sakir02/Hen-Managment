from django.contrib import admin
from apps.customers.models import Customer, CustomerAssignment


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ("name", "whatsapp_number", "preference", "is_active", "created_at")
    search_fields = ("name", "whatsapp_number")
    list_filter = ("preference", "is_active")


@admin.register(CustomerAssignment)
class CustomerAssignmentAdmin(admin.ModelAdmin):
    list_display = ("customer", "assigned_user", "is_active", "created_at")
    list_filter = ("is_active",)
