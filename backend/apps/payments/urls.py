from django.urls import path
from .views import CustomerPaymentListCreateView, GlobalPaymentListView, PaymentDetailView

urlpatterns = [
    path('customers/<uuid:customer_id>/payments/', CustomerPaymentListCreateView.as_view(), name='customer-payments'),
    path('payments/', GlobalPaymentListView.as_view(), name='payment-list'),
    path('payments/<uuid:pk>/', PaymentDetailView.as_view(), name='payment-detail'),
]
