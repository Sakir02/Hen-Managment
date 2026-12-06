from rest_framework import serializers
from .models import RateSetting


class RateSettingSerializer(serializers.ModelSerializer):
    hen_type_display = serializers.CharField(source='get_hen_type_display', read_only=True)

    class Meta:
        model = RateSetting
        fields = ('id', 'hen_type', 'hen_type_display', 'rate_per_kg', 'effective_from', 'is_active', 'updated_by', 'created_at')
        read_only_fields = ('id', 'updated_by', 'created_at')
