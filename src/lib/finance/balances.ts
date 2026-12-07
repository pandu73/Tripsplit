import type {
  CategoryBudget,
  Expense,
  ExpenseCategory,
  SettlementRecord,
  TripMember,
} from '@/types/domain';
import { assertSafePaise } from './money';

export interface MemberBalance {
  memberId: string;
  displayName: string;
  role: TripMember['role'];
  status: TripMember['status'];
  upiId?: string | null;
  paidPaise: number;
  consumedPaise: number;
  settledOutPaise: number;
  settledInPaise: number;
  /**
   * Net balance BEFORE recorded settlements: paidPaise - consumedPaise.
   * Positive => creditor (is owed money). Negative => debtor (owes money).
   */
  rawNetBalancePaise: number;
  /**
   * Live remaining net balance AFTER confirmed settlements:
   * (paidPaise + settledOutPaise) - (consumedPaise + settledInPaise).
   */
  netBalancePaise: number;
}

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  totalPaise: number;
  percentage: number;
  count: number;
  budgetLimitPaise?: number;
  budgetStatus?: 'ok' | 'warning' | 'exceeded';
}

export interface DailySpendItem {
  date: string; // YYYY-MM-DD
  totalPaise: number;
  cumulativePaise: number;
  expenseCount: number;
}

export interface TripAnalytics {
  totalSpentPaise: number;
  expenseCount: number;
  perPersonAveragePaise: number;
  categoryBreakdown: CategoryBreakdownItem[];
  dailyTrend: DailySpendItem[];
  memberBreakdown: MemberBalance[];
  overallBudgetStatus: {
    limitPaise: number | null;
    usedPercent: number | null;
    status: 'none' | 'ok' | 'warning' | 'exceeded';
  };
}

/**
 * Computes exact paid, consumed, and net balances for every trip member in integer paise.
 * Uses persisted `expense.shares` exclusively (never silently recalculates historical expenses).
 * If a payer is part of their own split, paidPaise includes the full outlay and consumedPaise
 * includes their own share, so their own share cancels out cleanly in netBalancePaise.
 */
export function computeMemberBalances(
  members: TripMember[],
  expenses: Expense[],
  settlements: SettlementRecord[] = []
): MemberBalance[] {
  const paidMap = new Map<string, number>();
  const consumedMap = new Map<string, number>();
  const settledOutMap = new Map<string, number>();
  const settledInMap = new Map<string, number>();

  for (const m of members) {
    paidMap.set(m.id, 0);
    consumedMap.set(m.id, 0);
    settledOutMap.set(m.id, 0);
    settledInMap.set(m.id, 0);
  }

  for (const exp of expenses) {
    assertSafePaise(exp.amountPaise, `expense(${exp.id}).amountPaise`);
    const sharesSum = exp.shares.reduce((acc, s) => acc + s.sharePaise, 0);
    if (sharesSum !== exp.amountPaise) {
      throw new Error(
        `Expense "${exp.title}" (${exp.id}) has corrupted shares: sum=${sharesSum}, amount=${exp.amountPaise}`
      );
    }

    paidMap.set(exp.paidByMemberId, (paidMap.get(exp.paidByMemberId) ?? 0) + exp.amountPaise);

    for (const share of exp.shares) {
      assertSafePaise(share.sharePaise, `share(${exp.id},${share.memberId})`);
      consumedMap.set(share.memberId, (consumedMap.get(share.memberId) ?? 0) + share.sharePaise);
    }
  }

  for (const st of settlements) {
    if (st.status !== 'confirmed') continue;
    assertSafePaise(st.amountPaise, `settlement(${st.id}).amountPaise`);
    settledOutMap.set(st.fromMemberId, (settledOutMap.get(st.fromMemberId) ?? 0) + st.amountPaise);
    settledInMap.set(st.toMemberId, (settledInMap.get(st.toMemberId) ?? 0) + st.amountPaise);
  }

  const balances: MemberBalance[] = members.map((m) => {
    const paidPaise = paidMap.get(m.id) ?? 0;
    const consumedPaise = consumedMap.get(m.id) ?? 0;
    const settledOutPaise = settledOutMap.get(m.id) ?? 0;
    const settledInPaise = settledInMap.get(m.id) ?? 0;
    const rawNetBalancePaise = paidPaise - consumedPaise;
    const netBalancePaise = paidPaise + settledOutPaise - (consumedPaise + settledInPaise);

    return {
      memberId: m.id,
      displayName: m.displayName,
      role: m.role,
      status: m.status,
      upiId: m.upiId,
      paidPaise,
      consumedPaise,
      settledOutPaise,
      settledInPaise,
      rawNetBalancePaise,
      netBalancePaise,
    };
  });

  // Conservation of money invariant: sum of all net balances must be strictly 0
  const totalNet = balances.reduce((acc, b) => acc + b.netBalancePaise, 0);
  if (totalNet !== 0) {
    throw new Error(`Balance conservation invariant violated: net sum = ${totalNet} paise`);
  }

  return balances;
}

const ALL_CATEGORIES: ExpenseCategory[] = [
  'stay',
  'food',
  'transport',
  'activities',
  'shopping',
  'other',
];

export function computeTripAnalytics(params: {
  members: TripMember[];
  expenses: Expense[];
  settlements?: SettlementRecord[];
  budgets?: CategoryBudget[];
  overallBudgetPaise?: number | null;
}): TripAnalytics {
  const {
    members,
    expenses,
    settlements = [],
    budgets = [],
    overallBudgetPaise = null,
  } = params;

  const memberBreakdown = computeMemberBalances(members, expenses, settlements);
  const totalSpentPaise = expenses.reduce((acc, e) => acc + e.amountPaise, 0);
  const perPersonAveragePaise =
    members.length > 0 ? Math.round(totalSpentPaise / members.length) : 0;

  const budgetMap = new Map(budgets.map((b) => [b.category, b.limitPaise]));

  // Category breakdown
  const catTotals = new Map<ExpenseCategory, { total: number; count: number }>();
  for (const c of ALL_CATEGORIES) {
    catTotals.set(c, { total: 0, count: 0 });
  }
  for (const exp of expenses) {
    const cur = catTotals.get(exp.category) ?? { total: 0, count: 0 };
    cur.total += exp.amountPaise;
    cur.count += 1;
    catTotals.set(exp.category, cur);
  }

  const categoryBreakdown: CategoryBreakdownItem[] = ALL_CATEGORIES.map((category) => {
    const entry = catTotals.get(category)!;
    const percentage =
      totalSpentPaise > 0 ? Math.round((entry.total / totalSpentPaise) * 1000) / 10 : 0;
    const limitPaise = budgetMap.get(category);
    let budgetStatus: CategoryBreakdownItem['budgetStatus'];
    if (limitPaise !== undefined && limitPaise > 0) {
      const ratio = entry.total / limitPaise;
      budgetStatus = ratio > 1 ? 'exceeded' : ratio >= 0.8 ? 'warning' : 'ok';
    }
    return {
      category,
      totalPaise: entry.total,
      percentage,
      count: entry.count,
      budgetLimitPaise: limitPaise,
      budgetStatus,
    };
  }).filter((item) => item.totalPaise > 0 || item.budgetLimitPaise !== undefined);

  // Day-wise spending trend
  const dayMap = new Map<string, { total: number; count: number }>();
  for (const exp of expenses) {
    const dayKey = exp.expenseDate.slice(0, 10);
    const cur = dayMap.get(dayKey) ?? { total: 0, count: 0 };
    cur.total += exp.amountPaise;
    cur.count += 1;
    dayMap.set(dayKey, cur);
  }

  const sortedDays = Array.from(dayMap.keys()).sort();
  let running = 0;
  const dailyTrend: DailySpendItem[] = sortedDays.map((date) => {
    const entry = dayMap.get(date)!;
    running += entry.total;
    return {
      date,
      totalPaise: entry.total,
      cumulativePaise: running,
      expenseCount: entry.count,
    };
  });

  // Overall budget status
  let overallStatus: TripAnalytics['overallBudgetStatus'] = {
    limitPaise: overallBudgetPaise,
    usedPercent: null,
    status: 'none',
  };
  if (overallBudgetPaise && overallBudgetPaise > 0) {
    const usedPercent = Math.round((totalSpentPaise / overallBudgetPaise) * 1000) / 10;
    overallStatus = {
      limitPaise: overallBudgetPaise,
      usedPercent,
      status: usedPercent > 100 ? 'exceeded' : usedPercent >= 80 ? 'warning' : 'ok',
    };
  }

  return {
    totalSpentPaise,
    expenseCount: expenses.length,
    perPersonAveragePaise,
    categoryBreakdown,
    dailyTrend,
    memberBreakdown,
    overallBudgetStatus: overallStatus,
  };
}
