import hashlib
import hmac
import os
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdminRole
from apps.notifications.models import WhatsAppLog
from apps.notifications.serializers import WhatsAppLogSerializer
from apps.notifications.services import dispatch_whatsapp_for_batch


class WhatsAppLogListView(generics.ListAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = WhatsAppLogSerializer

    def get_queryset(self):
        qs = WhatsAppLog.objects.select_related("batch", "customer").all()
        wa_status = self.request.query_params.get("status")
        batch_id = self.request.query_params.get("batch_id")
        if wa_status in dict(WhatsAppLog.Status.choices):
            qs = qs.filter(status=wa_status)
        if batch_id:
            qs = qs.filter(batch_id=batch_id)
        return qs


class WhatsAppRetryView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        log_obj = generics.get_object_or_404(WhatsAppLog.objects.select_related("batch__customer"), pk=pk)
        if log_obj.status in [WhatsAppLog.Status.SENT, WhatsAppLog.Status.DELIVERED, WhatsAppLog.Status.READ]:
            return Response({"detail": "Message was already sent."}, status=status.HTTP_400_BAD_REQUEST)
        updated = dispatch_whatsapp_for_batch(log_obj.batch, log_obj=log_obj)
        return Response(WhatsAppLogSerializer(updated).data)


class WhatsAppWebhookView(APIView):
    """Official Meta WhatsApp Cloud API webhook for verification and delivery status updates."""

    permission_classes = [AllowAny]

    def get(self, request):
        mode = request.query_params.get("hub.mode")
        token = request.query_params.get("hub.verify_token")
        challenge = request.query_params.get("hub.challenge")
        expected = os.environ.get("WHATSAPP_VERIFY_TOKEN", "")
        if mode == "subscribe" and expected and token == expected:
            return HttpResponse(challenge, content_type="text/plain")
        return Response({"detail": "Forbidden"}, status=status.HTTP_403_FORBIDDEN)

    def post(self, request):
        app_secret = os.environ.get("WHATSAPP_APP_SECRET", "")
        if app_secret:
            sig = request.headers.get("X-Hub-Signature-256", "")
            expected_sig = "sha256=" + hmac.new(app_secret.encode(), request.body, hashlib.sha256).hexdigest()
            if not hmac.compare_digest(sig, expected_sig):
                return Response({"detail": "Invalid signature"}, status=status.HTTP_403_FORBIDDEN)

        for entry in request.data.get("entry", []):
            for change in entry.get("changes", []):
                for st in change.get("value", {}).get("statuses", []):
                    msg_id = st.get("id")
                    st_val = (st.get("status") or "").upper()
                    if msg_id and st_val in dict(WhatsAppLog.Status.choices):
                        upd = {"status": st_val}
                        if st_val == WhatsAppLog.Status.DELIVERED:
                            upd["delivered_at"] = timezone.now()
                        if st_val == WhatsAppLog.Status.FAILED:
                            errs = st.get("errors") or []
                            if errs:
                                upd["error_code"] = str(errs[0].get("code", "META_DELIVERY_FAILED"))[:50]
                                upd["error_message"] = str(errs[0].get("title") or errs[0].get("message") or "")[:1000]
                        WhatsAppLog.objects.filter(meta_message_id=msg_id).update(**upd)
        return Response({"status": "ok"})
