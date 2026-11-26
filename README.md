# 5ive7even — Abuja Food Ordering & Storefront Platform

Full-stack web storefront and kitchen control platform for **5ive7even** serving **Kubwa, Gwarinpa, Dakwa, and nearby Abuja neighborhoods**.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion (`motion/react`), Lucide Icons
- **Maps:** `@vis.gl/react-google-maps` (Google Maps Platform interactive pin drop, distance calculation, and zone pricing)
- **Backend:** Express + TypeScript (`server.ts`)
- **AI Support Concierge:** `@google/genai` (server-side `/api/chat` route with structured navigation & FAQ support)

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and populate your keys:
   - `GEMINI_API_KEY` — Required for the live AI Concierge (`/api/chat`)
   - `VITE_GOOGLE_MAPS_API_KEY` — Required for interactive Google Maps & address lookup
   - `ADMIN_USERNAME` / `ADMIN_PASSWORD` — Optional server-side admin credentials (if left empty, first-run setup is available via the admin portal)

3. **Run in development**
   ```bash
   npm run dev
   ```

4. **Build and run for production**
   ```bash
   npm run build
   npm start
   ```

## Key Project Files

- `server.ts` — Express server, admin session authentication endpoints (`/api/admin/*`), and Gemini concierge route (`/api/chat`)
- `src/context/StoreContext.tsx` — Persistent storefront state, cart unification, 7-order loyalty math, promotions, live kitchen queue, and JSON backup import/export
- `src/data/seedControlSheet.ts` — Seed menu, base/dip options, drinks, Abuja delivery zones, reviews, and Apps Script sync template
- `src/components/` — Storefront sections, customizer sheet, checkout drawer, Paystack & WhatsApp confirmation modal, interactive tutorial/assistant widget, and management Control Hub
- `PROJECT_MEMORY.md` — Full record of business rules, features, and design decisions
