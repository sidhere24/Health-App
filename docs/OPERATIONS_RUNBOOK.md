# HydraPrep 2.0 — Production Operations & Launch Runbook

## 1. Environment Configuration
Required in production (see `.env.example`):
- `DATABASE_URL` — PostgreSQL connection string (`postgresql://...`)
- `JWT_SECRET` — Strong random `>= 32` byte secret for session token signing
- `GEMINI_API_KEY` — Gemini API key for opt-in AI workflows
- `SPOONACULAR_API_KEY` — Optional Spoonacular key for external recipe search
- `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` — Live Stripe checkout + HMAC webhook verification
- `REVENUECAT_WEBHOOK_SECRET` — Mobile App Store / Google Play entitlement webhook verification

## 2. Database Migrations & Backup Drill
```bash
# Start local Postgres container
docker compose up -d db

# Validate and apply migrations
npx prisma validate
npx prisma migrate deploy

# Automated daily logical backup & verified restore drill
pg_dump "$DATABASE_URL" -Fc -f hydraprep-backup-$(date +%F).dump
pg_restore --clean --if-exists --dbname="$STAGING_DATABASE_URL" hydraprep-backup-$(date +%F).dump
```

## 3. Native Mobile Release (EAS Build)
Inside `apps/mobile`:
```bash
npm install
npx expo-doctor
eas build --platform android --profile production
eas build --platform ios --profile production
```
Ensure Store disclosures specify:
- Camera / Microphone used **only** on user tap (`Snap to Log` / `Voice Log`)
- Nutrition & lab biomarker tools provide **educational wellness context only** (non-diagnostic, not a medical device)
- Account deletion (`DELETE /api/v1/account`) and full JSON export (`GET /api/v1/account/export`) available in Settings.

## 4. Telemetry, AI Unit-Cost & Alert Thresholds
- Poll `/api/v1/health` every 60s (`storageMode`, `postgresConfigured`, `aiConfigured`).
- Alert if 5xx rate `> 1%`, OTP rate limits spike, or `avgAiCostPerUserUsd` exceeds `$0.35/mo` on Free tier.
