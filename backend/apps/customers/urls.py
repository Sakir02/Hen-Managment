from django.urls import path
from apps.customers.views import (
    CustomerAssignmentDetailView,
    CustomerAssignmentListCreateView,
    CustomerDetailView,
    CustomerListCreateView,
)

urlpatterns = [
    path("customers/", CustomerListCreateView.as_view(), name="customer-list-create"),
    path("customers/<int:pk>/", CustomerDetailView.as_view(), name="customer-detail"),
    path("assignments/", CustomerAssignmentListCreateView.as_view(), name="customer-assignment-list-create"),
    path("assignments/<int:pk>/", CustomerAssignmentDetailView.as_view(), name="customer-assignment-detail"),
]
