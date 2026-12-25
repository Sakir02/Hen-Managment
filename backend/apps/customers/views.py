from django.db.models import Q
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminRole
from apps.audit.utils import log_audit
from apps.customers.models import Customer, CustomerAssignment
from apps.customers.serializers import CustomerAdminSerializer, CustomerAssignmentSerializer


class CustomerListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = CustomerAdminSerializer

    def get_queryset(self):
        qs = Customer.objects.prefetch_related("bills", "payments", "batches").all().order_by("name")
        search = self.request.query_params.get("search")
        preference = self.request.query_params.get("preference")
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(whatsapp_number__icontains=search))
        if preference in dict(Customer.Preference.choices):
            qs = qs.filter(preference=preference)
        return qs

    def perform_create(self, serializer):
        customer = serializer.save()
        log_audit(
            actor=self.request.user,
            action="CUSTOMER_CREATED",
            entity_type="Customer",
            entity_id=customer.id,
            new_values={"name": customer.name, "whatsapp_number": customer.whatsapp_number},
            request=self.request,
        )


class CustomerDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = CustomerAdminSerializer
    queryset = Customer.objects.prefetch_related("bills", "payments", "batches").all()

    def perform_update(self, serializer):
        customer = serializer.save()
        log_audit(
            actor=self.request.user,
            action="CUSTOMER_UPDATED",
            entity_type="Customer",
            entity_id=customer.id,
            new_values={"name": customer.name, "whatsapp_number": customer.whatsapp_number, "is_active": customer.is_active},
            request=self.request,
        )


class CustomerAssignmentListCreateView(generics.ListCreateAPIView):
    """Admin assigns customers to active Users; Users see only their active assigned customers."""

    serializer_class = CustomerAssignmentSerializer

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAdminRole()]
        return [IsAuthenticated()]

    def get_queryset(self):
        qs = CustomerAssignment.objects.select_related("customer", "assigned_user").filter(customer__is_active=True)
        if not self.request.user.is_admin:
            return qs.filter(assigned_user=self.request.user, is_active=True)
        user_id = self.request.query_params.get("assigned_user_id")
        if user_id:
            qs = qs.filter(assigned_user_id=user_id)
        return qs

    def create(self, request, *args, **kwargs):
        customer_id = request.data.get("customer")
        assigned_user_id = request.data.get("assigned_user")
        existing = CustomerAssignment.objects.filter(customer_id=customer_id, assigned_user_id=assigned_user_id).first()
        if existing:
            existing.is_active = True
            existing.notes = request.data.get("notes", existing.notes)
            existing.assigned_by = request.user
            existing.save(update_fields=["is_active", "notes", "assigned_by", "updated_at"])
            return Response(CustomerAssignmentSerializer(existing, context={"request": request}).data, status=status.HTTP_200_OK)
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        assignment = serializer.save(assigned_by=self.request.user)
        log_audit(
            actor=self.request.user,
            action="CUSTOMER_ASSIGNED",
            entity_type="CustomerAssignment",
            entity_id=assignment.id,
            new_values={"customer_id": assignment.customer_id, "assigned_user_id": assignment.assigned_user_id},
            request=self.request,
        )


class CustomerAssignmentDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = CustomerAssignmentSerializer
    queryset = CustomerAssignment.objects.select_related("customer", "assigned_user").all()
