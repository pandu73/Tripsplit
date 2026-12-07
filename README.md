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

## Overview

Group trips spread plans and expenses across chats, spreadsheets, and individual notes. TripSplit brings the itinerary, group membership, expense ledger, and settlement plan together. It handles multiple route stops, records when people join or leave, and calculates each member's share from persisted expense participation rather than retroactively changing old expenses.

## Core Implemented Features

- **Trip and group management:** Create trips, assign Admin and Member roles, invite people with a join code or shareable link, and record member join and departure timestamps.
- **Multi-stop route planner:** Insert intermediate stops, drag and drop to reorder them, and choose among car, bus, train, flight, bike, and walking for each leg.
- **Interactive map and geocoding:** Leaflet maps use OpenStreetMap tiles. A built-in city-coordinate table resolves common destinations offline; other city names use OpenStreetMap Nominatim with a three-second timeout. Successful lookups are cached. Unresolved cities do not prevent trip or stop creation.
- **Expense tracking:** Record expenses in stay, food, transport, activities, shopping, or other. Split equally or enter exact shares, record fixed advances, and allow explicit Admin participation overrides with an audit note.
- **Balances and analytics:** Review paid, consumed, and net balances; Recharts visualizations show category totals, day-wise spending, and paid versus consumed amounts per member.
- **Settlement and activity history:** Generate a minimum-transfer settlement plan, record confirmed payments and reference notes, and review the trip activity timeline. Admins can close a trip to finalize its settlement view.
- **Rajasthan Trip Demo:** Use **Explore Rajasthan Demo** on the landing page to open the pre-filled Delhi–Jaipur–Ajmer–Pushkar–Udaipur trip, including its sample members, expenses, route suggestions, and settlement scenario.

## Extra Features and Current Scope

- **Budget indicators:** A trip can have an overall budget; analytics marks it as a warning at 80% and exceeded above 100%. The Rajasthan demo also contains pre-seeded category budgets, which are reflected in analytics. There is no UI for setting category budgets, and the per-person budget field in the schema/demo data is not currently enforced by the app.
- **Geographic route estimates:** City geocoding supplies coordinates for map pins. Haversine distance and mode-based average speeds provide approximate distance and travel-time estimates between stops; these are estimates, not live routing directions.
- **Stop suggestions:** The Rajasthan demo includes curated places to visit and local food suggestions on its route stops. Newly added stops are not automatically populated with guide suggestions.
- **UPI settlement links:** For INR settlements with a recipient UPI ID, TripSplit creates a `upi://pay?...` link. Members can also copy payment instructions and record a payment reference when confirming settlement.
- **Light and dark themes:** The app follows the system theme initially and provides a manual toggle whose preference is saved in browser storage.
- **Supabase Realtime:** When connected to Supabase, subscribed trip changes refresh the workspace for collaborating members. Demo Mode instead stores data in the browser.

## Fairness and Settlement Engine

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

## Tech Stack, Architecture, and Security

### Packages

Direct runtime dependencies declared in [`package.json`](./package.json):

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

### Supabase schema and access control

The SQL migrations in [`supabase/migrations/`](./supabase/migrations/) define ten PostgreSQL tables: `profiles`, `trips`, `trip_members`, `trip_invitations`, `trip_stops`, `expenses`, `expense_shares`, `settlements`, `trip_budgets`, and `activity_logs`.

- [`0001_initial_schema.sql`](./supabase/migrations/0001_initial_schema.sql) creates the tables, constraints, indexes, and timestamp triggers.
- [`0002_rls_and_rpcs.sql`](./supabase/migrations/0002_rls_and_rpcs.sql) enables Row Level Security and adds membership/admin policies. Its `SECURITY DEFINER` RPCs create trips with their initial records, join trips by invitation code, and create expenses with validated persisted shares. It also adds trips, members, stops, expenses, shares, settlements, budgets, and activity logs to the `supabase_realtime` publication.
- [`0003_authenticated_grants.sql`](./supabase/migrations/0003_authenticated_grants.sql) grants the authenticated role the SQL privileges required by PostgREST; RLS remains responsible for row-level access.

The browser uses only the Supabase project URL and public anon key. RLS policies enforce membership and Admin permissions; **never use or commit a Supabase `service_role` key in this frontend**.

## Local Setup and Deployment

### 1. Install and configure

Use Node.js and npm, then:

```bash
git clone https://github.com/pandu73/Tripsplit.git
cd Tripsplit
npm install
cp .env.example .env
```

On PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

Set these client-side variables in `.env`:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
VITE_APP_URL=https://YOUR_APP_HOST
```

`VITE_APP_URL` is optional and appears in the example file; invite links currently use the browser's current origin. `.env` and other `.env.*` files are ignored by Git, while `.env.example` contains placeholders only. Do not commit real keys or put a `service_role` key in Vite/Vercel client variables.

### 2. Configure Supabase

1. Create a Supabase project and copy its Project URL and anon/public key from **Project Settings → API**.
2. In the Supabase SQL Editor, run these files in order: `0001_initial_schema.sql`, `0002_rls_and_rpcs.sql`, and `0003_authenticated_grants.sql`.
3. Enable the Email provider in Supabase Auth. Set the Site URL and redirect allow-list to include your local app origin (`http://localhost:5173`) and deployed app origin (`https://tripsplit-pi-jet.vercel.app`); password reset returns to `/auth`.
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env`. Supabase is optional for the browser-stored demo, but required for authenticated multi-user persistence and Realtime.

### 3. Run checks and start locally

```bash
npm test
npm run build
npm run dev
```

### 4. Deploy to Vercel

Import the GitHub repository into Vercel or use the Vercel CLI (`vercel login`, `vercel link`, then `vercel --prod`). Add the Supabase URL and anon key as Vercel environment variables. [`vercel.json`](./vercel.json) rewrites application routes to the Vite SPA entry point.

## Automated Tests

Run the suite with:

```bash
npm test
```

`tests/tripsplit.test.ts` contains 19 scenarios: the 15 fairness, settlement, route, concurrency, access-control, and invitation cases below; one Rajasthan Demo end-to-end calculation; and three geocoding cases (offline city lookup, Nominatim success/cache, and network failure). `tests/tripService.test.ts` adds a regression test confirming new stop IDs are generated by PostgreSQL during bulk saves. **Total: 20 tests.**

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

The Rajasthan Demo scenario verifies ₹12,600 in expenses and three settlement transfers totaling ₹4,900 owed to Aman.

## Screenshots

| Screen | Screenshot |
|---|---|
| Landing / Dashboard | Screenshot not supplied yet. [Open landing page](https://tripsplit-pi-jet.vercel.app/) · [Open dashboard](https://tripsplit-pi-jet.vercel.app/dashboard) |
| Rajasthan Trip Overview / Balances | ![Rajasthan demo overview showing trip totals, balances, and activity](./screenshots/rajasthan-overview.png) |
| Interactive Route Map | ![Rajasthan demo multi-stop route planner and Leaflet map](./screenshots/route-map.png) |
| Participation-Aware Expense Entry | Screenshot not supplied yet. [Open the Rajasthan demo workspace](https://tripsplit-pi-jet.vercel.app/trips/demo-rajasthan-trip-2026) |
| Analytics & Budgets | Screenshot not supplied yet. [Open the Rajasthan demo workspace](https://tripsplit-pi-jet.vercel.app/trips/demo-rajasthan-trip-2026) |
| Minimized Settlement Plan — Light | ![Rajasthan demo minimized settlement plan in light mode](./screenshots/settlement-plan.png) |
| Minimized Settlement Plan — Dark | Screenshot not supplied yet. [Open the Rajasthan demo workspace](https://tripsplit-pi-jet.vercel.app/trips/demo-rajasthan-trip-2026) |

## Built With / Tool Declaration

TripSplit uses the open-source packages listed above and OpenStreetMap services for map tiles and Nominatim geocoding. During the hackathon window, the project was built with **Gemini (Neon)** and **Antigravity (Hydrogen)**.
