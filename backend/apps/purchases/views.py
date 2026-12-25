from rest_framework import generics

from apps.accounts.permissions import IsAdminRole
from apps.audit.utils import log_audit
from apps.purchases.models import Purchase
from apps.purchases.serializers import PurchaseSerializer


class PurchaseListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = PurchaseSerializer

    def get_queryset(self):
        qs = Purchase.objects.select_related("created_by").all()
        date_from = self.request.query_params.get("date_from")
        date_to = self.request.query_params.get("date_to")
        if date_from:
            qs = qs.filter(purchase_date__gte=date_from)
        if date_to:
            qs = qs.filter(purchase_date__lte=date_to)
        return qs

    def perform_create(self, serializer):
        purchase = serializer.save(created_by=self.request.user)
        log_audit(
            actor=self.request.user,
            action="PURCHASE_CREATED",
            entity_type="Purchase",
            entity_id=purchase.id,
            new_values={"purchase_date": str(purchase.purchase_date)},
            request=self.request,
        )


class PurchaseDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = PurchaseSerializer
    queryset = Purchase.objects.select_related("created_by").all()

    def perform_update(self, serializer):
        purchase = serializer.save()
        log_audit(
            actor=self.request.user,
            action="PURCHASE_UPDATED",
            entity_type="Purchase",
            entity_id=purchase.id,
            request=self.request,
        )
