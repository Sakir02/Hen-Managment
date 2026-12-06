from django.db.models import Q
from rest_framework import generics
from .models import Customer
from .serializers import CustomerSerializer
from apps.access_control.permissions import (
    CanViewCustomer, CanCreateCustomer, CanUpdateCustomer, CanDeleteCustomer
)
from apps.audit.models import AuditLog


class CustomerListCreateView(generics.ListCreateAPIView):
    serializer_class = CustomerSerializer

    def get_permissions(self):
        if self.request.method == 'POST':
            return [CanCreateCustomer()]
        return [CanViewCustomer()]

    def get_queryset(self):
        queryset = Customer.objects.prefetch_related('hens', 'payments')
        search = self.request.query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(Q(name__icontains=search) | Q(phone__icontains=search))
        return queryset

    def perform_create(self, serializer):
        customer = serializer.save(created_by=self.request.user)
        AuditLog.log(
            action='CREATE',
            entity_type='Customer',
            entity_id=str(customer.id),
            user=self.request.user,
            new_values={'name': customer.name, 'phone': customer.phone},
            request=self.request,
        )


class CustomerDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Customer.objects.prefetch_related('hens', 'payments')
    serializer_class = CustomerSerializer

    def get_permissions(self):
        if self.request.method in ['PUT', 'PATCH']:
            return [CanUpdateCustomer()]
        if self.request.method == 'DELETE':
            return [CanDeleteCustomer()]
        return [CanViewCustomer()]

    def perform_update(self, serializer):
        old_instance = serializer.instance
        old_values = {'name': old_instance.name, 'phone': old_instance.phone}
        customer = serializer.save()
        AuditLog.log(
            action='UPDATE',
            entity_type='Customer',
            entity_id=str(customer.id),
            user=self.request.user,
            old_values=old_values,
            new_values={'name': customer.name, 'phone': customer.phone},
            request=self.request,
        )

    def perform_destroy(self, instance):
        AuditLog.log(
            action='DELETE',
            entity_type='Customer',
            entity_id=str(instance.id),
            user=self.request.user,
            old_values={'name': instance.name, 'phone': instance.phone},
            request=self.request,
        )
        instance.delete()
