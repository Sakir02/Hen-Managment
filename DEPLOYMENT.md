# Hen Business Management System — Deployment & Operations Guide

## 1. Architecture Overview
- **Backend:** Python + Django 4.2 LTS + Django REST Framework (`backend/`)
- **Database:** MySQL / MariaDB (`hen_business_db`, `utf8mb4_unicode_ci`) — *MySQL only*
- **Web Portal:** React + TypeScript (`web/`)
- **Mobile App:** React Native + JavaScript (`mobile/`)

---

## 2. Backend Setup (Django + MySQL)
1. Copy `backend/.env.example` to `backend/.env` and set production values:
   - `DJANGO_SECRET_KEY` (strong random 50+ char string)
   - `DJANGO_DEBUG=False`
   - `ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS`
   - `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE=hen_business_db`, `MYSQL_USER`, `MYSQL_PASSWORD`
   - `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_TEMPLATE_NAME`
2. Create the MySQL database:
   ```sql
   CREATE DATABASE IF NOT EXISTS hen_business_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
3. Install dependencies and apply migrations:
   ```powershell
   backend\.venv\Scripts\pip.exe install -r backend\requirements.txt
   backend\.venv\Scripts\python.exe backend\manage.py migrate
   ```
4. Create the initial Admin (owner) account:
   ```powershell
   backend\.venv\Scripts\python.exe backend\manage.py createsuperuser
   ```
   *(Ensure `role = 'ADMIN'` is set on the owner user in Django Admin or shell.)*

---

## 3. Web Portal Setup (React + TypeScript)
1. Set `VITE_API_BASE_URL` in `web/.env` to your backend API URL (e.g., `https://api.yourdomain.com/api/v1`).
2. Build for production:
   ```powershell
   cd web
   npm install
   npx tsc --noEmit
   npm run build
   ```
3. Serve `web/dist/` via Nginx/IIS/static host and proxy `/api/` and `/media/` to Django.

---

## 4. Mobile App Setup (React Native + JavaScript)
1. Set `EXPO_PUBLIC_API_BASE_URL` in `mobile/.env` to your backend LAN/production URL (e.g., `http://192.168.1.50:8000/api/v1` for physical devices, `http://10.0.2.2:8000/api/v1` for Android Emulator).
2. Run locally or build APK/AAB via Expo EAS:
   ```powershell
   cd mobile
   npm install
   npx expo start
   ```

---

## 5. Official WhatsApp Business Cloud API Setup
1. Complete Meta Business Portfolio verification and link a dedicated business phone number.
2. Create an approved Utility Template named `hen_batch_bill_combined` with:
   - **Header:** Image (actual batch photo)
   - **Body:** 5 variables (`customer_name`, `batch_code`, `marga_summary`, `margee_summary`, `combined_total`)
3. Configure Meta Webhook URL to `https://api.yourdomain.com/api/v1/webhooks/whatsapp/` with your `WHATSAPP_VERIFY_TOKEN` and subscribe to `messages` status updates.
4. Any failed deliveries appear in **WhatsApp Logs** in the Admin Web Portal with a **Retry** button.

---

## 6. Backups & Restore Testing
- Run `scripts\backup_and_restore.ps1` daily (via Windows Task Scheduler) to back up `hen_business_db` and `backend\media\`.
- **Restore Test (Monthly):** Restore the `.sql` dump into a test database (`mysql -u root hen_business_restore_test < backup.sql`) and verify row counts and sample batch photos from `media_*.zip`.
