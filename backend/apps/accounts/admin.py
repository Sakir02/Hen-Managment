from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from apps.accounts.models import User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("username", "full_name", "phone", "role", "is_active", "can_view_customer_phone", "can_view_rates")
    list_filter = ("role", "is_active")
    fieldsets = BaseUserAdmin.fieldsets + (
        ("Business Role & Permissions", {"fields": ("phone", "full_name", "role", "can_view_customer_phone", "can_view_rates")}),
    )
