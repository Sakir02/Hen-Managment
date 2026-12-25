from django.urls import path
from apps.notifications.views import WhatsAppLogListView, WhatsAppRetryView, WhatsAppWebhookView

urlpatterns = [
    path("whatsapp-logs/", WhatsAppLogListView.as_view(), name="whatsapp-log-list"),
    path("whatsapp-logs/<int:pk>/retry/", WhatsAppRetryView.as_view(), name="whatsapp-log-retry"),
    path("webhooks/whatsapp/", WhatsAppWebhookView.as_view(), name="whatsapp-webhook"),
]
