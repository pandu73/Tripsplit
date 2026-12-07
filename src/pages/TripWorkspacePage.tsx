import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  BarChart3,
  Check,
  Copy,
  Flag,
  LayoutGrid,
  MapPin,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  Settings,
  Shield,
  UserMinus,
  UserPlus,
  Users,
  Wifi,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { resetDemoStore, tripService } from '@/services/tripService';
import { DEMO_TRIP_ID } from '@/data/demoRajasthanTrip';
import {
  canPerformTripAction,
  computeMemberBalances,
  computeMinimumSettlements,
  computeTripAnalytics,
  formatMoney,
} from '@/lib/finance';
import type {
  ExpenseCategory,
  ExpenseShare,
  MemberRole,
  SplitType,
  TravelMode,
  TripBundle,
  TripStop,
} from '@/types/domain';
import { AppShell } from '@/components/layout/AppShell';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
} from '@/components/ui/primitives';
import { RoutePlanner } from '@/components/route/RoutePlanner';
import { ExpenseModal } from '@/components/expenses/ExpenseModal';
import { AnalyticsCharts } from '@/components/analytics/AnalyticsCharts';
import { SettlementView } from '@/components/settlement/SettlementView';
import { ActivityFeed } from '@/components/activity/ActivityFeed';

type WorkspaceTab =
  | 'overview'
  | 'itinerary'
  | 'members'
  | 'expenses'
  | 'balances'
  | 'analytics'
  | 'settings';

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }
  return String(error);
}

export function TripWorkspacePage() {
  const { tripId } = useParams<{ tripId: string }>();
  const { user, loading: authLoading, enterDemoMode } = useAuth();
  const navigate = useNavigate();

  const [bundle, setBundle] = useState<TripBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberJoinDate, setNewMemberJoinDate] = useState(() =>
    new Date().toISOString().slice(0, 16)
  );
  const [newMemberRole, setNewMemberRole] = useState<MemberRole>('member');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const loadBundle = useCallback(async () => {
    if (!tripId || authLoading) return;
    setLoadError(null);
    try {
      const data = await tripService.getTripBundle(tripId, user?.id);
      setBundle(data);
    } catch (error) {
      setBundle(null);
      setLoadError(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [authLoading, tripId, user?.id]);

  useEffect(() => {
    if (tripId === DEMO_TRIP_ID && !authLoading && !user) {
      enterDemoMode();
    }
  }, [authLoading, enterDemoMode, tripId, user]);

  useEffect(() => {
    if (authLoading) return;
    loadBundle();
    if (!tripId) return;
    const unsub = tripService.subscribeToTrip(tripId, () => {
      loadBundle();
    });
    return unsub;
  }, [authLoading, tripId, loadBundle]);

  const currentMember = useMemo(() => {
    if (!bundle) return null;
    return (
      bundle.members.find((m) => m.userId === user?.id) ??
      bundle.members.find((m) => m.role === 'admin') ??
      bundle.members[0] ??
      null
    );
  }, [bundle, user?.id]);

  const isAdmin = canPerformTripAction(currentMember, 'manage_members');

  const analytics = useMemo(() => {
    if (!bundle) return null;
    return computeTripAnalytics({
      members: bundle.members,
      expenses: bundle.expenses,
      settlements: bundle.settlements,
      budgets: bundle.budgets,
      overallBudgetPaise: bundle.trip.overallBudgetPaise,
    });
  }, [bundle]);

  const balances = useMemo(() => {
    if (!bundle) return [];
    return computeMemberBalances(bundle.members, bundle.expenses, bundle.settlements);
  }, [bundle]);

  const settlements = useMemo(() => {
    return computeMinimumSettlements(balances);
  }, [balances]);

  const memberNameMap = useMemo(
    () => new Map((bundle?.members ?? []).map((m) => [m.id, m.displayName])),
    [bundle?.members]
  );

  const handleAddExpense = async (payload: {
    title: string;
    amountPaise: number;
    category: ExpenseCategory;
    expenseDate: string;
    paidByMemberId: string;
    splitType: SplitType;
    selectedMemberIds: string[];
    exactShares?: ExpenseShare[];
    isFixedAdvance: boolean;
    description?: string;
    allowAdminOverride: boolean;
    overrideNote?: string;
  }) => {
    if (!bundle) return;
    await tripService.addExpense(
      {
        ...payload,
        tripId: bundle.trip.id,
        actorRole: currentMember?.role ?? 'member',
        actorName: currentMember?.displayName ?? user?.displayName ?? 'Member',
        actorUserId: user?.id,
      },
      bundle
    );
    await loadBundle();
    showToast(`Added expense "${payload.title}"`);
  };

  const handleInsertStop = async (
    stop: Omit<TripStop, 'id' | 'tripId' | 'position' | 'stopType' | 'version'>,
    insertIndex: number
  ) => {
    if (!bundle) return;
    await tripService.insertStop(
      bundle,
      stop,
      insertIndex,
      currentMember?.displayName ?? 'Member',
      user?.id
    );
    await loadBundle();
    showToast(`Added stop "${stop.name}" to route`);
  };

  const handleReorderStops = async (fromIndex: number, toIndex: number) => {
    if (!bundle) return;
    await tripService.reorderTripStops(
      bundle,
      fromIndex,
      toIndex,
      currentMember?.displayName ?? 'Member',
      user?.id
    );
    await loadBundle();
    showToast('Route order updated for all members');
  };

  const handleChangeTravelMode = async (stopId: string, mode: TravelMode) => {
    if (!bundle) return;
    await tripService.changeTravelMode(
      bundle,
      stopId,
      mode,
      currentMember?.displayName ?? 'Member',
      user?.id
    );
    await loadBundle();
    showToast(`Travel mode updated to ${mode}`);
  };

  const handleDeleteStop = async (stopId: string) => {
    if (!bundle) return;
    const remaining = bundle.stops
      .filter((s) => s.id !== stopId)
      .sort((a, b) => a.position - b.position)
      .map((s, idx, arr) => ({
        ...s,
        position: idx,
        stopType:
          idx === 0
            ? ('origin' as const)
            : idx === arr.length - 1
            ? ('destination' as const)
            : ('intermediate' as const),
        travelModeToNext: idx === arr.length - 1 ? null : s.travelModeToNext ?? 'car',
        version: s.version + 1,
      }));
    await tripService.saveStops(
      bundle.trip.id,
      remaining,
      currentMember?.displayName ?? 'Member',
      'Removed a stop from the route',
      user?.id
    );
    await loadBundle();
    showToast('Stop removed from route');
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundle || !newMemberName.trim()) return;
    await tripService.addManualMember(
      bundle.trip.id,
      newMemberName.trim(),
      new Date(newMemberJoinDate).toISOString(),
      newMemberRole,
      currentMember?.displayName ?? 'Admin',
      user?.id
    );
    setNewMemberName('');
    setAddMemberOpen(false);
    await loadBundle();
    showToast(`Added ${newMemberName.trim()} to the trip`);
  };

  const handleMarkLeft = async (memberId: string, name: string) => {
    if (!bundle) return;
    await tripService.markMemberLeft(
      bundle.trip.id,
      memberId,
      new Date().toISOString(),
      currentMember?.displayName ?? 'Admin',
      user?.id
    );
    await loadBundle();
    showToast(`${name} marked as departed — excluded from future expenses`);
  };

  const handleCloseTrip = async () => {
    if (!bundle) return;
    await tripService.closeTrip(
      bundle.trip.id,
      currentMember?.displayName ?? 'Admin',
      user?.id
    );
    await loadBundle();
    setTab('balances');
    showToast('Trip closed! End-of-trip settlement is ready.');
  };

  const copyInviteLink = () => {
    const code = bundle?.invitations[0]?.code;
    if (!code) return;
    const url = `${window.location.origin}/join/${code}`;
    navigator.clipboard?.writeText(url);
    setCopiedInvite(true);
    showToast(`Copied invite link (${code})`);
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  if (loading) {
    return (
      <AppShell>
        <div className="space-y-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-64" />
        </div>
      </AppShell>
    );
  }

  if (!bundle || !analytics) {
    return (
      <AppShell>
        <EmptyState
          icon={<MapPin className="h-6 w-6" />}
          title={loadError ? 'Unable to load trip' : 'Trip not found'}
          description={
            loadError ??
            'You may not have access to this trip or the link is invalid.'
          }
          action={<Button onClick={() => navigate('/dashboard')}>Back to Dashboard</Button>}
        />
      </AppShell>
    );
  }

  const tabs: Array<{ id: WorkspaceTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutGrid className="h-4 w-4" /> },
    { id: 'itinerary', label: 'Route', icon: <MapPin className="h-4 w-4" /> },
    { id: 'members', label: 'Members', icon: <Users className="h-4 w-4" /> },
    { id: 'expenses', label: 'Expenses', icon: <Receipt className="h-4 w-4" /> },
    { id: 'balances', label: 'Settle', icon: <Scale className="h-4 w-4" /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  const activeInviteCode = bundle.invitations[0]?.code ?? 'RAJ2026';

  return (
    <AppShell>
      {toast && (
        <div className="fixed bottom-20 sm:bottom-6 right-4 z-50 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-medium text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* Workspace Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {bundle.trip.name}
            </h1>
            <Badge
              variant={bundle.trip.status === 'closed' ? 'slate' : 'emerald'}
            >
              {bundle.trip.status}
            </Badge>
            <Badge variant="indigo">
              <Wifi className="h-3 w-3" /> Live Sync
            </Badge>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {bundle.stops
              .sort((a, b) => a.position - b.position)
              .map((s) => s.name)
              .join(' → ')}{' '}
            · {bundle.trip.startDate} to {bundle.trip.endDate}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={copyInviteLink}>
            {copiedInvite ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            Invite: <span className="font-mono">{activeInviteCode}</span>
          </Button>
          <Button size="sm" onClick={() => setExpenseModalOpen(true)}>
            <Plus className="h-4 w-4" /> Add Expense
          </Button>
        </div>
      </div>

      {/* Desktop / Tablet Tab Bar */}
      <div className="mb-6 flex gap-1.5 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-indigo-500/40'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4">
              <p className="text-xs text-slate-500">Total Trip Cost</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white">
                {formatMoney(analytics.totalSpentPaise, bundle.trip.baseCurrency)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {analytics.expenseCount} recorded expenses
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">Avg. per Member</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white">
                {formatMoney(analytics.perPersonAveragePaise, bundle.trip.baseCurrency)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Across {bundle.members.length} members
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">Route Stops</p>
              <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                {bundle.stops.length} cities
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {bundle.stops.length - 1} travel legs
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-slate-500">Settlement Transfers</p>
              <p className="mt-1 text-xl font-bold text-emerald-500">
                {settlements.length} needed
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Debt-simplified</p>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <Card className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Live Balances Snapshot
                  </h3>
                  <button
                    onClick={() => setTab('balances')}
                    className="text-xs font-medium text-indigo-500 hover:underline"
                  >
                    Open Settlement Plan →
                  </button>
                </div>
                <div className="space-y-2.5">
                  {balances.map((b) => (
                    <div
                      key={b.memberId}
                      className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {b.displayName}
                        </span>
                        <span className="ml-2 text-slate-500">
                          Paid {formatMoney(b.paidPaise, bundle.trip.baseCurrency)} · Share{' '}
                          {formatMoney(b.consumedPaise, bundle.trip.baseCurrency)}
                        </span>
                      </div>
                      <span
                        className={`font-mono font-bold ${
                          b.netBalancePaise > 0
                            ? 'text-emerald-500'
                            : b.netBalancePaise < 0
                            ? 'text-rose-500'
                            : 'text-slate-400'
                        }`}
                      >
                        {formatMoney(b.netBalancePaise, bundle.trip.baseCurrency, {
                          showSign: true,
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            <div className="lg:col-span-5">
              <ActivityFeed activities={bundle.activities} />
            </div>
          </div>
        </div>
      )}

      {/* TAB: ROUTE / ITINERARY */}
      {tab === 'itinerary' && (
        <RoutePlanner
          bundle={bundle}
          onInsertStop={handleInsertStop}
          onReorderStops={handleReorderStops}
          onChangeTravelMode={handleChangeTravelMode}
          onDeleteStop={handleDeleteStop}
        />
      )}

      {/* TAB: MEMBERS */}
      {tab === 'members' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                Group Members & Participation Intervals
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Join and departure timestamps automatically control expense eligibility.
              </p>
            </div>
            {isAdmin && (
              <Button size="sm" onClick={() => setAddMemberOpen(true)}>
                <UserPlus className="h-4 w-4" /> Add Member
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bundle.members.map((m) => {
              const bal = balances.find((b) => b.memberId === m.id);
              return (
                <Card key={m.id} className="p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-slate-900 dark:text-white">
                          {m.displayName}
                        </h4>
                        <Badge variant={m.role === 'admin' ? 'indigo' : 'default'}>
                          {m.role === 'admin' && <Shield className="h-3 w-3" />}
                          {m.role}
                        </Badge>
                        <Badge variant={m.status === 'active' ? 'emerald' : 'amber'}>
                          {m.status}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Joined: {new Date(m.joinedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      </p>
                      {m.leftAt && (
                        <p className="text-xs text-amber-500">
                          Left: {new Date(m.leftAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                        </p>
                      )}
                    </div>

                    {bal && (
                      <div className="text-right">
                        <p className="text-[11px] text-slate-500">Net Balance</p>
                        <p
                          className={`font-mono text-sm font-bold ${
                            bal.netBalancePaise > 0
                              ? 'text-emerald-500'
                              : bal.netBalancePaise < 0
                              ? 'text-rose-500'
                              : 'text-slate-400'
                          }`}
                        >
                          {formatMoney(bal.netBalancePaise, bundle.trip.baseCurrency, {
                            showSign: true,
                          })}
                        </p>
                      </div>
                    )}
                  </div>

                  {isAdmin && m.status === 'active' && m.role !== 'admin' && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex justify-end">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleMarkLeft(m.id, m.displayName)}
                      >
                        <UserMinus className="h-3.5 w-3.5 text-amber-500" /> Mark Departed Now
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: EXPENSES */}
      {tab === 'expenses' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                Shared & Fixed Expenses
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Every expense persists its exact participant shares in integer paise.
              </p>
            </div>
            <Button size="sm" onClick={() => setExpenseModalOpen(true)}>
              <Plus className="h-4 w-4" /> Add Expense
            </Button>
          </div>

          {bundle.expenses.length === 0 ? (
            <EmptyState
              icon={<Receipt className="h-6 w-6" />}
              title="No expenses logged yet"
              description="Add hotels, meals, transport, or activities and split them fairly."
              action={<Button onClick={() => setExpenseModalOpen(true)}>Add First Expense</Button>}
            />
          ) : (
            <div className="space-y-3">
              {bundle.expenses.map((exp) => (
                <Card key={exp.id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-semibold text-slate-900 dark:text-white">
                          {exp.title}
                        </h4>
                        <Badge variant="indigo" className="capitalize">
                          {exp.category}
                        </Badge>
                        {exp.isFixedAdvance && <Badge variant="amber">Fixed Advance</Badge>}
                        {exp.hasAdminOverride && <Badge variant="rose">Admin Override</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Paid by{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {memberNameMap.get(exp.paidByMemberId) ?? 'Member'}
                        </strong>{' '}
                        · {new Date(exp.expenseDate).toLocaleDateString('en-IN', { dateStyle: 'medium' })} ·{' '}
                        {exp.splitType === 'equal' ? 'Equal split' : 'Exact split'} among{' '}
                        {exp.shares.length}
                      </p>
                      {exp.description && (
                        <p className="mt-1 text-xs text-slate-500">{exp.description}</p>
                      )}
                    </div>
                    <p className="font-mono text-lg font-bold text-slate-900 dark:text-white">
                      {formatMoney(exp.amountPaise, bundle.trip.baseCurrency)}
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-800">
                    {exp.shares.map((s) => (
                      <span
                        key={s.memberId}
                        className="rounded-lg bg-slate-100 dark:bg-[#0B1120] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                      >
                        {memberNameMap.get(s.memberId) ?? s.memberId}:{' '}
                        <strong className="font-mono">
                          {formatMoney(s.sharePaise, bundle.trip.baseCurrency)}
                        </strong>
                      </span>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: BALANCES & SETTLEMENT */}
      {tab === 'balances' && (
        <SettlementView
          tripName={bundle.trip.name}
          currency={bundle.trip.baseCurrency}
          balances={balances}
          instructions={settlements}
          history={bundle.settlements}
          onConfirmPayment={async (inst, note) => {
            await tripService.confirmSettlement({
              tripId: bundle.trip.id,
              fromMemberId: inst.fromMemberId,
              fromName: inst.fromName,
              toMemberId: inst.toMemberId,
              toName: inst.toName,
              amountPaise: inst.amountPaise,
              referenceNote: note,
              actorName: currentMember?.displayName ?? 'Member',
              userId: user?.id,
            });
            await loadBundle();
            showToast(`Confirmed payment: ${inst.fromName} → ${inst.toName}`);
          }}
        />
      )}

      {/* TAB: ANALYTICS */}
      {tab === 'analytics' && (
        <AnalyticsCharts analytics={analytics} currency={bundle.trip.baseCurrency} />
      )}

      {/* TAB: SETTINGS */}
      {tab === 'settings' && (
        <div className="space-y-4 max-w-2xl">
          <Card className="p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Invitation & Access
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Share this code or link so friends can join mid-trip. Their exact join timestamp is recorded automatically.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-xl bg-slate-100 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 px-4 py-2 font-mono text-sm font-bold tracking-wider">
                {activeInviteCode}
              </div>
              <Button size="sm" variant="secondary" onClick={copyInviteLink}>
                <Copy className="h-3.5 w-3.5" /> Copy Shareable Link
              </Button>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              End-of-Trip Closure
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Closing the trip marks it finalized and presents the complete end-of-trip analytics and minimum settlement plan.
            </p>
            <div className="flex flex-wrap gap-2">
              {isAdmin && bundle.trip.status !== 'closed' && (
                <Button variant="amber" onClick={handleCloseTrip}>
                  <Flag className="h-4 w-4" /> Close Trip & Finalize Settlement
                </Button>
              )}
              {bundle.trip.isDemo && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    resetDemoStore();
                    loadBundle();
                    showToast('Rajasthan Trip Demo reset to original state');
                  }}
                >
                  <RefreshCw className="h-4 w-4" /> Reset Rajasthan Demo Data
                </Button>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Expense Modal */}
      <ExpenseModal
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        bundle={bundle}
        actorRole={currentMember?.role ?? 'member'}
        onSubmit={handleAddExpense}
      />

      {/* Add Member Modal */}
      <Modal
        open={addMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        title="Add Trip Member"
        subtitle="Set the exact joining date/time to enforce late-joiner fairness."
      >
        <form onSubmit={handleAddMember} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Member Name *
            </label>
            <Input
              required
              placeholder="e.g. Neha"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Joined Date & Time *
            </label>
            <Input
              type="datetime-local"
              value={newMemberJoinDate}
              onChange={(e) => setNewMemberJoinDate(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Role
            </label>
            <Select
              value={newMemberRole}
              onChange={(e) => setNewMemberRole(e.target.value as MemberRole)}
            >
              <option value="member">Member</option>
              <option value="admin">Trip Admin</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAddMemberOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Member</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
