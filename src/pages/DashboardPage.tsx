import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  MapPin,
  Plus,
  Ticket,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { tripService } from '@/services/tripService';
import { computeMemberBalances, formatMoney } from '@/lib/finance';
import type { TripBundle } from '@/types/domain';
import { AppShell } from '@/components/layout/AppShell';
import { Badge, Button, Card, Input, Modal, Skeleton } from '@/components/ui/primitives';

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [bundles, setBundles] = useState<TripBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await tripService.listTrips(user?.id);
      setBundles(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user?.id]);

  const totalSpentPaise = bundles.reduce(
    (sum, b) => sum + b.expenses.reduce((es, e) => es + e.amountPaise, 0),
    0
  );

  const myNetPaise = bundles.reduce((sum, b) => {
    const bals = computeMemberBalances(b.members, b.expenses, b.settlements);
    const mine = bals.find(
      (x) =>
        b.members.find((m) => m.id === x.memberId)?.userId === user?.id ||
        x.memberId === 'member-aman'
    );
    return sum + (mine?.netBalancePaise ?? 0);
  }, 0);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !joinCode.trim()) return;
    setJoinError(null);
    try {
      const tripId = await tripService.joinTripByCode(joinCode, user);
      setJoinOpen(false);
      navigate(`/trips/${tripId}`);
    } catch (err: any) {
      setJoinError(err?.message ?? 'Could not join trip');
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Welcome back, {user?.displayName ?? 'Traveler'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Manage active multi-stop trips, live balances, and group settlements.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={() => setJoinOpen(true)}>
              <Ticket className="h-4 w-4" /> Join Trip
            </Button>
            <Link to="/trips/new">
              <Button>
                <Plus className="h-4 w-4" /> Create Trip
              </Button>
            </Link>
          </div>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Your Trips</span>
              <MapPin className="h-4 w-4 text-indigo-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              {bundles.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {bundles.filter((b) => b.trip.status === 'active').length} active ·{' '}
              {bundles.filter((b) => b.trip.status === 'closed' || b.trip.status === 'completed').length}{' '}
              closed
            </p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Total Tracked Spending</span>
              <Wallet className="h-4 w-4 text-blue-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white">
              {formatMoney(totalSpentPaise, 'INR')}
            </p>
            <p className="mt-1 text-xs text-slate-500">Exact integer paise ledger</p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Your Net Position</span>
              <Users className="h-4 w-4 text-emerald-500" />
            </div>
            <p
              className={`mt-2 font-mono text-2xl font-bold ${
                myNetPaise > 0
                  ? 'text-emerald-500'
                  : myNetPaise < 0
                  ? 'text-rose-500'
                  : 'text-slate-400'
              }`}
            >
              {formatMoney(myNetPaise, 'INR', { showSign: true })}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {myNetPaise >= 0 ? 'You are owed across trips' : 'You owe across trips'}
            </p>
          </Card>
        </div>

        {/* Trips Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-44" />
            <Skeleton className="h-44" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bundles.map((b) => {
              const spent = b.expenses.reduce((s, e) => s + e.amountPaise, 0);
              return (
                <Link key={b.trip.id} to={`/trips/${b.trip.id}`}>
                  <Card className="p-5 h-full hover:border-indigo-500/50 transition group">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-indigo-500 transition">
                            {b.trip.name}
                          </h3>
                          {b.trip.isDemo && <Badge variant="amber">Demo</Badge>}
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {b.stops
                            .sort((x, y) => x.position - y.position)
                            .map((s) => s.name)
                            .join(' → ')}
                        </p>
                      </div>
                      <Badge
                        variant={
                          b.trip.status === 'active'
                            ? 'emerald'
                            : b.trip.status === 'closed'
                            ? 'slate'
                            : 'indigo'
                        }
                      >
                        {b.trip.status}
                      </Badge>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {b.trip.startDate} to {b.trip.endDate}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {b.members.length} members
                      </span>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <p className="text-[11px] text-slate-500">Total Spend</p>
                        <p className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                          {formatMoney(spent, b.trip.baseCurrency)}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-500">
                        Open Workspace <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        title="Join an Ongoing Trip"
        subtitle="Enter a shareable join code. Your joining timestamp will be recorded automatically."
      >
        <form onSubmit={handleJoin} className="space-y-4">
          {joinError && (
            <p className="rounded-xl bg-rose-500/10 p-3 text-xs text-rose-500">{joinError}</p>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Invitation Join Code
            </label>
            <Input
              required
              placeholder="e.g. RAJ2026"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setJoinOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Join Trip</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
