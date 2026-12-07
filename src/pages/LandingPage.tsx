import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Compass,
  GitBranch,
  MapPin,
  PieChart,
  Scale,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { DEMO_TRIP_ID } from '@/data/demoRajasthanTrip';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Button, Card } from '@/components/ui/primitives';

export function LandingPage() {
  const { enterDemoMode } = useAuth();
  const navigate = useNavigate();

  const openDemo = () => {
    enterDemoMode();
    navigate(`/trips/${DEMO_TRIP_ID}`);
  };

  return (
    <AppShell>
      {/* Hero Section */}
      <section className="py-10 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-7 space-y-6"
          >
            <Badge variant="indigo">
              Multi-Stop Group Travel + Participation-Aware Settlement
            </Badge>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.1]">
              Every journey. Every rupee.{' '}
              <span className="bg-gradient-to-r from-indigo-500 via-blue-500 to-orange-400 bg-clip-text text-transparent">
                Fairly split.
              </span>
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
              Plan multi-city routes with mixed travel modes, collaborate live with friends who join late or leave early, and settle the entire trip in the fewest possible transfers.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button size="lg" onClick={openDemo}>
                Explore Rajasthan Demo <ArrowRight className="h-4 w-4" />
              </Button>
              <Link to="/auth">
                <Button size="lg" variant="secondary">
                  Get Started / Sign In
                </Button>
              </Link>
            </div>
          </motion.div>

          {/* Live Product Preview Card */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="lg:col-span-5"
          >
            <Card className="p-5 border-indigo-500/30 bg-gradient-to-b from-slate-900 to-[#0B1120] text-white">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-xs font-medium text-indigo-400">SAMPLE SCENARIO</p>
                  <h3 className="text-base font-bold">Rajasthan Trip · 6 Days</h3>
                </div>
                <Badge variant="emerald">₹12,600 Total</Badge>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300 mb-4">
                {['Delhi', 'Jaipur', 'Ajmer', 'Pushkar', 'Udaipur'].map((city, i) => (
                  <React.Fragment key={city}>
                    <span className="rounded-lg bg-slate-800 px-2 py-1 font-medium">{city}</span>
                    {i < 4 && <span className="text-indigo-400">→</span>}
                  </React.Fragment>
                ))}
              </div>

              <div className="space-y-2 rounded-xl bg-slate-950/70 p-3.5 border border-slate-800 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Jaipur Hotel (Fixed, Day 1)</span>
                  <span className="font-mono font-semibold">₹9,000 · 3 members</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Jaipur Dinner (Day 2 · Riya)</span>
                  <span className="font-mono font-semibold">₹2,400 · 3 members</span>
                </div>
                <div className="flex justify-between text-orange-300">
                  <span>Neha joins on Day 4</span>
                  <span>Excluded from Day 1–3</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Scooter Rental (Day 4 · Karan)</span>
                  <span className="font-mono font-semibold">₹1,200 · 4 members</span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-400">Auto-Simplified Settlement</span>
                <span className="font-semibold text-emerald-400">3 exact transfers → ₹0</span>
              </div>
            </Card>
          </motion.div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              icon: <MapPin className="h-5 w-5 text-indigo-400" />,
              title: 'Multi-Stop Route Planner',
              desc: 'Build unlimited intermediate stops, drag-and-drop to reorder, insert cities mid-trip, and pick travel modes per leg on an interactive map.',
            },
            {
              icon: <Users className="h-5 w-5 text-emerald-400" />,
              title: 'Late-Joiner & Early-Exit Fairness',
              desc: 'Membership intervals automatically filter expense eligibility. Historical persisted shares never silently mutate when new friends join.',
            },
            {
              icon: <Scale className="h-5 w-5 text-orange-400" />,
              title: 'Integer Paise Precision',
              desc: 'Zero floating-point drift. Deterministic paise remainder distribution ensures every equal or exact split sums to the exact rupee.',
            },
            {
              icon: <GitBranch className="h-5 w-5 text-blue-400" />,
              title: 'Minimum-Payment Settlement',
              desc: 'Greedy debt simplification eliminates circular debts (A→B→C→A) into the smallest set of UPI-ready payment instructions.',
            },
            {
              icon: <PieChart className="h-5 w-5 text-purple-400" />,
              title: 'Live Analytics & Budget Guard',
              desc: 'Real-time category breakdowns, day-wise spending trends, paid vs. consumed charts, and overall/category budget warnings.',
            },
            {
              icon: <ShieldCheck className="h-5 w-5 text-cyan-400" />,
              title: 'Supabase Realtime & RLS',
              desc: 'PostgreSQL Row Level Security enforces Trip Admin vs. Member permissions server-side while syncing edits live across devices.',
            },
          ].map((f) => (
            <Card key={f.title} className="p-5">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800/90">
                {f.icon}
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{f.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {f.desc}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section className="py-8">
        <Card className="p-6 sm:p-8">
          <div className="flex items-center gap-2 mb-6">
            <Compass className="h-5 w-5 text-indigo-500" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">How TripSplit Works</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-6">
            {[
              { step: '01', title: 'Plan Route', text: 'Create a trip, add stops & travel modes, and share the join link.' },
              { step: '02', title: 'Collaborate', text: 'Friends join anytime—even mid-trip—with exact join timestamps.' },
              { step: '03', title: 'Track Costs', text: 'Log shared or fixed expenses in a few taps with equal or exact splits.' },
              { step: '04', title: 'Settle Fairly', text: 'Close the trip for charts, budgets, and minimum UPI transfers.' },
            ].map((s) => (
              <div key={s.step}>
                <span className="font-mono text-xs font-bold text-indigo-500">{s.step}</span>
                <h4 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {s.title}
                </h4>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{s.text}</p>
              </div>
            ))}
          </div>
        </Card>
      </section>
    </AppShell>
  );
}
