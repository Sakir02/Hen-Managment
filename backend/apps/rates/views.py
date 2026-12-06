from decimal import Decimal
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.access_control.permissions import IsAdminRole
from apps.audit.models import AuditLog
from .models import RateSetting
from .serializers import RateSettingSerializer


class RateSettingView(APIView):
    """
    GET: Returns current active MARGA & MARGEE rates (accessible to all authenticated users).
    POST: Strictly Admin-only. Updates MARGA and/or MARGEE rates and logs RATE_CHANGE.
    """

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAdminRole()]
        return [IsAuthenticated()]

    def get(self, request):
        marga = RateSetting.get_current_rate('MARGA')
        margee = RateSetting.get_current_rate('MARGEE')
        history = RateSetting.objects.all()[:20]
        return Response({
            'success': True,
            'rates': {
                'MARGA': float(marga) if marga is not None else 0.0,
                'MARGEE': float(margee) if margee is not None else 0.0,
            },
            'history': RateSettingSerializer(history, many=True).data,
        }, status=status.HTTP_200_OK)

    def post(self, request):
        old_marga = RateSetting.get_current_rate('MARGA')
        old_margee = RateSetting.get_current_rate('MARGEE')

        updated = {}
        for hen_type in ('MARGA', 'MARGEE'):
            if hen_type in request.data and request.data[hen_type] is not None:
                try:
                    val = Decimal(str(request.data[hen_type]))
                except Exception:
                    return Response(
                        {'success': False, 'message': f'Invalid rate for {hen_type}.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if val <= Decimal('0'):
                    return Response(
                        {'success': False, 'message': f'{hen_type} rate must be greater than 0.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                RateSetting.objects.create(
                    hen_type=hen_type,
                    rate_per_kg=val,
                    is_active=True,
                    updated_by=request.user,
                )
                updated[hen_type] = float(val)

        if not updated:
            return Response(
                {'success': False, 'message': 'Provide MARGA and/or MARGEE rate.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        AuditLog.log(
            action='RATE_CHANGE',
            entity_type='RateSetting',
            entity_id='GLOBAL',
            user=request.user,
            old_values={
                'MARGA': float(old_marga) if old_marga is not None else None,
                'MARGEE': float(old_margee) if old_margee is not None else None,
            },
            new_values=updated,
            request=request,
        )

        return Response({
            'success': True,
            'rates': {
                'MARGA': float(RateSetting.get_current_rate('MARGA') or 0),
                'MARGEE': float(RateSetting.get_current_rate('MARGEE') or 0),
            },
        }, status=status.HTTP_200_OK)
