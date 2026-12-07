# TripSplit

> **Every journey. Every rupee. Fairly split.**

TripSplit is a collaborative multi-stop group trip planner and participation-aware expense settlement platform built for the **GDG IIT Patna × Hack2Skill** hackathon.

---

## Problem Solved

Group trips break down when itineraries live in chat threads, costs live in personal notes, and friends join late, leave early, or skip specific activities. TripSplit combines:

1. **Multi-stop route planning** with mixed travel modes (`car`, `bus`, `train`, `flight`, `bike`, `walking`) and interactive OpenStreetMap visualization.
2. **Real-time group collaboration** with shareable invite links/join codes and Trip Admin vs. Member roles.
3. **Participation-aware expense splitting** using exact integer paise (zero floating-point drift).
4. **Automated minimum-payment settlement** that eliminates circular debts (`A → B → C → A`) into the smallest set of UPI-ready transfers.

---

## Implemented Features

### Core Requirements (Complete)
- **Trip & Group Management**: Create trips (name, origin, destination, dates, currency, optional budget), shareable invite links (`/join/:code`) and join codes, mid-trip joining with exact `joined_at` timestamps, early departure marking (`left_at`), and server-enforced `admin` / `member` roles.
- **Multi-Stop Route Planner**: Unlimited intermediate stops, drag-and-drop reordering (`@dnd-kit`), insert stop between existing stops, travel mode selector per consecutive leg (all 6 required modes), planned duration/notes, interactive Leaflet/OpenStreetMap map with graceful offline fallback, and optimistic concurrency protection.
- **Expense Tracking & Fairness Engine**: All 6 categories (`stay`, `food`, `transport`, `activities`, `shopping`, `other`), Equal Split (deterministic paise remainder distribution) and Exact Amount Split (strict sum validation), Fixed/Advance expenses, late-joiner & early-departure eligibility filtering, persisted historical shares, and audited Admin participation overrides.
- **Live Balances & End-of-Trip Analytics**: Running paid, consumed, and net balance ledger; Recharts category breakdown, day-wise spending trend, and paid vs. consumed grouped bar chart; trip closure workflow.
- **Minimized Debt Simplification**: Deterministic greedy settlement algorithm with zero-balance post-settlement verification and settlement history.
- **Pre-Filled Rajasthan Trip Demo**: Evaluators can explore the exact PDF scenario (`Delhi → Jaipur → Ajmer → Pushkar → Udaipur`, Aman/Riya/Karan + late joiner Neha on Day 4, Hotel ₹9,000, Dinner ₹2,400, Scooter ₹1,200) immediately via **Explore Rajasthan Demo** with one-click reset.

### Extra Differentiating Features (Implemented)
- **Trip Budget Intelligence**: Overall trip budget, per-person budget, and category-level caps with progress bars and `warning` (≥80%) / `exceeded` (>100%) alerts.
- **Stop Travel Guides & Leg Estimates**: Haversine distance and travel-time estimates per leg plus curated places to visit and local food suggestions per stop.
- **UPI Deep-Link Settlement & One-Tap Copy**: NPCI-compliant `upi://pay?...` deep links for INR settlements alongside copyable payment instructions and reference-tracked payment confirmation.
- **Dark & Light Theme**: Deep navy/charcoal default SaaS aesthetic with crisp light-mode toggle.

---

## Technology Stack

- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS, React Router, Lucide Icons, Framer Motion
- **Interactive Modules**: Leaflet + OpenStreetMap (maps), Recharts (analytics), `@dnd-kit` (drag-and-drop route reordering), Zod + React Hook Form (validation)
- **Backend & Persistence**: Supabase (PostgreSQL, Supabase Auth, Supabase Realtime, Row Level Security)
- **Testing**: Vitest / Node `node:test` (deterministic financial, route, concurrency, RBAC, and invitation tests)
- **Deployment Target**: Vercel (`vercel.json` included)

---

## Architecture & Database Design

Version-controlled SQL migrations live in `supabase/migrations/`:

1. `0001_initial_schema.sql`: Normalized schema with UUID PKs, foreign keys, indexes, `updated_at` triggers, and `CHECK` constraints across 10 tables:
   - `profiles`, `trips`, `trip_members`, `trip_invitations`, `trip_stops`, `expenses`, `expense_shares`, `settlements`, `trip_budgets`, `activity_logs`
2. `0002_rls_and_rpcs.sql`:
   - Strict **Row Level Security** on all 10 tables (`is_trip_member`, `is_trip_admin`).
   - Atomic `SECURITY DEFINER` RPCs: `create_trip_with_admin`, `join_trip_via_code`, `create_expense_with_shares`.
   - `ALTER PUBLICATION supabase_realtime` for live sync across expenses, stops, members, settlements, budgets, and activity logs.
3. `0003_authenticated_grants.sql`: Grants authenticated clients the table and RPC privileges required by PostgREST; RLS policies continue to restrict row access.

---

## Financial Fairness Engine (`src/lib/finance/`)

All financial logic is isolated from the UI in pure, deterministic TypeScript (`src/lib/finance/`) using **integer paise** (`1 INR = 100 paise`). No LLM or floating-point arithmetic is ever used to compute money.

### 1. Late-Joiner & Early-Departure Policy
A member is eligible by default for an expense at `expense_date` iff:
```
joined_at <= expense_date  AND  (left_at IS NULL OR expense_date <= left_at)
```
- Comparisons use inclusive UTC epoch milliseconds.
- **Historical Data Rule**: Once saved, `expense_shares` are persisted immutably. When a member joins later or leaves early, historical expenses are never silently recalculated.
- **Admin Override**: Only a `Trip Admin` (enforced both in `eligibility.ts` and server-side RLS/RPC) can explicitly override eligibility on an expense, with an audit flag and note.

### 2. Deterministic Splitting & Rounding
- **Equal Split (`splitEqualPaise`)**: Sorts participant IDs lexicographically, computes `base = Math.floor(amountPaise / n)` and `remainder = amountPaise % n`, and assigns `+1` paise to the first `remainder` participants. `SUM(shares) === amountPaise` is asserted on every split.
- **Exact Split (`splitExactPaise`)**: Validates non-negative integer paise per participant and rejects any mismatch against `amountPaise`.

### 3. Minimum-Payment Settlement (`computeMinimumSettlements`)
1. Computes `netBalancePaise = (paidPaise + settledOutPaise) - (consumedPaise + settledInPaise)`. A payer's own share cancels out cleanly.
2. Separates creditors (`> 0`) and debtors (`< 0`) and verifies `totalCredits === totalDebts`.
3. Repeatedly matches the largest debtor with the largest creditor, transferring `min(debt, credit)` until all balances reach `0`.
4. Eliminates circular debts (`A → B → C → A` reduces to 0 transfers when equal) and verifies post-settlement balances are strictly `0`.

---

## Automated Testing

Run the 16-case automated test suite (`tests/tripsplit.test.ts`), covering all 15 mandatory scenarios plus the full Rajasthan Trip demo:

```bash
npm test
```

Covered scenarios:
1. Late joiner exclusion + audited Admin override
2. Early departure exclusion after `left_at`
3. Partial participation subset
4. Payer included in split (no self-debt)
5. Uneven division paise remainder conservation (`₹100 / 3 -> ₹33.34, ₹33.33, ₹33.33`)
6. Exact amount split validation & mismatch rejection
7. Fixed advance expenses excluding future joiners
8. Circular debt simplification (`A → B → C → A`)
9. Zero balance produces zero transactions
10. Historical share immutability when new members join
11. Mid-route stop insertion (`Ajmer` between `Jaipur` and `Pushkar`)
12. Travel mode modification & destination guard
13. Simultaneous route edit optimistic concurrency detection
14. Unauthorized access & RBAC enforcement
15. Invitation validation (active, expiry, max uses)
16. End-to-End Rajasthan Trip Demo verification (`₹12,600` total → 3 exact transfers totaling `₹4,900` to Aman)

---

## Local Setup & Deployment (Supabase + Vercel)

### 1. Local Development
```bash
npm install
cp .env.example .env
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (optional: leave blank for Demo Mode)
npm run dev
```

### 2. Supabase Database Setup
1. Create a free Supabase project at [supabase.com](https://supabase.com).
2. In the Supabase SQL Editor, run:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_and_rpcs.sql`
   - `supabase/migrations/0003_authenticated_grants.sql`
3. Copy your **Project URL** and **Anon Public Key** into `.env` (never expose the `service_role` key in the browser).

### 3. Deploy to Vercel
1. Push this repository to GitHub.
2. Import the repository in [vercel.com](https://vercel.com) (Framework preset: **Vite**).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Environment Variables.
4. Click **Deploy** — `vercel.json` handles React Router SPA rewrites automatically.

---

## Implementation vs. Deployment Status
- **Implemented & Verified**: Full React + TypeScript + Tailwind frontend, complete deterministic financial & route engine, all 16 automated tests passing, normalized PostgreSQL schema + RLS + atomic RPC migrations, Supabase Realtime hooks, and interactive Rajasthan Trip Demo Mode.
- **Requires Your Credentials**: Creating your live Supabase project, pushing to your GitHub repository, and deploying to your Vercel account to generate the final public URL and screenshots.
