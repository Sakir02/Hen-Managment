from django.contrib import admin
from apps.billing.models import Bill, BillAdjustment, Payment

admin.site.register(Bill)
admin.site.register(BillAdjustment)
admin.site.register(Payment)
