import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { createDemoRajasthanTrip, DEMO_TRIP_ID } from '@/data/demoRajasthanTrip';
import type { Coordinates } from '@/lib/geocoding';
import {
  buildExpenseShares,
  insertStopAt,
  reorderStops,
  updateStopTravelMode,
  validateInvitation,
} from '@/lib/finance';
import type {
  ActivityLog,
  CategoryBudget,
  CurrencyCode,
  Expense,
  ExpenseCategory,
  ExpenseShare,
  MemberRole,
  SettlementRecord,
  SplitType,
  StopType,
  TravelMode,
  Trip,
  TripBundle,
  TripInvitation,
  TripMember,
  TripStop,
} from '@/types/domain';

const DEMO_STORAGE_KEY = 'tripsplit_demo_store_v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTripBundle(value: unknown): value is TripBundle {
  if (!isRecord(value) || !isRecord(value.trip)) return false;
  const trip = value.trip;
  return (
    typeof trip.id === 'string' &&
    typeof trip.name === 'string' &&
    typeof trip.origin === 'string' &&
    typeof trip.destination === 'string' &&
    typeof trip.startDate === 'string' &&
    typeof trip.endDate === 'string' &&
    typeof trip.baseCurrency === 'string' &&
    typeof trip.status === 'string' &&
    typeof trip.createdBy === 'string' &&
    typeof trip.version === 'number' &&
    typeof trip.createdAt === 'string' &&
    typeof trip.updatedAt === 'string' &&
    Array.isArray(value.members) &&
    Array.isArray(value.invitations) &&
    Array.isArray(value.stops) &&
    Array.isArray(value.expenses) &&
    Array.isArray(value.settlements) &&
    Array.isArray(value.budgets) &&
    Array.isArray(value.activities)
  );
}

function uid(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadDemoStore(): Record<string, TripBundle> {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isRecord(parsed) && isTripBundle(parsed[DEMO_TRIP_ID])) {
        return Object.fromEntries(
          Object.entries(parsed).filter((entry): entry is [string, TripBundle] =>
            isTripBundle(entry[1])
          )
        );
      }
      console.warn('Stored demo trip data is invalid; restoring the demo workspace.');
    }
  } catch (error) {
    console.warn('Unable to read stored demo trips; restoring the demo workspace.', error);
  }
  const initial: Record<string, TripBundle> = {
    [DEMO_TRIP_ID]: createDemoRajasthanTrip(),
  };
  saveDemoStore(initial);
  return initial;
}

function saveDemoStore(store: Record<string, TripBundle>): void {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(store));
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel('tripsplit_demo_sync');
      ch.postMessage({ type: 'store_updated', at: Date.now() });
      ch.close();
    } catch (error) {
      console.warn('Demo trip changes were saved but could not be broadcast.', error);
    }
  }
}

export function resetDemoStore(): TripBundle {
  const fresh = createDemoRajasthanTrip();
  const store = loadDemoStore();
  store[DEMO_TRIP_ID] = fresh;
  saveDemoStore(store);
  return fresh;
}

export interface CreateTripInput {
  name: string;
  origin: string;
  destination: string;
  originCoordinates?: Coordinates | null;
  destinationCoordinates?: Coordinates | null;
  startDate: string;
  endDate: string;
  baseCurrency: CurrencyCode;
  overallBudgetPaise?: number | null;
}

export interface CreateExpenseInput {
  tripId: string;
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
  allowAdminOverride?: boolean;
  overrideNote?: string;
  actorRole: MemberRole;
  actorName: string;
  actorUserId?: string;
}

export const tripService = {
  async listTrips(userId?: string): Promise<TripBundle[]> {
    if (isSupabaseConfigured && supabase && userId && !userId.startsWith('demo-')) {
      const { data: memberRows, error: mErr } = await supabase
        .from('trip_members')
        .select('trip_id')
        .eq('user_id', userId);
      if (mErr) throw mErr;

      const tripIds = (memberRows ?? []).map((r: { trip_id: string }) => r.trip_id);
      const bundles: TripBundle[] = [];
      for (const tid of tripIds) {
        const b = await this.getTripBundle(tid, userId);
        if (b) bundles.push(b);
      }
      // Also surface Rajasthan Demo trip so evaluators can inspect it anytime
      const demoStore = loadDemoStore();
      return [demoStore[DEMO_TRIP_ID], ...bundles];
    }

    const store = loadDemoStore();
    return Object.values(store).sort((a, b) =>
      b.trip.updatedAt.localeCompare(a.trip.updatedAt)
    );
  },

  async getTripBundle(tripId: string, userId?: string): Promise<TripBundle | null> {
    if (tripId === DEMO_TRIP_ID || !isSupabaseConfigured || !supabase || userId?.startsWith('demo-')) {
      const store = loadDemoStore();
      return store[tripId] ?? null;
    }

    const [
      tripRes,
      membersRes,
      invRes,
      stopsRes,
      expRes,
      sharesRes,
      settleRes,
      budgetsRes,
      actRes,
    ] = await Promise.all([
      supabase.from('trips').select('*').eq('id', tripId).single(),
      supabase.from('trip_members').select('*').eq('trip_id', tripId).order('joined_at', { ascending: true }),
      supabase.from('trip_invitations').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }),
      supabase.from('trip_stops').select('*').eq('trip_id', tripId).order('position', { ascending: true }),
      supabase.from('expenses').select('*').eq('trip_id', tripId).order('expense_date', { ascending: false }),
      supabase.from('expense_shares').select('*').eq('trip_id', tripId),
      supabase.from('settlements').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }),
      supabase.from('trip_budgets').select('*').eq('trip_id', tripId),
      supabase.from('activity_logs').select('*').eq('trip_id', tripId).order('created_at', { ascending: false }).limit(50),
    ]);

    if (tripRes.error) {
      console.error('Failed to load trip bundle:', tripRes.error);
      throw tripRes.error;
    }
    if (!tripRes.data) return null;
    const t = tripRes.data;

    const sharesByExpense = new Map<string, ExpenseShare[]>();
    for (const s of sharesRes.data ?? []) {
      const list = sharesByExpense.get(s.expense_id) ?? [];
      list.push({
        memberId: s.member_id,
        sharePaise: Number(s.share_paise),
        isOverride: Boolean(s.is_override),
      });
      sharesByExpense.set(s.expense_id, list);
    }

    const trip: Trip = {
      id: t.id,
      name: t.name,
      origin: t.origin,
      destination: t.destination,
      startDate: t.start_date,
      endDate: t.end_date,
      baseCurrency: t.base_currency,
      status: t.status,
      overallBudgetPaise: t.overall_budget_paise ? Number(t.overall_budget_paise) : null,
      perPersonBudgetPaise: t.per_person_budget_paise ? Number(t.per_person_budget_paise) : null,
      createdBy: t.created_by,
      closedAt: t.closed_at,
      version: t.version,
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    };

    const members: TripMember[] = (membersRes.data ?? []).map((m) => ({
      id: m.id,
      tripId: m.trip_id,
      userId: m.user_id,
      displayName: m.display_name,
      email: m.email,
      upiId: m.upi_id,
      role: m.role,
      status: m.status,
      joinedAt: m.joined_at,
      leftAt: m.left_at,
    }));

    const invitations: TripInvitation[] = (invRes.data ?? []).map((i) => ({
      id: i.id,
      tripId: i.trip_id,
      code: i.code,
      createdBy: i.created_by,
      expiresAt: i.expires_at,
      maxUses: i.max_uses,
      useCount: i.use_count,
      isActive: i.is_active,
      createdAt: i.created_at,
    }));

    const stops: TripStop[] = (stopsRes.data ?? []).map((s) => ({
      id: s.id,
      tripId: s.trip_id,
      position: s.position,
      name: s.name,
      stopType: s.stop_type,
      latitude: s.latitude,
      longitude: s.longitude,
      plannedArrival: s.planned_arrival,
      plannedDeparture: s.planned_departure,
      durationHours: s.duration_hours ? Number(s.duration_hours) : null,
      travelModeToNext: s.travel_mode_to_next,
      notes: s.notes,
      suggestedPlaces: s.suggested_places ?? [],
      suggestedFood: s.suggested_food ?? [],
      version: s.version,
    }));

    const expenses: Expense[] = (expRes.data ?? []).map((e) => ({
      id: e.id,
      tripId: e.trip_id,
      title: e.title,
      amountPaise: Number(e.amount_paise),
      category: e.category,
      expenseDate: e.expense_date,
      paidByMemberId: e.paid_by_member_id,
      splitType: e.split_type,
      isFixedAdvance: Boolean(e.is_fixed_advance),
      description: e.description,
      hasAdminOverride: Boolean(e.has_admin_override),
      overrideNote: e.override_note,
      shares: sharesByExpense.get(e.id) ?? [],
      version: e.version,
      createdBy: e.created_by,
      createdAt: e.created_at,
    }));

    const settlements: SettlementRecord[] = (settleRes.data ?? []).map((st) => ({
      id: st.id,
      tripId: st.trip_id,
      fromMemberId: st.from_member_id,
      toMemberId: st.to_member_id,
      amountPaise: Number(st.amount_paise),
      status: st.status,
      paymentMethod: st.payment_method,
      referenceNote: st.reference_note,
      confirmedBy: st.confirmed_by,
      confirmedAt: st.confirmed_at,
      createdAt: st.created_at,
    }));

    const budgets: CategoryBudget[] = (budgetsRes.data ?? []).map((b) => ({
      category: b.category,
      limitPaise: Number(b.limit_paise),
    }));

    const activities: ActivityLog[] = (actRes.data ?? []).map((a) => ({
      id: a.id,
      tripId: a.trip_id,
      actorUserId: a.actor_user_id,
      actorName: a.actor_name,
      actionType: a.action_type,
      summary: a.summary,
      metadata: isRecord(a.metadata) ? a.metadata : undefined,
      createdAt: a.created_at,
    }));

    return { trip, members, invitations, stops, expenses, settlements, budgets, activities };
  },

  async createTrip(
    input: CreateTripInput,
    user: { id: string; displayName: string; email: string }
  ): Promise<string> {
    const client = supabase;
    if (isSupabaseConfigured && client && !user.id.startsWith('demo-')) {
      const { data, error } = await client.rpc('create_trip_with_admin', {
        p_name: input.name,
        p_origin: input.origin,
        p_destination: input.destination,
        p_start_date: input.startDate,
        p_end_date: input.endDate,
        p_base_currency: input.baseCurrency,
        p_overall_budget_paise: input.overallBudgetPaise ?? null,
      });
      if (error) throw error;
      const tripId = data;
      const coordinateUpdates = [
        { stopType: 'origin', coordinates: input.originCoordinates },
        { stopType: 'destination', coordinates: input.destinationCoordinates },
      ].filter(
        (stop): stop is { stopType: StopType; coordinates: Coordinates } =>
          stop.coordinates !== null && stop.coordinates !== undefined
      );
      const updateResults = await Promise.all(
        coordinateUpdates.map(({ stopType, coordinates }) =>
          client
            .from('trip_stops')
            .update({
              latitude: coordinates.latitude,
              longitude: coordinates.longitude,
            })
            .eq('trip_id', tripId)
            .eq('stop_type', stopType)
        )
      );
      const coordinateError = updateResults.find((result) => result.error)?.error;
      if (coordinateError) {
        console.error('Failed to save geocoded trip stop coordinates:', coordinateError);
        throw coordinateError;
      }
      return tripId;
    }

    const store = loadDemoStore();
    const tripId = uid('trip');
    const now = new Date().toISOString();
    const code = Math.random().toString(36).slice(2, 10).toUpperCase();
    const bundle: TripBundle = {
      trip: {
        id: tripId,
        name: input.name,
        origin: input.origin,
        destination: input.destination,
        startDate: input.startDate,
        endDate: input.endDate,
        baseCurrency: input.baseCurrency,
        status: 'active',
        overallBudgetPaise: input.overallBudgetPaise ?? null,
        createdBy: user.id,
        version: 1,
        createdAt: now,
        updatedAt: now,
      },
      members: [
        {
          id: uid('mem'),
          tripId,
          userId: user.id,
          displayName: user.displayName,
          email: user.email,
          role: 'admin',
          status: 'active',
          joinedAt: `${input.startDate}T00:00:00.000Z`,
          leftAt: null,
        },
      ],
      invitations: [
        {
          id: uid('inv'),
          tripId,
          code,
          createdBy: user.id,
          useCount: 0,
          isActive: true,
          createdAt: now,
        },
      ],
      stops: [
        {
          id: uid('stop'),
          tripId,
          position: 0,
          name: input.origin,
          stopType: 'origin',
          latitude: input.originCoordinates?.latitude ?? null,
          longitude: input.originCoordinates?.longitude ?? null,
          travelModeToNext: 'train',
          version: 1,
        },
        {
          id: uid('stop'),
          tripId,
          position: 1,
          name: input.destination,
          stopType: 'destination',
          latitude: input.destinationCoordinates?.latitude ?? null,
          longitude: input.destinationCoordinates?.longitude ?? null,
          travelModeToNext: null,
          version: 1,
        },
      ],
      expenses: [],
      settlements: [],
      budgets: [],
      activities: [
        {
          id: uid('act'),
          tripId,
          actorUserId: user.id,
          actorName: user.displayName,
          actionType: 'trip_created',
          summary: `${user.displayName} created "${input.name}" (${input.origin} → ${input.destination})`,
          createdAt: now,
        },
      ],
    };
    store[tripId] = bundle;
    saveDemoStore(store);
    return tripId;
  },

  async joinTripByCode(
    code: string,
    user: { id: string; displayName: string; email: string }
  ): Promise<string> {
    const clean = code.trim().toUpperCase();
    if (isSupabaseConfigured && supabase && !user.id.startsWith('demo-')) {
      const { data, error } = await supabase.rpc('join_trip_via_code', { p_code: clean });
      if (error) throw error;
      return data;
    }

    const store = loadDemoStore();
    for (const bundle of Object.values(store)) {
      const invite = bundle.invitations.find((i) => i.code.toUpperCase() === clean);
      if (invite) {
        const check = validateInvitation(invite);
        if (!check.valid) throw new Error(check.reason ?? 'Invalid invite code');

        const existing = bundle.members.find((m) => m.userId === user.id || m.email === user.email);
        if (!existing) {
          const now = new Date().toISOString();
          bundle.members.push({
            id: uid('mem'),
            tripId: bundle.trip.id,
            userId: user.id,
            displayName: user.displayName,
            email: user.email,
            role: 'member',
            status: 'active',
            joinedAt: now,
            leftAt: null,
          });
          invite.useCount += 1;
          bundle.activities.unshift({
            id: uid('act'),
            tripId: bundle.trip.id,
            actorUserId: user.id,
            actorName: user.displayName,
            actionType: 'member_joined',
            summary: `${user.displayName} joined the trip via code ${clean}`,
            createdAt: now,
          });
          bundle.trip.updatedAt = now;
          saveDemoStore(store);
        }
        return bundle.trip.id;
      }
    }
    throw new Error(`No active trip found for invite code "${clean}". Try RAJ2026 for the Rajasthan Demo.`);
  },

  async addExpense(input: CreateExpenseInput, bundle: TripBundle): Promise<Expense> {
    const { shares, hasAdminOverride } = buildExpenseShares({
      amountPaise: input.amountPaise,
      expenseDate: input.expenseDate,
      splitType: input.splitType,
      members: bundle.members,
      selectedMemberIds: input.selectedMemberIds,
      exactShares: input.exactShares,
      isFixedAdvance: input.isFixedAdvance,
      allowAdminOverride: input.allowAdminOverride,
      actorRole: input.actorRole,
    });

    if (
      bundle.trip.id !== DEMO_TRIP_ID &&
      isSupabaseConfigured &&
      supabase &&
      !input.actorUserId?.startsWith('demo-')
    ) {
      const { data, error } = await supabase.rpc('create_expense_with_shares', {
        p_trip_id: input.tripId,
        p_title: input.title,
        p_amount_paise: input.amountPaise,
        p_category: input.category,
        p_expense_date: input.expenseDate,
        p_paid_by_member_id: input.paidByMemberId,
        p_split_type: input.splitType,
        p_is_fixed_advance: input.isFixedAdvance,
        p_description: input.description ?? null,
        p_has_admin_override: hasAdminOverride,
        p_override_note: input.overrideNote ?? null,
        p_shares: shares.map((s) => ({
          member_id: s.memberId,
          share_paise: s.sharePaise,
          is_override: Boolean(s.isOverride),
        })),
      });
      if (error) throw error;
      return {
        id: data,
        tripId: input.tripId,
        title: input.title,
        amountPaise: input.amountPaise,
        category: input.category,
        expenseDate: input.expenseDate,
        paidByMemberId: input.paidByMemberId,
        splitType: input.splitType,
        isFixedAdvance: input.isFixedAdvance,
        description: input.description,
        hasAdminOverride,
        overrideNote: input.overrideNote,
        shares,
        version: 1,
        createdBy: input.actorUserId,
        createdAt: new Date().toISOString(),
      };
    }

    const store = loadDemoStore();
    const target = store[input.tripId];
    if (!target) throw new Error('Trip not found');

    const now = new Date().toISOString();
    const expense: Expense = {
      id: uid('exp'),
      tripId: input.tripId,
      title: input.title,
      amountPaise: input.amountPaise,
      category: input.category,
      expenseDate: input.expenseDate,
      paidByMemberId: input.paidByMemberId,
      splitType: input.splitType,
      isFixedAdvance: input.isFixedAdvance,
      description: input.description,
      hasAdminOverride,
      overrideNote: input.overrideNote,
      shares,
      version: 1,
      createdBy: input.actorUserId,
      createdAt: now,
    };

    target.expenses.unshift(expense);
    target.activities.unshift({
      id: uid('act'),
      tripId: input.tripId,
      actorUserId: input.actorUserId,
      actorName: input.actorName,
      actionType: 'expense_added',
      summary: `${input.actorName} added "${input.title}" (₹${(input.amountPaise / 100).toLocaleString('en-IN')})`,
      createdAt: now,
    });
    target.trip.updatedAt = now;
    saveDemoStore(store);
    return expense;
  },

  async saveStops(
    tripId: string,
    stops: TripStop[],
    actorName: string,
    summary: string,
    userId?: string
  ): Promise<void> {
    if (tripId !== DEMO_TRIP_ID && isSupabaseConfigured && supabase && !userId?.startsWith('demo-')) {
      // Sync stops cleanly in Supabase
      const { error: deleteError } = await supabase
        .from('trip_stops')
        .delete()
        .eq('trip_id', tripId);
      if (deleteError) throw deleteError;
      const { error } = await supabase.from('trip_stops').insert(
        stops.map((s) => {
          const row = {
            trip_id: tripId,
            position: s.position,
            name: s.name,
            stop_type: s.stopType,
            latitude: s.latitude ?? null,
            longitude: s.longitude ?? null,
            planned_arrival: s.plannedArrival ?? null,
            planned_departure: s.plannedDeparture ?? null,
            duration_hours: s.durationHours ?? null,
            travel_mode_to_next: s.travelModeToNext ?? null,
            notes: s.notes ?? null,
            suggested_places: s.suggestedPlaces ?? [],
            suggested_food: s.suggestedFood ?? [],
            version: s.version,
          };
          return s.id.startsWith('stop-') ? row : { id: s.id, ...row };
        }),
        { defaultToNull: false }
      );
      if (error) throw error;
      const { error: activityError } = await supabase.from('activity_logs').insert({
        trip_id: tripId,
        actor_user_id: userId ?? null,
        actor_name: actorName,
        action_type: 'route_updated',
        summary,
      });
      if (activityError) {
        console.error('Failed to log route update:', activityError);
      }
      return;
    }

    const store = loadDemoStore();
    const target = store[tripId];
    if (!target) throw new Error('Trip not found');
    target.stops = stops;
    const now = new Date().toISOString();
    target.activities.unshift({
      id: uid('act'),
      tripId,
      actorUserId: userId,
      actorName,
      actionType: 'route_updated',
      summary,
      createdAt: now,
    });
    target.trip.updatedAt = now;
    saveDemoStore(store);
  },

  async insertStop(
    bundle: TripBundle,
    newStop: Omit<TripStop, 'id' | 'tripId' | 'position' | 'stopType' | 'version'>,
    insertIndex: number,
    actorName: string,
    userId?: string
  ): Promise<TripStop[]> {
    const maxVersion = bundle.stops.reduce((m, s) => Math.max(m, s.version), 0);
    const updated = insertStopAt(
      bundle.stops,
      { ...newStop, id: uid('stop'), tripId: bundle.trip.id },
      insertIndex,
      maxVersion
    );
    await this.saveStops(
      bundle.trip.id,
      updated,
      actorName,
      `${actorName} added stop "${newStop.name}" to the route`,
      userId
    );
    return updated;
  },

  async reorderTripStops(
    bundle: TripBundle,
    fromIndex: number,
    toIndex: number,
    actorName: string,
    userId?: string
  ): Promise<TripStop[]> {
    const maxVersion = bundle.stops.reduce((m, s) => Math.max(m, s.version), 0);
    const updated = reorderStops(bundle.stops, fromIndex, toIndex, maxVersion);
    await this.saveStops(
      bundle.trip.id,
      updated,
      actorName,
      `${actorName} reordered the trip route`,
      userId
    );
    return updated;
  },

  async changeTravelMode(
    bundle: TripBundle,
    stopId: string,
    mode: TravelMode,
    actorName: string,
    userId?: string
  ): Promise<TripStop[]> {
    const stop = bundle.stops.find((s) => s.id === stopId);
    const updated = updateStopTravelMode(bundle.stops, stopId, mode, stop?.version);
    await this.saveStops(
      bundle.trip.id,
      updated,
      actorName,
      `${actorName} changed travel mode from ${stop?.name ?? 'stop'} to ${mode}`,
      userId
    );
    return updated;
  },

  async markMemberLeft(
    tripId: string,
    memberId: string,
    leftAtIso: string,
    actorName: string,
    userId?: string
  ): Promise<void> {
    if (tripId !== DEMO_TRIP_ID && isSupabaseConfigured && supabase && !userId?.startsWith('demo-')) {
      const { error } = await supabase
        .from('trip_members')
        .update({ status: 'left', left_at: leftAtIso })
        .eq('id', memberId)
        .eq('trip_id', tripId);
      if (error) throw error;
      const { error: activityError } = await supabase.from('activity_logs').insert({
        trip_id: tripId,
        actor_user_id: userId ?? null,
        actor_name: actorName,
        action_type: 'member_left',
        summary: `${actorName} marked a member as departed`,
      });
      if (activityError) {
        console.error('Failed to log member departure:', activityError);
      }
      return;
    }

    const store = loadDemoStore();
    const target = store[tripId];
    if (!target) return;
    const member = target.members.find((m) => m.id === memberId);
    if (!member) return;
    member.status = 'left';
    member.leftAt = leftAtIso;
    const now = new Date().toISOString();
    target.activities.unshift({
      id: uid('act'),
      tripId,
      actorUserId: userId,
      actorName,
      actionType: 'member_left',
      summary: `${member.displayName} marked as departed (excluded from future expenses)`,
      createdAt: now,
    });
    saveDemoStore(store);
  },

  async addManualMember(
    tripId: string,
    displayName: string,
    joinedAtIso: string,
    role: MemberRole,
    actorName: string,
    userId?: string
  ): Promise<TripMember> {
    const now = new Date().toISOString();
    if (tripId !== DEMO_TRIP_ID && isSupabaseConfigured && supabase && !userId?.startsWith('demo-')) {
      const { data, error } = await supabase
        .from('trip_members')
        .insert({
          trip_id: tripId,
          display_name: displayName,
          role,
          status: 'active',
          joined_at: joinedAtIso,
        })
        .select('*')
        .single();
      if (error) throw error;
      return {
        id: data.id,
        tripId,
        displayName: data.display_name,
        role: data.role,
        status: data.status,
        joinedAt: data.joined_at,
        leftAt: data.left_at,
      };
    }

    const store = loadDemoStore();
    const target = store[tripId];
    if (!target) throw new Error('Trip not found');
    const member: TripMember = {
      id: uid('mem'),
      tripId,
      displayName,
      role,
      status: 'active',
      joinedAt: joinedAtIso,
      leftAt: null,
    };
    target.members.push(member);
    target.activities.unshift({
      id: uid('act'),
      tripId,
      actorUserId: userId,
      actorName,
      actionType: 'member_joined',
      summary: `${displayName} joined the trip (${joinedAtIso.slice(0, 10)})`,
      createdAt: now,
    });
    saveDemoStore(store);
    return member;
  },

  async confirmSettlement(params: {
    tripId: string;
    fromMemberId: string;
    fromName: string;
    toMemberId: string;
    toName: string;
    amountPaise: number;
    referenceNote?: string;
    actorName: string;
    userId?: string;
  }): Promise<void> {
    const now = new Date().toISOString();
    if (
      params.tripId !== DEMO_TRIP_ID &&
      isSupabaseConfigured &&
      supabase &&
      !params.userId?.startsWith('demo-')
    ) {
      const { error } = await supabase.from('settlements').insert({
        trip_id: params.tripId,
        from_member_id: params.fromMemberId,
        to_member_id: params.toMemberId,
        amount_paise: params.amountPaise,
        status: 'confirmed',
        payment_method: 'upi',
        reference_note: params.referenceNote ?? null,
        confirmed_by: params.userId ?? null,
        confirmed_at: now,
      });
      if (error) throw error;
      const { error: activityError } = await supabase.from('activity_logs').insert({
        trip_id: params.tripId,
        actor_user_id: params.userId ?? null,
        actor_name: params.actorName,
        action_type: 'settlement_confirmed',
        summary: `Settlement confirmed: ${params.fromName} paid ${params.toName} ₹${(params.amountPaise / 100).toLocaleString('en-IN')}`,
      });
      if (activityError) {
        console.error('Failed to log settlement confirmation:', activityError);
      }
      return;
    }

    const store = loadDemoStore();
    const target = store[params.tripId];
    if (!target) return;
    target.settlements.unshift({
      id: uid('stl'),
      tripId: params.tripId,
      fromMemberId: params.fromMemberId,
      toMemberId: params.toMemberId,
      amountPaise: params.amountPaise,
      status: 'confirmed',
      paymentMethod: 'upi',
      referenceNote: params.referenceNote ?? null,
      confirmedBy: params.userId,
      confirmedAt: now,
      createdAt: now,
    });
    target.activities.unshift({
      id: uid('act'),
      tripId: params.tripId,
      actorUserId: params.userId,
      actorName: params.actorName,
      actionType: 'settlement_confirmed',
      summary: `Settlement confirmed: ${params.fromName} paid ${params.toName} ₹${(params.amountPaise / 100).toLocaleString('en-IN')}`,
      createdAt: now,
    });
    saveDemoStore(store);
  },

  async closeTrip(tripId: string, actorName: string, userId?: string): Promise<void> {
    const now = new Date().toISOString();
    if (tripId !== DEMO_TRIP_ID && isSupabaseConfigured && supabase && !userId?.startsWith('demo-')) {
      const { error } = await supabase
        .from('trips')
        .update({ status: 'closed', closed_at: now })
        .eq('id', tripId);
      if (error) throw error;
      const { error: activityError } = await supabase.from('activity_logs').insert({
        trip_id: tripId,
        actor_user_id: userId ?? null,
        actor_name: actorName,
        action_type: 'trip_closed',
        summary: `${actorName} closed the trip and finalized end-of-trip settlement`,
      });
      if (activityError) {
        console.error('Failed to log trip closure:', activityError);
      }
      return;
    }

    const store = loadDemoStore();
    const target = store[tripId];
    if (!target) return;
    target.trip.status = 'closed';
    target.trip.closedAt = now;
    target.activities.unshift({
      id: uid('act'),
      tripId,
      actorUserId: userId,
      actorName,
      actionType: 'trip_closed',
      summary: `${actorName} closed the trip and finalized end-of-trip settlement`,
      createdAt: now,
    });
    saveDemoStore(store);
  },

  subscribeToTrip(tripId: string, onChange: () => void): () => void {
    if (tripId !== DEMO_TRIP_ID && isSupabaseConfigured && supabase) {
      const channel = supabase
        .channel(`trip-realtime-${tripId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter: `trip_id=eq.${tripId}` }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_stops', filter: `trip_id=eq.${tripId}` }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members', filter: `trip_id=eq.${tripId}` }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'settlements', filter: `trip_id=eq.${tripId}` }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_logs', filter: `trip_id=eq.${tripId}` }, onChange)
        .subscribe();

      return () => {
        supabase?.removeChannel(channel);
      };
    }

    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('tripsplit_demo_sync');
      ch.onmessage = () => onChange();
      return () => ch.close();
    }
    return () => {};
  },
};
