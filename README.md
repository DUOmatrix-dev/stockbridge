# StockBridge — Retail Inventory, POS & Customer Catalogue Platform

**Tagline:** *"Know Your Stock. Control Your Sales. Serve Your Customers."*

StockBridge is a full-stack retail inventory, point-of-sale (POS), financial reporting, and public customer catalogue platform tailored for provision stores, supermarkets, cosmetics shops, electronics dealers, and general retailers in **Bamenda, Cameroon** (`XAF / FCFA`, `Africa/Douala` timezone, English & French localization).

---

## 1. Architecture & Security Overview

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, Recharts, Progressive Web App (`vite-plugin-pwa`).
- **Database & Real-Time Persistence:** Provisioned Firebase Firestore (Enterprise Edition) + Firebase Authentication (Google Sign-In) with zero-trust Attribute-Based Access Control (`firestore.rules`) validated via `@firebase/eslint-plugin-security-rules`.
- **Portable SQL Schema:** Reference PostgreSQL migrations and constraints provided in `supabase/migrations/0001_stockbridge_schema.sql` and `supabase/seed.sql`.
- **Split Collection Cost Isolation:** Public product records (`/products/{productId}`) are strictly separated from private supplier costs and profit margins (`/product_private/{productId}`), ensuring public browsers can never read confidential merchant costs.
- **Transactional Inventory Invariants (`src/services/stockbridgeEngine.ts`):**
  - **Non-Negative Stock:** Default rules prohibit sales or adjustments that would reduce `stockOnHand` below `0`.
  - **Idempotency:** Every POS sale and offline sync checks `/idempotency_records/{key}` inside an atomic transaction to prevent duplicate charges or double deductions.
  - **Immutable Stock Ledger & Audit Trail:** `/stock_movements` and `/audit_logs` enforce `allow update, delete: if false`.
  - **Historical COGS Accounting:** Every sale snapshots historical unit cost (`cogsXaf`) at the time of sale so future price edits never distort historical gross profit.

---

## 2. Running Locally & Testing

### Install Dependencies & Start Dev Server
```bash
npm install
npm run dev
```

### Run Automated Unit, Business Invariant & Security Rule Tests
```bash
npx vitest run
```

### Validate Firestore Security Rules with ESLint
```bash
npx eslint firestore.rules
```

### Type Check & Build
```bash
npm run lint
npm run build
```
