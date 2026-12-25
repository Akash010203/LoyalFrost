# LoyalFrost — Multi-Tenant QR-to-WhatsApp Loyalty & AI Retention SaaS (v2)

## Stack
- **Frontend:** Next.js 15 (App Router, TypeScript `.tsx`, Tailwind CSS), Clerk Auth (`@clerk/nextjs`), Leaflet + ArcGIS World Street Map, `qrcode`
- **Backend:** Python 3.11+ FastAPI, Pydantic v2, Clerk JWKS (`PyJWT[crypto]`), `bcrypt`, `APScheduler` (Asia/Kolkata), `openpyxl`, `httpx` (Meta WhatsApp Cloud API v21.0)
- **Database:** Supabase PostgreSQL (`supabase/migrations/001`–`006`)

## Supabase Migrations
Run in order in the Supabase SQL Editor:
1. `supabase/migrations/001_init_schema.sql`
2. `supabase/migrations/002_messaging_and_giftcards.sql`
3. `supabase/migrations/003_locations_and_cashier_staff.sql`
4. `supabase/migrations/004_master_saas_v2.sql`
5. `supabase/migrations/005_auto_retention_media.sql`
6. `supabase/migrations/006_three_gift_modes.sql`
7. `supabase/migrations/007_supabase_rls_and_indexes.sql`
8. `supabase/migrations/008_index_message_logs_customer.sql`
9. `supabase/migrations/009_cashier_optional_email.sql`
10. `supabase/migrations/010_better_luck_weight.sql`

## Routes
- `/` — Landing page, live QR hero card, and 1-Day Owner Trial CTA
- `/demo` — Self-serve 24-hour owner trial store creator (`POST /api/v1/demo/start-1day-trial`)
- `/c/[slug]?qr={unique_qr_token}` — Strictly isolated mobile QR capture (Name, 10-digit WhatsApp, Birthday — zero login, 10-min expiry)
- `/redeem/[slug]` — Strictly isolated Cashier counter (4-digit PIN — demo PIN `1234`, live bill math, manual capture when enabled)
- `/dashboard/login` & `/dashboard` — Owner Portal (Clerk-authenticated when Clerk keys are configured; 4-digit Demo PIN `1234` while Clerk keys are pending)
- `/admin` — Super-Admin Cockpit (Clerk-authenticated and restricted to the configured `SUPER_ADMIN_EMAILS` allowlist)

## Quick Start

### Cloudinary campaign images

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the backend environment. The owner dashboard's campaign image uploader then stores images in Cloudinary under `loyalfrost/campaigns` and uses the returned HTTPS URL for previews and WhatsApp delivery. PNG, JPEG, and WEBP uploads remain limited to 4 MB. When all three settings are blank, uploads use the existing local storage. Partial configuration returns an error.

Super-admin API access is restricted to the email addresses in `SUPER_ADMIN_EMAILS` in `backend/.env`. The configured default allowlist contains `akashupadhyay0303@gmail.com` and `akashupadhyay010203@gmail.com`. Super-admin access requires Clerk; the former shared demo PIN is disabled.

### 1. Backend (FastAPI)
```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 2. Frontend (Next.js 15)
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

### Laptop + phone on the same Wi-Fi

1. Start the backend with `uvicorn app.main:app --reload --host 0.0.0.0 --port 8000`.
2. Start the frontend with `npm run dev` (it binds to all network interfaces).
3. Find the laptop IPv4 address:
   - Windows PowerShell: `ipconfig`
   - Use the address from the active Wi-Fi adapter, for example `192.168.1.25`.
4. Open `http://192.168.1.25:3000` on the phone.

The Next.js development server proxies `/api/*` and `/health` to the FastAPI server, so the phone does not need `localhost:8000` or a separate frontend API configuration. For deployed hosting, set `NEXT_PUBLIC_API_URL` to the public HTTPS backend URL and `ALLOWED_ORIGINS` to the public frontend URL.

### 3. Tests
```bash
cd backend
pytest tests/test_core_services.py
```
