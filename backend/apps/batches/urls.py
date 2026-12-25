from django.urls import path
from apps.batches.views import (
    BatchDetailView,
    BatchListCreateView,
    BatchPhotoDeleteView,
    BatchPhotoUploadView,
    BatchSubmitView,
    DashboardSummaryView,
    HenRateDetailView,
    HenRateListCreateView,
)

urlpatterns = [
    path("dashboard/summary/", DashboardSummaryView.as_view(), name="dashboard-summary"),
    path("batches/", BatchListCreateView.as_view(), name="batch-list-create"),
    path("batches/<int:pk>/", BatchDetailView.as_view(), name="batch-detail"),
    path("batches/<int:pk>/submit/", BatchSubmitView.as_view(), name="batch-submit"),
    path("batches/<int:pk>/photos/", BatchPhotoUploadView.as_view(), name="batch-photo-upload"),
    path("batches/<int:pk>/photos/<int:photo_id>/", BatchPhotoDeleteView.as_view(), name="batch-photo-delete"),
    path("rates/", HenRateListCreateView.as_view(), name="hen-rate-list-create"),
    path("rates/<int:pk>/", HenRateDetailView.as_view(), name="hen-rate-detail"),
]
