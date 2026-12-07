# TripSplit

> **Every journey. Every rupee. Fairly split.**

![React 18](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript 5.6](https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white)
![Vite 5](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)
![Vitest 2](https://img.shields.io/badge/Vitest-2-6E9F18?logo=vitest&logoColor=white)

**Live deployment:** [https://tripsplit-pi-jet.vercel.app](https://tripsplit-pi-jet.vercel.app)

**GitHub repository:** [https://github.com/pandu73/Tripsplit](https://github.com/pandu73/Tripsplit)

Built for the **GDG IIT Patna × Hack2Skill** hackathon.

> Vercel deployment protection is currently enabled and may ask visitors to authenticate. Disable or adjust it in Vercel project settings before sharing the deployment with evaluators.

## Overview: What TripSplit Does

TripSplit is a collaborative group-travel planner that keeps the route, membership, expenses, balances, and settlement in one shared workspace. It supports multi-stop itineraries and real-time group updates, while calculating each person's share from the dates they actually participated. At the end of a trip, it turns the ledger into a verified, minimum-transfer settlement plan.

## Screenshots

| **Trip Overview & Live Balances** | **Route Map & Multi-Stop Planner** | **Minimized Settlement Plan** |
|---|---|---|
| ![Rajasthan demo overview showing trip totals, balances, and activity](./screenshots/rajasthan-overview.png) | ![Rajasthan demo route planner with numbered stops and map](./screenshots/route-map.png) | ![Rajasthan demo settlement plan in light mode](./screenshots/settlement-plan.png) |

Open the [live landing page](https://tripsplit-pi-jet.vercel.app/), [dashboard](https://tripsplit-pi-jet.vercel.app/dashboard), or [Rajasthan demo workspace](https://tripsplit-pi-jet.vercel.app/trips/demo-rajasthan-trip-2026).

## Complete Feature Walkthrough

### Discover, sign in, and start a trip

- **Landing page and instant demo:** The landing page introduces the planner and opens a pre-filled Rajasthan trip: Delhi → Jaipur → Ajmer → Pushkar → Udaipur. Evaluators can explore its members, route, sample expenses, analytics, and settlement without first creating a trip.
- **Authentication:** Supabase Auth supports email/password sign-up, sign-in, sign-out, and password reset. The Rajasthan demo also works in browser-stored Demo Mode.
- **Dashboard and trip creation:** The protected dashboard lists a user's trips. Creating a trip assigns its creator the Admin role, generates an invite code, geocodes the origin and destination, and creates the initial route stops.

### Plan routes and collaborate

- **Group management:** Admins and Members work in a shared trip workspace. Join codes and shareable links let people join; the app records join and departure timestamps for participation-aware expense calculations.
- **Multi-stop route planner:** Add intermediate cities, insert a stop between existing stops, drag to reorder, remove stops, and choose car, bus, train, flight, bike, or walking for each leg.
- **Automatic geocoding and map:** A built-in city table resolves popular destinations without a network request. Other names use OpenStreetMap Nominatim with a three-second timeout; successful lookups are cached in memory and browser storage. Leaflet plots resolved stops and connects them on an OpenStreetMap basemap. When coordinates cannot be resolved, the itinerary remains usable with a schematic preview; unavailable map tiles do not remove route data.
- **Live group sync:** With Supabase configured, Realtime subscriptions refresh trip changes across members' workspaces. Demo Mode stores its changes in the browser.

### Track expenses and settle fairly

- **Participation-aware expenses:** Record stay, food, transport, activities, shopping, or other expenses. Choose an equal split or enter exact member shares in integer paise.
- **Fixed advances and Admin overrides:** Mark pre-booked hotels, transport, or tickets as fixed advances and explicitly select participants. Admins may override normal date-based eligibility with a recorded audit note.
- **Balances and analytics:** Review paid, consumed, and net balances. Recharts visualizes category totals, day-wise spending, and paid versus consumed amounts by member.
- **Budget indicators:** Overall trip budgets show a warning from 80% and an exceeded state above 100%. Available category caps show spend progress and flag exceeded limits. The Rajasthan demo includes category caps; the current UI does not provide a category-cap editor, and the stored per-person budget value is not enforced.
- **Minimum-payment settlement:** Greedy debt simplification converts net balances into a compact payment plan. For INR trips with a recipient UPI ID, a transfer includes a `upi://pay?...` link; payment instructions can be copied, and members can confirm a payment with an optional reference note.
- **Activity and trip closure:** The activity timeline records trip, route, membership, expense, and settlement events. An Admin can close a trip after reviewing its settlement.
- **Light and dark theme:** The app follows the system preference initially and provides a toggle that remembers the selected theme in browser storage.

## Extra Features Built

- **Trip Budget Intelligence:** Overall spending has 80% warning and over-budget states; configured category limits are shown alongside category spend. The Rajasthan demo supplies example category caps.
- **Auto-geocoding and travel guides:** Geocoded coordinates drive map markers and Haversine distance estimates, with travel-time estimates based on the selected mode. The Rajasthan demo includes curated places to visit and local food at its stops; suggestions are not generated automatically for newly added cities.
- **UPI deep-link settlement:** INR settlement instructions can open a UPI payment app when the recipient has a UPI ID, and still support copyable instructions and payment confirmation.
- **Dual theme and live collaboration:** Light/dark preference persists in browser storage. Supabase Realtime synchronizes subscribed trip changes; the demo remains self-contained in browser storage.

## How the Math & Logic Work

- **Integer paise:** Money is calculated as integer paise (`₹1 = 100 paise`), avoiding floating-point rounding in splits and balances.
- **Participation eligibility:** A member is eligible for an expense when:

  ```text
  joined_at <= expense_date
  AND (left_at IS NULL OR expense_date <= left_at)
  ```

  Both time boundaries are inclusive. Fixed advances can use an explicitly selected participant set.
- **Persisted historical shares:** Each expense's shares are stored with that expense. Joining or leaving later does not silently recalculate historical shares. An Admin can explicitly override participation; the override is flagged and recorded.
- **Deterministic equal splits:** Sort participant IDs, calculate `base = floor(totalPaise / memberCount)`, then distribute the remaining paise one at a time. For example, ₹100 split three ways is ₹33.34, ₹33.33, and ₹33.33; the shares always sum to the original amount.
- **Minimum-payment settlement:** The engine matches the largest remaining debtor with the largest creditor and transfers the smaller outstanding balance until all net balances are zero. This consolidates circular debts such as `A → B → C → A` into the net transfers required.

## Architecture, Database & Security

### Technology stack

The exact direct runtime dependencies declared in [`package.json`](./package.json) are:

- **Frontend:** `react`, `react-dom`, `react-router-dom`
- **Backend client:** `@supabase/supabase-js`
- **Maps:** `leaflet` (map tiles and geocoding use OpenStreetMap services)
- **Charts:** `recharts`
- **Drag and drop:** `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`
- **Forms and validation:** `react-hook-form`, `@hookform/resolvers`, `zod`
- **UI and utilities:** `lucide-react`, `framer-motion`, `date-fns`, `clsx`, `tailwind-merge`

The development and test toolchain includes `vite`, `typescript`, `vitest`, `@vitejs/plugin-react`, `tailwindcss`, `postcss`, `autoprefixer`, `@types/leaflet`, `@types/node`, `@types/react`, and `@types/react-dom`. Tests use Vitest and Node's `node:assert/strict`.

### Application routes

- `/` — landing page and Rajasthan Demo entry point
- `/auth` — email/password sign-in, sign-up, and password reset
- `/dashboard` — signed-in user's trip dashboard
- `/trips/new` — trip creation
- `/trips/:tripId` — trip workspace
- `/join/:code` — invitation-code join flow

### Database and access control

The migrations define ten PostgreSQL tables: `profiles`, `trips`, `trip_members`, `trip_invitations`, `trip_stops`, `expenses`, `expense_shares`, `settlements`, `trip_budgets`, and `activity_logs`.

- [`0001_initial_schema.sql`](./supabase/migrations/0001_initial_schema.sql) creates the tables, constraints, indexes, and timestamp triggers.
- [`0002_rls_and_rpcs.sql`](./supabase/migrations/0002_rls_and_rpcs.sql) enables Row Level Security and adds membership/admin policies. Its `SECURITY DEFINER` RPCs create trips with their initial records, join trips by invitation code, and create expenses with validated persisted shares. It also adds trips, members, stops, expenses, shares, settlements, budgets, and activity logs to the `supabase_realtime` publication.
- [`0003_authenticated_grants.sql`](./supabase/migrations/0003_authenticated_grants.sql) grants the authenticated role the SQL privileges required by PostgREST; RLS remains responsible for row-level access.

The browser uses only the Supabase project URL and public anon key. RLS policies enforce membership and Admin permissions; **never use or commit a Supabase `service_role` key in this frontend**.

## Setup & Deployment

### Install and configure

Use Node.js and npm:

```bash
git clone https://github.com/pandu73/Tripsplit.git
cd Tripsplit
npm install
cp .env.example .env
```

On PowerShell, copy the example with `Copy-Item .env.example .env`.

Set the client-side Supabase values in `.env`:

- `VITE_SUPABASE_URL` — the project URL shown in Supabase **Project Settings → API**.
- `VITE_SUPABASE_ANON_KEY` — the public anon key from the same page.

`VITE_APP_URL` is optional in the example configuration; invite links currently use the browser's current origin. `.env` is ignored by Git. Never commit credentials or put a Supabase `service_role` key in frontend or Vercel client variables.

### Configure Supabase

1. Create a Supabase project and set the Email provider's Site URL and redirect allow-list for the local app (`http://localhost:5173`) and the deployed app (`https://tripsplit-pi-jet.vercel.app`).
2. Run `supabase/migrations/0001_initial_schema.sql`, `0002_rls_and_rpcs.sql`, and `0003_authenticated_grants.sql`, in that order, in the Supabase SQL Editor.
3. Configure the two Supabase values in `.env`. Supabase is required for authenticated multi-user persistence and Realtime; the Rajasthan demo can run in browser-stored Demo Mode.

### Run checks and start locally

```bash
npm test
npm run build
npm run dev
```

### Deploy to Vercel

Import the GitHub repository into Vercel or use the Vercel CLI (`vercel login`, `vercel link`, then `vercel --prod`). Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as Vercel environment variables. [`vercel.json`](./vercel.json) rewrites application routes to the Vite SPA entry point.

## Automated Tests

Run the full suite with:

```bash
npm test
```

The first 16 verified scenarios comprise the 15 required edge cases and the Rajasthan Demo end-to-end calculation:

1. Late joiner exclusion and Admin override
2. Early departure exclusion after `left_at`
3. Partial-participation expense
4. Payer included in a split without self-debt
5. Uneven split conserves all paise
6. Exact-share sum validation
7. Fixed advance participation
8. Circular-debt simplification
9. Zero-balance settlement
10. Historical shares remain unchanged when members join
11. Intermediate stop insertion and route ordering
12. Travel-mode changes and final-destination guard
13. Concurrent route-edit detection
14. Membership and Admin authorization rules
15. Invitation status, expiry, and use-limit checks
16. Rajasthan Demo expense, analytics, settlement, and UPI calculation

Four additional regression checks bring the suite to **20 tests**: three geocoding cases (offline city lookup, Nominatim success and cache, network failure) and a Supabase stop-save test confirming PostgreSQL generates IDs for newly added stops.

## Built With / Tool Declaration

TripSplit is built with the open-source libraries listed above, Supabase, Leaflet, Recharts, and OpenStreetMap map and geocoding services. The project was built during the hackathon with **Gemini (Neon)** and **Antigravity (Hydrogen)**.
