from django.db.models import Q
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.chat.models import ChatMessage, ChatThread
from apps.chat.serializers import ChatMessageSerializer, ChatThreadSerializer


def _ensure_threads_for_user(current_user: User):
    """Auto-creates strict 1:1 Admin<->User threads so neither side ever sees a group chat."""
    if current_user.is_admin:
        staff_users = User.objects.filter(role=User.Role.USER, is_active=True)
        for staff in staff_users:
            ChatThread.objects.get_or_create(admin=current_user, user=staff)
    else:
        admin_user = User.objects.filter(role=User.Role.ADMIN, is_active=True).order_by("id").first()
        if admin_user:
            ChatThread.objects.get_or_create(admin=admin_user, user=current_user)


def _get_authorized_thread(thread_id: int, user: User) -> ChatThread:
    thread = generics.get_object_or_404(ChatThread.objects.select_related("admin", "user"), pk=thread_id)
    if user.id not in (thread.admin_id, thread.user_id):
        raise PermissionDenied("You are not a participant of this 1:1 chat.")
    return thread


class ChatThreadListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ChatThreadSerializer

    def get_queryset(self):
        _ensure_threads_for_user(self.request.user)
        return (
            ChatThread.objects.select_related("admin", "user")
            .prefetch_related("messages")
            .filter(Q(admin=self.request.user) | Q(user=self.request.user))
            .order_by("-last_message_at", "id")
        )


class ChatMessageListCreateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request, pk):
        thread = _get_authorized_thread(pk, request.user)
        messages = thread.messages.select_related("sender").all()
        return Response(ChatMessageSerializer(messages, many=True, context={"request": request}).data)

    def post(self, request, pk):
        thread = _get_authorized_thread(pk, request.user)
        client_temp_id = (request.data.get("client_temp_id") or "").strip()
        if client_temp_id:
            existing = thread.messages.filter(sender=request.user, client_temp_id=client_temp_id).first()
            if existing:
                return Response(ChatMessageSerializer(existing, context={"request": request}).data, status=status.HTTP_200_OK)

        serializer = ChatMessageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        msg = serializer.save(thread=thread, sender=request.user)
        thread.last_message_at = msg.created_at
        thread.save(update_fields=["last_message_at"])
        return Response(ChatMessageSerializer(msg, context={"request": request}).data, status=status.HTTP_201_CREATED)


class ChatMarkReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        thread = _get_authorized_thread(pk, request.user)
        updated = (
            ChatMessage.objects.filter(thread=thread, is_read=False)
            .exclude(sender=request.user)
            .update(is_read=True, read_at=timezone.now())
        )
        return Response({"marked_read": updated})
