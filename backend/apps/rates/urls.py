from django.urls import path
from .views import RateSettingView

urlpatterns = [
    path('rates/', RateSettingView.as_view(), name='rate-settings'),
]
