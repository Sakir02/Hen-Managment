# Generated migration - Removes address and photo fields per documentation requirements
# Documentation states: "Do not include an Address field in the customer creation form"
# and "Do not include a 'select photo from gallery' option in the customer creation form"

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('customers', '0001_initial'),  # Fixed to match existing migrations
    ]

    operations = [
        migrations.RemoveField(
            model_name='customer',
            name='address',
        ),
        migrations.RemoveField(
            model_name='customer',
            name='photo',
        ),
    ]
