from django.contrib import admin
from apps.chat.models import ChatMessage, ChatThread

admin.site.register(ChatThread)
admin.site.register(ChatMessage)
