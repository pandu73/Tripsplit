import { afterEach, describe, it, vi } from 'vitest';
import assert from 'node:assert/strict';

import {
  rupeesToPaise,
  formatMoney,
  isMemberEligibleForExpense,
  getEligibleMembers,
  splitEqualPaise,
  splitExactPaise,
  buildExpenseShares,
  computeMemberBalances,
  computeTripAnalytics,
  computeMinimumSettlements,
  insertStopAt,
  reorderStops,
  updateStopTravelMode,
  ConcurrencyConflictError,
  canPerformTripAction,
  validateInvitation,
  buildUpiDeepLink,
} from '../src/lib/finance';
import { createDemoRajasthanTrip } from '../src/data/demoRajasthanTrip';
import { geocodeCity } from '../src/lib/geocoding';
import type { Expense, TripInvitation, TripMember, TripStop } from '../src/types/domain';

afterEach(() => {
  vi.unstubAllGlobals();
});

const baseMembers: TripMember[] = [
  {
    id: 'aman',
    tripId: 't1',
    userId: 'u-aman',
    displayName: 'Aman',
    role: 'admin',
    status: 'active',
    joinedAt: '2026-12-01T00:00:00.000Z',
    leftAt: null,
  },
  {
    id: 'riya',
    tripId: 't1',
    userId: 'u-riya',
    displayName: 'Riya',
    role: 'member',
    status: 'active',
    joinedAt: '2026-12-01T00:00:00.000Z',
    leftAt: null,
  },
  {
    id: 'karan',
    tripId: 't1',
    userId: 'u-karan',
    displayName: 'Karan',
    role: 'member',
    status: 'active',
    joinedAt: '2026-12-01T00:00:00.000Z',
    leftAt: null,
  },
  {
    id: 'neha',
    tripId: 't1',
    userId: 'u-neha',
    displayName: 'Neha',
    role: 'member',
    status: 'active',
    joinedAt: '2026-12-04T08:00:00.000Z',
    leftAt: null,
  },
];

describe('TripSplit Mandatory Scenarios (1–15) & Rajasthan Demo', () => {
  it('1. Late joiner is excluded from earlier expenses unless Admin explicitly overrides', () => {
    const day2ExpenseDate = '2026-12-02T20:00:00.000Z';
    const eligible = getEligibleMembers(baseMembers, day2ExpenseDate);
    assert.deepEqual(
      eligible.map((m) => m.id),
      ['aman', 'riya', 'karan']
    );

    // Non-admin trying to include Neha in Day 2 expense must fail
    assert.throws(() => {
      buildExpenseShares({
        amountPaise: rupeesToPaise(2400),
        expenseDate: day2ExpenseDate,
        splitType: 'equal',
        members: baseMembers,
        selectedMemberIds: ['aman', 'riya', 'karan', 'neha'],
        allowAdminOverride: false,
        actorRole: 'member',
      });
    }, /Only a Trip Admin/);

    // Admin with explicit override succeeds and flags override
    const overrideRes = buildExpenseShares({
      amountPaise: rupeesToPaise(2400),
      expenseDate: day2ExpenseDate,
      splitType: 'equal',
      members: baseMembers,
      selectedMemberIds: ['aman', 'riya', 'karan', 'neha'],
      allowAdminOverride: true,
      actorRole: 'admin',
    });
    assert.equal(overrideRes.hasAdminOverride, true);
    assert.deepEqual(overrideRes.overriddenMemberIds, ['neha']);
    assert.equal(overrideRes.shares.length, 4);
  });

  it('2. Early departure excludes member from expenses after left_at', () => {
    const membersWithDeparture: TripMember[] = baseMembers.map((m) =>
      m.id === 'karan'
        ? { ...m, status: 'left', leftAt: '2026-12-04T12:00:00.000Z' }
        : m
    );

    assert.equal(
      isMemberEligibleForExpense(membersWithDeparture[2], '2026-12-04T12:00:00.000Z'),
      true
    );
    assert.equal(
      isMemberEligibleForExpense(membersWithDeparture[2], '2026-12-04T12:00:01.000Z'),
      false
    );

    const eligibleDay5 = getEligibleMembers(membersWithDeparture, '2026-12-05T10:00:00.000Z');
    assert.deepEqual(
      eligibleDay5.map((m) => m.id),
      ['aman', 'riya', 'neha']
    );
  });

  it('3. Partial participation charges only the selected subset of members', () => {
    const { shares } = buildExpenseShares({
      amountPaise: rupeesToPaise(1000),
      expenseDate: '2026-12-04T15:00:00.000Z',
      splitType: 'equal',
      members: baseMembers,
      selectedMemberIds: ['aman', 'neha'],
    });

    const expense: Expense = {
      id: 'e-partial',
      tripId: 't1',
      title: 'Coffee',
      amountPaise: rupeesToPaise(1000),
      category: 'food',
      expenseDate: '2026-12-04T15:00:00.000Z',
      paidByMemberId: 'aman',
      splitType: 'equal',
      isFixedAdvance: false,
      hasAdminOverride: false,
      shares,
      version: 1,
      createdAt: '2026-12-04T15:00:00.000Z',
    };

    const balances = computeMemberBalances(baseMembers, [expense]);
    const map = new Map(balances.map((b) => [b.memberId, b.netBalancePaise]));
    assert.equal(map.get('aman'), rupeesToPaise(500));
    assert.equal(map.get('neha'), -rupeesToPaise(500));
    assert.equal(map.get('riya'), 0);
    assert.equal(map.get('karan'), 0);
  });

  it('4. Payer included in split does not owe themselves', () => {
    const shares = splitEqualPaise(rupeesToPaise(300), ['aman', 'riya', 'karan']);
    const exp: Expense = {
      id: 'e-self',
      tripId: 't1',
      title: 'Snacks',
      amountPaise: rupeesToPaise(300),
      category: 'food',
      expenseDate: '2026-12-02T10:00:00.000Z',
      paidByMemberId: 'aman',
      splitType: 'equal',
      isFixedAdvance: false,
      hasAdminOverride: false,
      shares,
      version: 1,
      createdAt: '2026-12-02T10:00:00.000Z',
    };

    const balances = computeMemberBalances(baseMembers.slice(0, 3), [exp]);
    const settlements = computeMinimumSettlements(balances);
    assert.equal(
      settlements.some((s) => s.fromMemberId === s.toMemberId),
      false
    );
    const aman = balances.find((b) => b.memberId === 'aman')!;
    assert.equal(aman.paidPaise, rupeesToPaise(300));
    assert.equal(aman.consumedPaise, rupeesToPaise(100));
    assert.equal(aman.netBalancePaise, rupeesToPaise(200));
  });

  it('5. Uneven division distributes paise remainders deterministically so sum matches total', () => {
    const shares = splitEqualPaise(rupeesToPaise(100), ['karan', 'aman', 'riya']); // 10000 paise / 3
    assert.deepEqual(
      shares.map((s) => ({ id: s.memberId, paise: s.sharePaise })),
      [
        { id: 'aman', paise: 3334 },
        { id: 'karan', paise: 3333 },
        { id: 'riya', paise: 3333 },
      ]
    );
    const total = shares.reduce((sum, s) => sum + s.sharePaise, 0);
    assert.equal(total, 10000);
    assert.equal(formatMoney(3334, 'INR'), '₹33.34');
  });

  it('6. Exact amount split validates exact paise sum and rejects mismatches', () => {
    const valid = splitExactPaise(rupeesToPaise(1500), [
      { memberId: 'aman', sharePaise: rupeesToPaise(700) },
      { memberId: 'riya', sharePaise: rupeesToPaise(500) },
      { memberId: 'karan', sharePaise: rupeesToPaise(300) },
    ]);
    assert.equal(valid.reduce((a, b) => a + b.sharePaise, 0), 150000);

    assert.throws(() => {
      splitExactPaise(rupeesToPaise(1500), [
        { memberId: 'aman', sharePaise: rupeesToPaise(700) },
        { memberId: 'riya', sharePaise: rupeesToPaise(500) },
      ]);
    }, /does not match expense amount/);
  });

  it('7. Fixed advance expenses preserve intended participants and exclude future joiners', () => {
    const { shares } = buildExpenseShares({
      amountPaise: rupeesToPaise(9000),
      expenseDate: '2026-11-29T10:00:00.000Z', // Before trip start!
      splitType: 'equal',
      members: baseMembers.slice(0, 3),
      selectedMemberIds: ['aman', 'riya', 'karan'],
      isFixedAdvance: true,
    });
    assert.equal(shares.length, 3);
    assert.equal(shares.every((s) => s.sharePaise === 300000), true);
  });

  it('8. Circular debts (A -> B -> C -> A) simplify to minimum transactions', () => {
    const trio = baseMembers.slice(0, 3);
    // Aman pays 1000 for Riya; Riya pays 1000 for Karan; Karan pays 1000 for Aman
    const expenses: Expense[] = [
      {
        id: 'c1',
        tripId: 't1',
        title: 'A for B',
        amountPaise: 100000,
        category: 'other',
        expenseDate: '2026-12-01T10:00:00.000Z',
        paidByMemberId: 'aman',
        splitType: 'exact',
        isFixedAdvance: false,
        hasAdminOverride: false,
        shares: [{ memberId: 'riya', sharePaise: 100000 }],
        version: 1,
        createdAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'c2',
        tripId: 't1',
        title: 'B for C',
        amountPaise: 100000,
        category: 'other',
        expenseDate: '2026-12-01T11:00:00.000Z',
        paidByMemberId: 'riya',
        splitType: 'exact',
        isFixedAdvance: false,
        hasAdminOverride: false,
        shares: [{ memberId: 'karan', sharePaise: 100000 }],
        version: 1,
        createdAt: '2026-12-01T11:00:00.000Z',
      },
      {
        id: 'c3',
        tripId: 't1',
        title: 'C for A',
        amountPaise: 100000,
        category: 'other',
        expenseDate: '2026-12-01T12:00:00.000Z',
        paidByMemberId: 'karan',
        splitType: 'exact',
        isFixedAdvance: false,
        hasAdminOverride: false,
        shares: [{ memberId: 'aman', sharePaise: 100000 }],
        version: 1,
        createdAt: '2026-12-01T12:00:00.000Z',
      },
    ];

    const balances = computeMemberBalances(trio, expenses);
    const settlements = computeMinimumSettlements(balances);
    assert.equal(settlements.length, 0);
  });

  it('9. Zero balance produces zero settlement transactions', () => {
    const balances = computeMemberBalances(baseMembers, []);
    const settlements = computeMinimumSettlements(balances);
    assert.deepEqual(settlements, []);
  });

  it('10. Member joining after expenses exist does not alter historical persisted shares', () => {
    const initialMembers = baseMembers.slice(0, 3);
    const { shares } = buildExpenseShares({
      amountPaise: rupeesToPaise(2400),
      expenseDate: '2026-12-02T20:00:00.000Z',
      splitType: 'equal',
      members: initialMembers,
      selectedMemberIds: ['aman', 'riya', 'karan'],
    });
    const historicalExpense: Expense = {
      id: 'hist-1',
      tripId: 't1',
      title: 'Day 2 Dinner',
      amountPaise: rupeesToPaise(2400),
      category: 'food',
      expenseDate: '2026-12-02T20:00:00.000Z',
      paidByMemberId: 'riya',
      splitType: 'equal',
      isFixedAdvance: false,
      hasAdminOverride: false,
      shares,
      version: 1,
      createdAt: '2026-12-02T20:00:00.000Z',
    };

    // Now Neha joins on Day 4
    const balancesAfterJoin = computeMemberBalances(baseMembers, [historicalExpense]);
    const nehaBal = balancesAfterJoin.find((b) => b.memberId === 'neha')!;
    assert.equal(nehaBal.consumedPaise, 0);
    assert.equal(nehaBal.netBalancePaise, 0);
  });

  it('11. Stop insertion between existing stops updates route order and types cleanly', () => {
    const initialStops: TripStop[] = [
      { id: 's1', tripId: 't1', position: 0, name: 'Delhi', stopType: 'origin', travelModeToNext: 'train', version: 1 },
      { id: 's2', tripId: 't1', position: 1, name: 'Jaipur', stopType: 'intermediate', travelModeToNext: 'car', version: 1 },
      { id: 's3', tripId: 't1', position: 2, name: 'Pushkar', stopType: 'intermediate', travelModeToNext: 'bus', version: 1 },
      { id: 's4', tripId: 't1', position: 3, name: 'Udaipur', stopType: 'destination', travelModeToNext: null, version: 1 },
    ];

    const updated = insertStopAt(
      initialStops,
      { id: 's-ajmer', tripId: 't1', name: 'Ajmer', travelModeToNext: 'car' },
      2,
      1
    );

    assert.deepEqual(
      updated.map((s) => ({ name: s.name, pos: s.position, type: s.stopType })),
      [
        { name: 'Delhi', pos: 0, type: 'origin' },
        { name: 'Jaipur', pos: 1, type: 'intermediate' },
        { name: 'Ajmer', pos: 2, type: 'intermediate' },
        { name: 'Pushkar', pos: 3, type: 'intermediate' },
        { name: 'Udaipur', pos: 4, type: 'destination' },
      ]
    );
  });

  it('12. Travel mode modification between two stops saves and validates allowed modes', () => {
    const stops: TripStop[] = [
      { id: 's1', tripId: 't1', position: 0, name: 'Delhi', stopType: 'origin', travelModeToNext: 'train', version: 1 },
      { id: 's2', tripId: 't1', position: 1, name: 'Jaipur', stopType: 'destination', travelModeToNext: null, version: 1 },
    ];

    const updated = updateStopTravelMode(stops, 's1', 'flight', 1);
    assert.equal(updated[0].travelModeToNext, 'flight');
    assert.equal(updated[0].version, 2);

    assert.throws(() => {
      updateStopTravelMode(updated, 's2', 'bus', 1);
    }, /final destination/);
  });

  it('13. Two users editing simultaneously triggers optimistic concurrency protection', () => {
    const stops: TripStop[] = [
      { id: 's1', tripId: 't1', position: 0, name: 'Delhi', stopType: 'origin', travelModeToNext: 'train', version: 1 },
      { id: 's2', tripId: 't1', position: 1, name: 'Jaipur', stopType: 'intermediate', travelModeToNext: 'car', version: 1 },
      { id: 's3', tripId: 't1', position: 2, name: 'Udaipur', stopType: 'destination', travelModeToNext: null, version: 1 },
    ];

    // User A reorders at version 1 -> succeeds (version becomes 2)
    const afterUserA = reorderStops(stops, 1, 2, 1);
    assert.equal(afterUserA[0].version, 2);

    // User B tries to reorder with stale version 1 -> rejected without corruption
    assert.throws(() => {
      reorderStops(afterUserA, 0, 1, 1);
    }, ConcurrencyConflictError);
  });

  it('14. Unauthorized access blocks non-members and admin-only actions for regular members', () => {
    const admin = baseMembers[0];
    const member = baseMembers[1];

    assert.equal(canPerformTripAction(null, 'view_trip'), false);
    assert.equal(canPerformTripAction(member, 'add_expense'), true);
    assert.equal(canPerformTripAction(member, 'close_trip'), false);
    assert.equal(canPerformTripAction(member, 'manage_members'), false);
    assert.equal(canPerformTripAction(member, 'override_expense_participation'), false);
    assert.equal(canPerformTripAction(admin, 'close_trip'), true);
    assert.equal(canPerformTripAction(admin, 'manage_members'), true);
    assert.equal(canPerformTripAction(admin, 'override_expense_participation'), true);
  });

  it('15. Invitation validation enforces active status, expiry, and max uses', () => {
    const validInvite: TripInvitation = {
      id: 'i1',
      tripId: 't1',
      code: 'RAJ2026',
      createdBy: 'u-aman',
      expiresAt: '2026-12-31T00:00:00.000Z',
      maxUses: 5,
      useCount: 2,
      isActive: true,
      createdAt: '2026-12-01T00:00:00.000Z',
    };

    assert.equal(validateInvitation(validInvite, '2026-12-10T00:00:00.000Z').valid, true);
    assert.equal(validateInvitation({ ...validInvite, isActive: false }, '2026-12-10T00:00:00.000Z').valid, false);
    assert.equal(validateInvitation(validInvite, '2027-01-01T00:00:00.000Z').valid, false);
    assert.equal(validateInvitation({ ...validInvite, useCount: 5 }, '2026-12-10T00:00:00.000Z').valid, false);
  });

  it('End-to-End Rajasthan Trip Demo verifies exact PDF math, analytics, settlement, and UPI link', () => {
    const demo = createDemoRajasthanTrip();
    const analytics = computeTripAnalytics({
      members: demo.members,
      expenses: demo.expenses,
      budgets: demo.budgets,
      overallBudgetPaise: demo.trip.overallBudgetPaise,
    });

    assert.equal(analytics.totalSpentPaise, rupeesToPaise(12600));
    const balMap = new Map(analytics.memberBreakdown.map((b) => [b.displayName, b]));

    assert.equal(balMap.get('Aman')!.netBalancePaise, rupeesToPaise(4900));
    assert.equal(balMap.get('Riya')!.netBalancePaise, -rupeesToPaise(1700));
    assert.equal(balMap.get('Karan')!.netBalancePaise, -rupeesToPaise(2900));
    assert.equal(balMap.get('Neha')!.consumedPaise, rupeesToPaise(300));
    assert.equal(balMap.get('Neha')!.netBalancePaise, -rupeesToPaise(300));

    const settlements = computeMinimumSettlements(analytics.memberBreakdown);
    assert.equal(settlements.length, 3);
    assert.deepEqual(
      settlements.map((s) => `${s.fromName}->${s.toName}:${s.amountPaise}`),
      [
        'Karan->Aman:290000',
        'Riya->Aman:170000',
        'Neha->Aman:30000',
      ]
    );

    const upi = buildUpiDeepLink({
      upiId: 'aman.tripsplit@okaxis',
      payeeName: 'Aman',
      amountPaise: 290000,
      note: 'Rajasthan Trip Settlement',
    });
    assert.ok(upi.startsWith('upi://pay?'));
    assert.ok(upi.includes('am=2900.00'));
  });
});

describe('City geocoding', () => {
  it('resolves popular cities offline without calling Nominatim', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    assert.deepEqual(await geocodeCity('Patna'), {
      latitude: 25.5941,
      longitude: 85.1376,
    });
    assert.equal(fetchMock.mock.calls.length, 0);
  });

  it('uses Nominatim for unknown cities and caches successful results', async () => {
    const storedValues = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storedValues.get(key) ?? null,
      setItem: (key: string, value: string) => storedValues.set(key, value),
    });
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify([{ lat: '27.1767', lon: '78.0081' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    const city = `Cache Test ${Date.now()}`;

    assert.deepEqual(await geocodeCity(city), {
      latitude: 27.1767,
      longitude: 78.0081,
    });
    assert.deepEqual(await geocodeCity(`  ${city.toUpperCase()}  `), {
      latitude: 27.1767,
      longitude: 78.0081,
    });
    assert.equal(fetchMock.mock.calls.length, 1);
    assert.deepEqual(
      JSON.parse(storedValues.get('tripsplit_geocoding_cache_v1') ?? '{}')[city.toLowerCase()],
      { latitude: 27.1767, longitude: 78.0081 }
    );
  });

  it('returns null when the geocoding request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network unavailable')));
    assert.equal(await geocodeCity(`Offline Test ${Date.now()}`), null);
  });
});
