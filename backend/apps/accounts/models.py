from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.core.validators import RegexValidator
from django.db import models

mobile_validator = RegexValidator(
    regex=r"^\+?[1-9]\d{7,14}$",
    message="Enter a valid mobile number (8 to 15 digits, optional leading '+').",
)


class UserManager(BaseUserManager):
    """Custom manager for User with ADMIN and USER roles."""

    def create_user(self, username: str, phone: str, full_name: str, password: str | None = None, **extra_fields):
        if not username:
            raise ValueError("Username is required.")
        if not phone:
            raise ValueError("Phone number is required.")
        user = self.model(
            username=username.strip(),
            phone=phone.strip(),
            full_name=full_name.strip(),
            **extra_fields,
        )
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, username: str, phone: str, full_name: str, password: str | None = None, **extra_fields):
        extra_fields.setdefault("role", User.Role.ADMIN)
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        return self.create_user(username, phone, full_name, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """Custom User model supporting Admin (owner) and User (hen cutting person)."""

    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Admin (Owner)"
        USER = "USER", "User (Cutting Staff)"

    username = models.CharField(max_length=50, unique=True)
    phone = models.CharField(max_length=20, unique=True, validators=[mobile_validator])
    full_name = models.CharField(max_length=120)
    profile_photo = models.ImageField(upload_to="profiles/%Y/%m/%d/", max_length=500, null=True, blank=True)
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.USER)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)

    # Granular field-level overrides (default False for security)
    can_view_customer_phone = models.BooleanField(default=False)
    can_view_rates = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = ["phone", "full_name"]

    class Meta:
        db_table = "users"
        indexes = [
            models.Index(fields=["role", "is_active"], name="idx_users_role_active"),
        ]

    @property
    def is_admin(self) -> bool:
        return self.role == self.Role.ADMIN or self.is_superuser

    def __str__(self) -> str:
        return f"{self.full_name} ({self.role})"
