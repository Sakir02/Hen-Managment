from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/auth/', include('apps.authentication.urls')),
    path('api/', include('apps.customers.urls')),
    path('api/', include('apps.hens.urls')),
    path('api/', include('apps.payments.urls')),
    path('api/', include('apps.rates.urls')),
    path('api/acl/', include('apps.access_control.urls')),
    path('api/', include('apps.audit.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
