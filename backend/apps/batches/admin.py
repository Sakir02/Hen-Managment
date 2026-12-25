from django.contrib import admin
from apps.batches.models import Batch, BatchItem, BatchPhoto, BatchWeightEntry, HenRate, HenRateHistory


class BatchItemInline(admin.TabularInline):
    model = BatchItem
    extra = 0


@admin.register(Batch)
class BatchAdmin(admin.ModelAdmin):
    list_display = ("batch_code", "batch_date", "customer", "assigned_user", "status")
    list_filter = ("batch_date", "status")
    inlines = [BatchItemInline]


@admin.register(BatchWeightEntry)
class BatchWeightEntryAdmin(admin.ModelAdmin):
    list_display = ("batch", "batch_item", "hen_type", "entry_index", "before_cutting_weight_kg", "created_at")


@admin.register(BatchPhoto)
class BatchPhotoAdmin(admin.ModelAdmin):
    list_display = ("batch", "photo_stage", "hen_type", "uploaded_by", "created_at")
