# LoyalFrost — Complete Full-Stack Multi-Tenant QR-to-WhatsApp Loyalty SaaS

## What's Inside
- **`loyalfrost-frontend-preview.html`** — Instant standalone preview of all 5 routes (open directly in any browser with zero setup). Includes your transparent LoyalFrost logo, glossy branded QR hero card, custom shop type + manual retention days + live ArcGIS map picker, owner Cashier PIN & authorized staff controls, and live cashier bill discount calculator.
- **`frontend/`** — Next.js 15 (App Router, TypeScript, Tailwind CSS) with updated high-contrast phone-first design and brand assets in `frontend/public/assets/`.
- **`backend/`** — Python 3.11+ FastAPI API server with:
  - Cryptographically secure weighted discount engine (`secrets.randbelow`)
  - Anti-fraud coupon generator + atomic redemption with exact `discount_amount_inr` & `final_payable_inr` bill math
  - Meta WhatsApp Cloud API v21.0 client + Demo Simulation Mode + 6 master templates
  - Owner Cashier PIN rotation (`PUT /api/v1/owner/cashier-pin`), authorized staff CRUD, and WhatsApp invite link generator
  - Super-Admin onboarding supporting custom shop type, manual retention days (1–365), and shop geolocation (`lat`, `lng`)
  - APScheduler IST retention engine & 5-layer anti-spam guard
- **`supabase/migrations/`** — Run in order:
  1. `001_init_schema.sql`
  2. `002_messaging_and_giftcards.sql`
  3. `003_locations_and_cashier_staff.sql`

## Quick Start
### 1. Instant Preview (No Setup)
Double-click `loyalfrost-frontend-preview.html` in Chrome, Safari, or Edge.
- Default demo Cashier PIN: `1234`
- Sample vouchers: `WELC-08-K9M4` (8% OFF) and `GIFT-250-P4X7` (₹250 Gift Card, min bill ₹799)

### 2. Backend (FastAPI)
```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 3. Frontend (Next.js 15)
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

### 4. Tests
```bash
cd backend
pytest tests/test_core_services.py
```
