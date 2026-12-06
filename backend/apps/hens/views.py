from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from django.db import transaction
from django.shortcuts import get_object_or_404
from decimal import Decimal
from apps.rates.models import RateSetting
from .models import Hen, HenImage
from .serializers import HenSerializer, HenImageSerializer, validate_image_file
from apps.customers.models import Customer
from apps.access_control.permissions import (
    CanViewHen, CanCreateHen, CanUpdateHen, CanDeleteHen
)
from apps.audit.models import AuditLog

class CustomerHenListCreateView(generics.ListCreateAPIView):
    serializer_class = HenSerializer
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    def get_permissions(self):
        if self.request.method == 'POST':
            return [CanCreateHen()]
        return [CanViewHen()]

    def get_queryset(self):
        customer_id = self.kwargs.get('customer_id')
        queryset = Hen.objects.filter(customer_id=customer_id).prefetch_related('images')
        hen_type = self.request.query_params.get('type')
        if hen_type:
            queryset = queryset.filter(type=hen_type.upper())
        return queryset

    def perform_create(self, serializer):
        customer = get_object_or_404(Customer, id=self.kwargs.get('customer_id'))
        hen = serializer.save(customer=customer, created_by=self.request.user)

        AuditLog.log(
            action='CREATE',
            entity_type='Hen',
            entity_id=str(hen.id),
            user=self.request.user,
            new_values={
                'hen_number': hen.hen_number,
                'type': hen.type,
                'weight': str(hen.weight),
                'rate_applied': str(hen.rate_applied),
                'customer_id': str(customer.id)
            },
            request=self.request
        )

class HenDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Hen.objects.all()
    serializer_class = HenSerializer
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    def get_permissions(self):
        if self.request.method in ['PUT', 'PATCH']:
            return [CanUpdateHen()]
        elif self.request.method == 'DELETE':
            return [CanDeleteHen()]
        return [CanViewHen()]

    def perform_update(self, serializer):
        old_instance = serializer.instance
        old_values = {
            'weight': str(old_instance.weight),
            'type': old_instance.type,
            'notes': old_instance.notes
        }
        hen = serializer.save()

        AuditLog.log(
            action='UPDATE',
            entity_type='Hen',
            entity_id=str(hen.id),
            user=self.request.user,
            old_values=old_values,
            new_values={
                'weight': str(hen.weight),
                'type': hen.type,
                'notes': hen.notes
            },
            request=self.request
        )

    def perform_destroy(self, instance):
        AuditLog.log(
            action='DELETE',
            entity_type='Hen',
            entity_id=str(instance.id),
            user=self.request.user,
            old_values={'hen_number': instance.hen_number, 'weight': str(instance.weight)},
            request=self.request
        )
        instance.delete()

class HenImageUploadView(APIView):
    parser_classes = (MultiPartParser, FormParser)
    permission_classes = [CanUpdateHen]

    def post(self, request, id):
        hen = get_object_or_404(Hen, id=id)
        files = request.FILES.getlist('images')

        if not files:
            return Response(
                {'success': False, 'message': 'No image files provided in request.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        for f in files:
            validate_image_file(f)

        created_images = []
        with transaction.atomic():
            for f in files:
                img = HenImage.objects.create(hen=hen, image=f)
                created_images.append(img)

            # Set primary image if not set
            if not hen.image and created_images:
                hen.image = created_images[0].image
                hen.save(update_fields=['image'])

        AuditLog.log(
            action='UPDATE',
            entity_type='Hen',
            entity_id=str(hen.id),
            user=request.user,
            new_values={'uploaded_images_count': len(created_images)},
            request=request
        )

        serializer = HenImageSerializer(created_images, many=True, context={'request': request})
        return Response({
            'success': True,
            'message': f'{len(created_images)} images uploaded successfully.',
            'data': serializer.data
        }, status=status.HTTP_201_CREATED)

class HenImageDeleteView(APIView):
    permission_classes = [CanDeleteHen]

    def delete(self, request, hen_id, image_id):
        image = get_object_or_404(HenImage, id=image_id, hen_id=hen_id)
        image.delete()

        AuditLog.log(
            action='DELETE',
            entity_type='HenImage',
            entity_id=str(image_id),
            user=request.user,
            old_values={'hen_id': str(hen_id)},
            request=request
        )

        return Response({
            'success': True,
            'message': 'Image deleted successfully.'
        }, status=status.HTTP_200_OK)


class CustomerBatchHenCreateView(APIView):
    """
    Batch-creates Marga & Margee hens for a customer with sequential hen_number (H001, H002...)
    and strictly enforces Admin-configured RateSetting rates (ignores client-supplied rates).
    """
    permission_classes = [CanCreateHen]

    def post(self, request, customer_id):
        customer = get_object_or_404(Customer, id=customer_id)
        hens_payload = request.data.get('hens')
        if not isinstance(hens_payload, list) or not hens_payload:
            return Response(
                {'success': False, 'message': 'A non-empty list of hens is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        marga_rate = RateSetting.get_current_rate('MARGA') or Decimal('0.00')
        margee_rate = RateSetting.get_current_rate('MARGEE') or Decimal('0.00')

        validated_rows = []
        for idx, row in enumerate(hens_payload):
            hen_type = str(row.get('type', '')).upper()
            if hen_type not in ('MARGA', 'MARGEE'):
                return Response(
                    {'success': False, 'message': f'Row {idx + 1}: invalid hen type.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                weight = Decimal(str(row.get('weight', '0')))
            except Exception:
                return Response(
                    {'success': False, 'message': f'Row {idx + 1}: invalid weight.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if weight <= Decimal('0'):
                return Response(
                    {'success': False, 'message': f'Row {idx + 1}: weight must be greater than 0.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            rate = marga_rate if hen_type == 'MARGA' else margee_rate
            validated_rows.append({
                'type': hen_type,
                'weight': weight,
                'rate_applied': rate,
                'notes': str(row.get('notes', '')).strip(),
            })

        existing_count = Hen.objects.filter(customer=customer).count()
        created_hens = []
        with transaction.atomic():
            for offset, row in enumerate(validated_rows, start=1):
                seq = existing_count + offset
                hen = Hen.objects.create(
                    customer=customer,
                    hen_number=f'H{seq:03d}',
                    type=row['type'],
                    weight=row['weight'],
                    rate_applied=row['rate_applied'],
                    notes=row['notes'],
                    created_by=request.user,
                )
                created_hens.append(hen)

        AuditLog.log(
            action='CREATE',
            entity_type='HenBatch',
            entity_id=str(customer.id),
            user=request.user,
            new_values={'count': len(created_hens), 'customer_id': str(customer.id)},
            request=request,
        )

        serializer = HenSerializer(created_hens, many=True, context={'request': request})
        return Response({
            'success': True,
            'message': f'{len(created_hens)} hens added successfully.',
            'data': serializer.data,
        }, status=status.HTTP_201_CREATED)
