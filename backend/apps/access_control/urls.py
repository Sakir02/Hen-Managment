from django.urls import path
from .views import RoleListCreateView, PermissionListView, FieldPermissionListCreateView

urlpatterns = [
    path('roles/', RoleListCreateView.as_view(), name='role-list'),
    path('permissions/', PermissionListView.as_view(), name='permission-list'),
    path('field-permissions/', FieldPermissionListCreateView.as_view(), name='field-permission-list'),
]
