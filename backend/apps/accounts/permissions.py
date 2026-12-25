from rest_framework.permissions import BasePermission


class IsAdminRole(BasePermission):
    """Allows access only to authenticated Admin users."""

    message = "Admin access required."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_active
            and request.user.is_admin
        )


class IsAdminOrAssignedUser(BasePermission):
    """Allows Admin full access, or User access only to batches assigned to them."""

    message = "You do not have permission to access this batch."

    def has_object_permission(self, request, view, obj) -> bool:
        if not (request.user and request.user.is_authenticated and request.user.is_active):
            return False
        if request.user.is_admin:
            return True
        return getattr(obj, "assigned_user_id", None) == request.user.id
