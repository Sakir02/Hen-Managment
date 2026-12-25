from django.urls import path
from apps.billing.views import (
    BillAdjustmentCreateView,
    BillDetailView,
    BillListView,
    CustomerLedgerView,
    PaymentListCreateView,
    PaymentReverseView,
)

urlpatterns = [
    path("bills/", BillListView.as_view(), name="bill-list"),
    path("bills/<int:pk>/", BillDetailView.as_view(), name="bill-detail"),
    path("bills/<int:pk>/adjustments/", BillAdjustmentCreateView.as_view(), name="bill-adjustment-create"),
    path("payments/", PaymentListCreateView.as_view(), name="payment-list-create"),
    path("payments/<int:pk>/reverse/", PaymentReverseView.as_view(), name="payment-reverse"),
    path("customers/<int:pk>/ledger/", CustomerLedgerView.as_view(), name="customer-ledger"),
]
