# LoyalFrost — Multi-Tenant QR-to-WhatsApp Loyalty & AI Retention SaaS (v2)

## Stack
- **Frontend:** Next.js 15 (App Router, TypeScript `.tsx`, Tailwind CSS), Clerk Auth (`@clerk/nextjs`), Leaflet + ArcGIS World Street Map, `qrcode`
- **Backend:** Python 3.11+ FastAPI, Pydantic v2, Clerk JWKS (`PyJWT[crypto]`), `bcrypt`, `APScheduler` (Asia/Kolkata), `openpyxl`, `httpx` (Meta WhatsApp Cloud API v21.0)
- **Database:** Supabase PostgreSQL (`supabase/migrations/001`–`004`)

## Supabase Migrations
Run in order in the Supabase SQL Editor:
1. `supabase/migrations/001_init_schema.sql`
2. `supabase/migrations/002_messaging_and_giftcards.sql`
3. `supabase/migrations/003_locations_and_cashier_staff.sql`
4. `supabase/migrations/004_master_saas_v2.sql`

## Routes
- `/` — Landing page, live QR hero card, and 1-Day Owner Trial CTA
- `/demo` — Self-serve 24-hour owner trial store creator (`POST /api/v1/demo/start-1day-trial`)
- `/c/[slug]?qr={unique_qr_token}` — Strictly isolated mobile QR capture (10-min expiry, dark-foil scratch card)
- `/redeem/[slug]` — Strictly isolated Cashier counter (4–6 digit PIN, live bill math, manual capture when enabled)
- `/dashboard/login` & `/dashboard` — Clerk-authenticated Owner Portal (KPIs, AI messaging + image header, 95/5 & custom slots, Unique QR, Cashier PIN & staff, `.xlsx` export)
- `/admin` — Clerk Super-Admin Cockpit (`SUPER_ADMIN_EMAILS`)

## Quick Start
### 1. Backend (FastAPI)
```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Next.js 15)
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

### 3. Tests
```bash
cd backend
pytest tests/test_core_services.py
```
