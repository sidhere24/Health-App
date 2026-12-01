# HydraPrep 2.0 — Personal Nutrition, Hormonal Wellness & Health Intelligence

HydraPrep 2.0 is a commercial multi-platform wellness platform (**Web**, **Android**, and **iOS**) combining a deterministic 18-nutrient calculation engine with consent-gated Gemini AI workflows, regional grocery planning (India, US, UK), normalized biomarker tracking, and subscription monetization.

## Architecture Overview

- `packages/domain` — Zod schemas (`ProfileInputSchema`, `ConsentUpdateSchema`), `COUNTRY_MARKET_CONFIGS` (`IN`, `US`, `GB`), `ENTITLEMENT_MATRIX`, and SI/US biomarker normalization (`biomarkers.ts`).
- `packages/nutrition-engine` — Deterministic unit conversion (`g`, `kg`, `oz`, `lb`, `ml`, `l`, `cup`, `tbsp`, `tsp`, `piece`), country-specific RDIs (`ICMR_NIN`, `USDA_NIH`, `UK_SACN`), macro/micronutrient targets, recipe math, and safe whole-food substitutions.
- `packages/design-tokens` — Shared **Premium Organic Wellness** palette (`#174D3B`, `#A7BDA8`, `#F8F7F1`, `#D88B69`, `#252D29` + Dark Mode).
- `server/` — Express API (`/api/v1/*` + legacy `/api/*` compatibility): Email OTP & password auth, rotating refresh tokens, guest migration, DPDP/GDPR JSON export & hard deletion, `AiOrchestrator` with PII stripping/retries/quotas, and Stripe + RevenueCat billing webhooks.
- `src/` — React + Vite + Tailwind/daisyUI PWA with Light & Dark Organic Wellness themes and lazy route splitting.
- `apps/mobile/` — Expo (React Native + TypeScript) Android & iOS client with SQLite offline sync queue, `expo-secure-store`, `expo-image-picker`, and `expo-keep-awake` Cook Mode.

## Quick Start

```bash
npm install
npm run db:validate
npm run lint
npm test
npm run build
npm run dev
```

See [docs/OPERATIONS_RUNBOOK.md](./docs/OPERATIONS_RUNBOOK.md) for PostgreSQL migrations, automated backup drills, EAS mobile builds, and commercial launch checks.
