from django.urls import path
from apps.chat.views import ChatMarkReadView, ChatMessageListCreateView, ChatThreadListView

urlpatterns = [
    path("chats/threads/", ChatThreadListView.as_view(), name="chat-thread-list"),
    path("chats/threads/<int:pk>/messages/", ChatMessageListCreateView.as_view(), name="chat-message-list-create"),
    path("chats/threads/<int:pk>/read/", ChatMarkReadView.as_view(), name="chat-mark-read"),
]
