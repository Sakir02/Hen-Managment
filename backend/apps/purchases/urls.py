from django.urls import path
from apps.purchases.views import PurchaseDetailView, PurchaseListCreateView

urlpatterns = [
    path("purchases/", PurchaseListCreateView.as_view(), name="purchase-list-create"),
    path("purchases/<int:pk>/", PurchaseDetailView.as_view(), name="purchase-detail"),
]
