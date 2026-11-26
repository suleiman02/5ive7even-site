# 5ive7even — Project Memory & Architecture Specification

This document preserves the complete product decisions, business rules, design behaviors, and operational workflows built into the **5ive7even** storefront so work can continue seamlessly from GitHub or any deployment environment.

---

## 1. Brand Identity & Copy

- **Brand Name:** `5ive7even`
- **Tagline:** `Crunch loud. Dip bold. Repeat.`
- **Service Areas:** `Kubwa, Gwarinpa, Dakwa and nearby` (Abuja, FCT)
- **Contact:** WhatsApp `+2347063251099` · Email `5ive7even0@gmail.com` · Instagram `@5ive7even0`
- **Opening Hours:** `Mon – Sun · 8:00 AM – 8:00 PM`
- **Theme Support:** Full Dark Mode & Light Mode with adaptive brand logo styling (`src/components/BrandLogo.tsx`)
- **Haptics:** Tactile `navigator.vibrate()` feedback (`src/utils/haptics.ts`) wired to Add to Bag, quantity/option selections, checkout warnings, and order placement on supported mobile devices.

---

## 2. Menu, Options & Drink Pairing Rules

- **Combos (`Combos` category):**
  - **Small Combo** (`₦3,500`, ~250 g): Pick `Fries` or `Yam` + 1 Dip.
  - **Medium Combo** (`₦5,000`, ~400 g): Pick `Fries`, `Yam`, or `Fries & Yam Mix` + 1 Dip.
  - **Large Combo** (`₦7,000`, ~650 g): Pick `Fries`, `Yam`, or `Fries & Yam Mix` + 1 Dip.
  - Note: `Fries & Yam Mix` is strictly restricted to Medium and Large combos (`ComboCustomizerSheet.tsx`).
- **Signature Dips:**
  - `7even Cream`, `7even Red`, `7even Fire` — intentionally simple customer-facing descriptions that do not expose proprietary ingredient formulas.
- **Drinks (`Drinks` category) & Unified Bag Order Rule:**
  - Seeded drinks: `Small Fanta` (`₦500`), `Small Coke` (`₦500`), `Small Sprite` (`₦500`), `Bottled Water` (`₦300`) with studio-cropped 4:3 product cards in `public/assets/images/drink_*.jpg`.
  - **1 Drink Required Per Order:** Customers must have at least 1 drink to check out. A recommended drink is automatically pre-selected in the customizer (if no drink is in the bag yet) and paired directly onto the food cart item so food + drink appear as **one unified order** rather than two separate bag entries.
- **Menu Image Uploads:**
  - Store managers can upload custom JPG/PNG/WebP/GIF images directly when creating or editing menu items (`src/utils/imageUpload.ts` crops & optimizes to 800×600 JPEG data URLs).

---

## 3. Health & Allergy Safeguards

- Inside `ComboCustomizerSheet.tsx`, customers can select dietary/allergy presets (`Nut-free prep`, `Egg-free prep`, `Dairy-free prep`, `No added spice`, `Light salt`) or enter custom allergy notes, and must confirm the health/allergy check before adding items.
- Inside `CartDrawer.tsx`, customized item confirmations carry forward automatically into checkout while still allowing order-wide dietary notes and manual confirmation.

---

## 4. Fast Sub-2-Minute Checkout, Paystack & WhatsApp Flow

1. **1-2-3 Menu Guidance:** Simple step strip above the menu grid, quick reorder banner for returning customers, and smart order suggestions (`src/utils/smartSuggestions.ts`).
2. **Bag & Quick Area Picker:** 3-step progress strip (`1. Bag & Drink -> 2. Address & Confirm -> 3. Pay & WhatsApp`), email discount code bar, 7-stamp loyalty redemption toggle, and **1-tap Kubwa / Gwarinpa / Dakwa** area buttons right inside Checkout.
3. **Paystack Redirect & Confirmation (`WhatsAppOrderModal.tsx` & `src/utils/payment.ts`):**
   - Submitting checkout creates Order `#57-XXXX`.
   - If `settings.paystack_link` is configured in Settings, the customer is redirected to Paystack with `reference` and `amount` parameters and presented with the payment confirmation screen.
   - If `settings.paystack_link` is blank, the checkout payment modal guides Card / Transfer / USSD reference confirmation.
4. **WhatsApp Receipt Dispatch (`src/utils/whatsapp.ts`):**
   - After payment confirmation, a pre-filled WhatsApp message sends the Order Number (`#57-XXXX`), itemized list, payment status, transaction reference, total, and Google Maps drop-off pin directly to WhatsApp.
   - Persistent floating `"WhatsApp Order"` button (bottom-left) collapses into a compact icon bubble upon scrolling down.

---

## 5. Delivery Map, Tracking, Kitchen Queue & Loyalty

- **Interactive Delivery Map (`DeliveryMapExplorer.tsx`):** Single map centered on the kitchen (`9.15, 7.33`) supporting address search, browser geolocation, draggable pin, and zone pricing (`Zone 1`: 0–3 km `₦1,000`, `Zone 2`: 3–6 km `₦1,500`, `Zone 3`: 6–9 km `₦2,000`, `Zone 4`: 9–12 km `₦2,500`). Maximum radius: `12 km`.
- **Live Kitchen Queue (`OrderTrackerSection.tsx`):** Displays real-time adjustable kitchen load status, estimated prep minutes, and live kitchen notice controllable from the management dashboard.
- **7-Order Loyalty System (`StoreContext.tsx`):**
  - Points and stamps credit **only when an order status reaches `Delivered`**.
  - Goal: **7 delivered stamps** (or 500 pts) = **₦1,000 reward** redeemable in the bag.
- **Announcements:** Floaty top notification bar (`Header.tsx`) that displays for 6 seconds with a progress bar and dismiss button.

---

## 6. Help & Guide Concierge + 5-Step Site Tutorial

- **Floating Widget (`SiteAssistantWidget.tsx`):** Anchored bottom-right (`Help & Guide`), collapsing cleanly into an icon bubble when scrolling.
- **Ask Assistant Tab:** Powered server-side via `POST /api/chat` (`server.ts`) using `@google/genai` (`gemini-4-hydrogen` with fallback to `gemini-3.1-flash-lite` on transient 503s). Answers FAQs using live store menu/zone context, troubleshoots checkout/map errors, and returns clickable navigation action buttons.
- **Site Tutorial Tab:** Interactive 5-step walkthrough with direct jump buttons (`Browse Menu Combos`, `Open Your Bag`, `Check Delivery Map`, `Review Bag & Checkout`, `Go to Order Tracker`).

---

## 7. Management Hub & Data Portability

- Protected behind server-side authentication endpoints (`/api/admin/status`, `/api/admin/claim`, `/api/admin/login`, `/api/admin/verify`, `/api/admin/logout`) with salted `scrypt` password hashing, rate limiting, and in-memory Bearer session tokens.
- Supports live order/payment/rider management, menu & photo management, discount/promo toggles, loyalty settings, live kitchen queue overrides, expense tracking, Google Apps Script two-way sync, and full JSON store backup export/import (`exportStoreBackup` / `importStoreBackup`).
