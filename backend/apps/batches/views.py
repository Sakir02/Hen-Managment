from datetime import date as dt_date
from decimal import Decimal
from django.db import transaction
from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdminOrAssignedUser, IsAdminRole
from apps.audit.utils import log_audit
from apps.batches.models import MAX_BATCH_PHOTOS, Batch, BatchPhoto, HenRate, HenRateHistory
from apps.batches.serializers import (
    BatchAdminSerializer,
    BatchAllocateSerializer,
    BatchPhotoSerializer,
    BatchUserSerializer,
    BatchWorkUpdateSerializer,
    HenRateHistorySerializer,
    HenRateSerializer,
)


class DashboardSummaryView(APIView):
    """Role-filtered daily summary (Admin gets full metrics; User gets assigned batch counts only)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        date_str = request.query_params.get("date")
        if not date_str:
            target_date = timezone.localdate()
        else:
            try:
                target_date = dt_date.fromisoformat(date_str)
            except ValueError:
                return Response({"detail": "Invalid date format. Use YYYY-MM-DD."}, status=status.HTTP_400_BAD_REQUEST)

        qs = Batch.objects.filter(batch_date=target_date)
        if not request.user.is_admin:
            qs = qs.filter(assigned_user=request.user)

        counts = qs.aggregate(
            allocated=Count("id", filter=Q(status=Batch.Status.ALLOCATED)),
            in_progress=Count("id", filter=Q(status=Batch.Status.IN_PROGRESS)),
            submitted=Count("id", filter=Q(status=Batch.Status.SUBMITTED)),
            completed=Count("id", filter=Q(status=Batch.Status.COMPLETED)),
        )

        if not request.user.is_admin:
            return Response({"date": str(target_date), "my_batches": counts})

        from apps.billing.models import Bill, Payment
        from apps.notifications.models import WhatsAppLog

        today_billed = (
            Bill.objects.filter(issued_at__date=target_date)
            .exclude(status=Bill.Status.VOID)
            .aggregate(total=Sum("net_payable"))
            .get("total")
            or Decimal("0.00")
        )
        today_paid = (
            Payment.objects.filter(payment_date__date=target_date, is_reversed=False)
            .aggregate(total=Sum("amount"))
            .get("total")
            or Decimal("0.00")
        )
        all_billed = (
            Bill.objects.exclude(status=Bill.Status.VOID).aggregate(total=Sum("net_payable")).get("total")
            or Decimal("0.00")
        )
        all_paid = (
            Payment.objects.filter(is_reversed=False).aggregate(total=Sum("amount")).get("total")
            or Decimal("0.00")
        )
        outstanding = (all_billed - all_paid).quantize(Decimal("0.01"))
        failed_wa = WhatsAppLog.objects.filter(status=WhatsAppLog.Status.FAILED).count()

        return Response(
            {
                "date": str(target_date),
                "batches": counts,
                "total_billed": str(today_billed),
                "payments_received": str(today_paid),
                "total_outstanding": str(outstanding),
                "failed_whatsapp_count": failed_wa,
            }
        )


class BatchListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        return [IsAuthenticated()]

    def get_queryset(self):
        qs = Batch.objects.select_related("customer", "assigned_user").prefetch_related("items__weight_entries", "photos")
        if not self.request.user.is_admin:
            qs = qs.filter(assigned_user=self.request.user)
        batch_date = self.request.query_params.get("date")
        batch_status = self.request.query_params.get("status")
        if batch_date:
            qs = qs.filter(batch_date=batch_date)
        if batch_status in dict(Batch.Status.choices):
            qs = qs.filter(status=batch_status)
        return qs

    def get_serializer_class(self):
        if self.request.method == "POST":
            return BatchAllocateSerializer
        return BatchAdminSerializer if self.request.user.is_admin else BatchUserSerializer

    def create(self, request, *args, **kwargs):
        serializer = BatchAllocateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        batch = serializer.save()
        log_audit(
            actor=request.user,
            action="BATCH_ALLOCATED",
            entity_type="Batch",
            entity_id=batch.id,
            new_values={"batch_code": batch.batch_code, "customer_id": batch.customer_id},
            request=request,
        )
        batch = Batch.objects.select_related("customer", "assigned_user").prefetch_related("items__weight_entries", "photos").get(pk=batch.pk)
        out_cls = BatchAdminSerializer if request.user.is_admin else BatchUserSerializer
        return Response(out_cls(batch, context={"request": request}).data, status=status.HTTP_201_CREATED)


class BatchDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated, IsAdminOrAssignedUser]
    queryset = Batch.objects.select_related("customer", "assigned_user").prefetch_related("items__weight_entries", "photos")

    def get_serializer_class(self):
        if self.request.method in ["PATCH", "PUT"]:
            return BatchWorkUpdateSerializer
        return BatchAdminSerializer if self.request.user.is_admin else BatchUserSerializer

    def update(self, request, *args, **kwargs):
        batch = self.get_object()
        serializer = BatchWorkUpdateSerializer(batch, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        updated_batch = serializer.save()
        log_audit(
            actor=request.user,
            action="BATCH_UPDATED",
            entity_type="Batch",
            entity_id=updated_batch.id,
            request=request,
        )
        refreshed = Batch.objects.select_related("customer", "assigned_user").prefetch_related("items__weight_entries", "photos").get(pk=updated_batch.pk)
        out_cls = BatchAdminSerializer if request.user.is_admin else BatchUserSerializer
        return Response(out_cls(refreshed, context={"request": request}).data)


class BatchPhotoUploadView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrAssignedUser]
    parser_classes = [MultiPartParser, FormParser]

    @transaction.atomic
    def post(self, request, pk):
        batch = generics.get_object_or_404(Batch.objects.select_for_update(), pk=pk)
        self.check_object_permissions(request, batch)
        if batch.status in [Batch.Status.SUBMITTED, Batch.Status.COMPLETED, Batch.Status.CANCELLED]:
            return Response({"detail": "Cannot upload photos to a closed batch."}, status=status.HTTP_400_BAD_REQUEST)

        multi_files = request.FILES.getlist("images")
        single_file = request.FILES.get("image")
        files = multi_files if multi_files else ([single_file] if single_file else [])
        if not files:
            return Response({"detail": "At least one photo file is required."}, status=status.HTTP_400_BAD_REQUEST)

        existing_count = batch.photos.count()
        if existing_count + len(files) > MAX_BATCH_PHOTOS:
            remaining = max(0, MAX_BATCH_PHOTOS - existing_count)
            return Response(
                {
                    "detail": (
                        f"Maximum {MAX_BATCH_PHOTOS} photos allowed per batch "
                        f"({existing_count}/{MAX_BATCH_PHOTOS} already uploaded, {remaining} slot(s) remaining)."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        photo_stage = request.data.get("photo_stage", BatchPhoto.PhotoStage.BEFORE_CUTTING)
        hen_type = request.data.get("hen_type", BatchPhoto.HenType.COMBINED)

        validated_serializers = []
        for file_obj in files:
            serializer = BatchPhotoSerializer(
                data={
                    "photo_stage": photo_stage,
                    "hen_type": hen_type,
                    "image": file_obj,
                }
            )
            serializer.is_valid(raise_exception=True)
            validated_serializers.append(serializer)

        created_photos = []
        for serializer in validated_serializers:
            img = serializer.validated_data["image"]
            photo = serializer.save(
                batch=batch,
                uploaded_by=request.user,
                mime_type=getattr(img, "content_type", ""),
                file_size_bytes=img.size,
            )
            created_photos.append(photo)

        if batch.status == Batch.Status.ALLOCATED:
            batch.status = Batch.Status.IN_PROGRESS
            batch.save(update_fields=["status", "updated_at"])

        serialized_photos = BatchPhotoSerializer(created_photos, many=True, context={"request": request}).data
        if multi_files:
            return Response(
                {
                    "photos": serialized_photos,
                    "photo_count": existing_count + len(created_photos),
                    "max_photos": MAX_BATCH_PHOTOS,
                },
                status=status.HTTP_201_CREATED,
            )
        single_data = dict(serialized_photos[0])
        single_data["photo_count"] = existing_count + 1
        single_data["max_photos"] = MAX_BATCH_PHOTOS
        return Response(single_data, status=status.HTTP_201_CREATED)


class BatchPhotoDeleteView(APIView):
    permission_classes = [IsAuthenticated, IsAdminOrAssignedUser]

    def delete(self, request, pk, photo_id):
        batch = generics.get_object_or_404(Batch, pk=pk)
        self.check_object_permissions(request, batch)
        if batch.status in [Batch.Status.SUBMITTED, Batch.Status.COMPLETED, Batch.Status.CANCELLED]:
            return Response({"detail": "Cannot delete photos from a closed batch."}, status=status.HTTP_400_BAD_REQUEST)
        photo = generics.get_object_or_404(BatchPhoto, pk=photo_id, batch=batch)
        photo.image.delete(save=False)
        photo.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class BatchSubmitView(APIView):
    """Submits a batch, creates an immutable Bill from BEFORE-cutting weights, and triggers WhatsApp."""

    permission_classes = [IsAuthenticated, IsAdminOrAssignedUser]

    @transaction.atomic
    def post(self, request, pk):
        from apps.billing.models import Bill
        from apps.notifications.services import dispatch_whatsapp_for_batch

        batch = generics.get_object_or_404(
            Batch.objects.select_for_update().select_related("customer").prefetch_related("items", "photos"),
            pk=pk,
        )
        self.check_object_permissions(request, batch)

        if batch.status in [Batch.Status.SUBMITTED, Batch.Status.COMPLETED, Batch.Status.CANCELLED]:
            return Response({"detail": "Batch is already submitted or closed."}, status=status.HTTP_400_BAD_REQUEST)

        items = list(batch.items.all())
        if not items:
            return Response({"detail": "Batch has no hen items."}, status=status.HTTP_400_BAD_REQUEST)

        for it in items:
            if it.hen_count <= 0 or it.before_cutting_weight_kg <= Decimal("0.000"):
                return Response(
                    {"detail": f"{it.hen_type} must have hen count > 0 and Weight > 0."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if it.after_cutting_weight_kg is not None and it.after_cutting_weight_kg > it.before_cutting_weight_kg:
                return Response(
                    {"detail": f"{it.hen_type} after-cutting weight cannot exceed before-cutting weight."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            it.recalculate_line_amount()
            it.save()

        has_before = batch.photos.filter(photo_stage=BatchPhoto.PhotoStage.BEFORE_CUTTING).exists()
        if not has_before:
            return Response(
                {"detail": "At least 1 before-cutting photo is required before submission."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        marga_amt = sum((it.line_amount for it in items if it.hen_type == "MARGA"), Decimal("0.00"))
        margee_amt = sum((it.line_amount for it in items if it.hen_type == "MARGEE"), Decimal("0.00"))
        total_amt = (marga_amt + margee_amt).quantize(Decimal("0.01"))

        now = timezone.now()
        bill_number = f"INV-{batch.batch_code}"
        bill = Bill.objects.create(
            bill_number=bill_number,
            batch=batch,
            customer=batch.customer,
            marga_amount=marga_amt,
            margee_amount=margee_amt,
            total_amount=total_amt,
            adjustment_total=Decimal("0.00"),
            net_payable=total_amt,
            status=Bill.Status.UNPAID,
            issued_at=now,
        )

        batch.status = Batch.Status.SUBMITTED
        batch.submitted_at = now
        batch.submitted_by = request.user
        batch.save(update_fields=["status", "submitted_at", "submitted_by", "updated_at"])

        log_audit(
            actor=request.user,
            action="BATCH_SUBMITTED",
            entity_type="Batch",
            entity_id=batch.id,
            new_values={"bill_number": bill.bill_number, "total_amount": str(bill.total_amount)},
            request=request,
        )

        transaction.on_commit(lambda: dispatch_whatsapp_for_batch(batch))

        out_cls = BatchAdminSerializer if request.user.is_admin else BatchUserSerializer
        return Response(out_cls(batch, context={"request": request}).data, status=status.HTTP_200_OK)


class HenRateListCreateView(APIView):
    """Admin-only Hen Rate management: view current rates, history, and add new rate."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        rates = HenRate.objects.select_related("created_by").all()
        today = timezone.localdate()
        current_marga = (
            HenRate.objects.filter(hen_type="MARGA", is_active=True, effective_date__lte=today)
            .order_by("-effective_date", "-updated_at", "-id")
            .first()
        )
        current_margee = (
            HenRate.objects.filter(hen_type="MARGEE", is_active=True, effective_date__lte=today)
            .order_by("-effective_date", "-updated_at", "-id")
            .first()
        )
        history = HenRateHistory.objects.select_related("changed_by").all()[:50]

        return Response(
            {
                "current_rates": {
                    "MARGA": HenRateSerializer(current_marga).data if current_marga else None,
                    "MARGEE": HenRateSerializer(current_margee).data if current_margee else None,
                },
                "rates": HenRateSerializer(rates, many=True).data,
                "history": HenRateHistorySerializer(history, many=True).data,
            }
        )

    @transaction.atomic
    def post(self, request):
        serializer = HenRateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        prev = (
            HenRate.objects.filter(hen_type=serializer.validated_data["hen_type"])
            .order_by("-effective_date", "-updated_at", "-id")
            .first()
        )
        rate = serializer.save(created_by=request.user)
        HenRateHistory.objects.create(
            hen_rate=rate,
            hen_type=rate.hen_type,
            previous_rate_per_kg=prev.selling_rate_per_kg if prev else None,
            new_rate_per_kg=rate.selling_rate_per_kg,
            effective_date=rate.effective_date,
            reason=request.data.get("reason") or rate.notes,
            changed_by=request.user,
        )
        log_audit(
            actor=request.user,
            action="RATE_CREATED",
            entity_type="HenRate",
            entity_id=rate.id,
            new_values={"hen_type": rate.hen_type, "selling_rate_per_kg": str(rate.selling_rate_per_kg)},
            request=request,
        )
        return Response(HenRateSerializer(rate).data, status=status.HTTP_201_CREATED)


class HenRateDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Admin-only endpoint to view, edit, or delete a specific rate."""

    permission_classes = [IsAdminRole]
    serializer_class = HenRateSerializer
    queryset = HenRate.objects.select_related("created_by").all()

    @transaction.atomic
    def perform_update(self, serializer):
        old_rate = serializer.instance.selling_rate_per_kg
        rate = serializer.save()
        HenRateHistory.objects.create(
            hen_rate=rate,
            hen_type=rate.hen_type,
            previous_rate_per_kg=old_rate,
            new_rate_per_kg=rate.selling_rate_per_kg,
            effective_date=rate.effective_date,
            reason=self.request.data.get("reason") or rate.notes,
            changed_by=self.request.user,
        )
        log_audit(
            actor=self.request.user,
            action="RATE_UPDATED",
            entity_type="HenRate",
            entity_id=rate.id,
            old_values={"selling_rate_per_kg": str(old_rate)},
            new_values={"selling_rate_per_kg": str(rate.selling_rate_per_kg)},
            request=self.request,
        )
