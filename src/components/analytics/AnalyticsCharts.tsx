import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import type { CurrencyCode } from '@/types/domain';
import { formatMoney, paiseToRupees, type TripAnalytics } from '@/lib/finance';
import { Badge, Card, EmptyState } from '@/components/ui/primitives';

const CATEGORY_COLORS: Record<string, string> = {
  stay: '#4F46E5',
  food: '#F97316',
  transport: '#3B82F6',
  activities: '#10B981',
  shopping: '#EC4899',
  other: '#64748B',
};

interface AnalyticsChartsProps {
  analytics: TripAnalytics;
  currency: CurrencyCode;
}

export function AnalyticsCharts({ analytics, currency }: AnalyticsChartsProps) {
  if (analytics.expenseCount === 0) {
    return (
      <EmptyState
        icon={<TrendingUp className="h-6 w-6" />}
        title="No spending analytics yet"
        description="Add your first trip expense to unlock category breakdowns, day-wise spending trends, and paid vs. consumed charts."
      />
    );
  }

  const categoryData = analytics.categoryBreakdown
    .filter((c) => c.totalPaise > 0)
    .map((c) => ({
      name: c.category.charAt(0).toUpperCase() + c.category.slice(1),
      key: c.category,
      value: paiseToRupees(c.totalPaise),
      percentage: c.percentage,
    }));

  const dailyData = analytics.dailyTrend.map((d) => ({
    date: d.date.slice(5),
    spent: paiseToRupees(d.totalPaise),
    cumulative: paiseToRupees(d.cumulativePaise),
  }));

  const memberData = analytics.memberBreakdown.map((m) => ({
    name: m.displayName,
    Paid: paiseToRupees(m.paidPaise),
    Consumed: paiseToRupees(m.consumedPaise),
  }));

  return (
    <div className="space-y-6">
      {/* Trip Budget Intelligence */}
      {analytics.overallBudgetStatus.limitPaise != null && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Trip Budget Intelligence
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time budget progress across overall and category caps
              </p>
            </div>
            <Badge
              variant={
                analytics.overallBudgetStatus.status === 'exceeded'
                  ? 'rose'
                  : analytics.overallBudgetStatus.status === 'warning'
                  ? 'amber'
                  : 'emerald'
              }
            >
              {analytics.overallBudgetStatus.usedPercent}% of{' '}
              {formatMoney(analytics.overallBudgetStatus.limitPaise, currency)} used
            </Badge>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${
                analytics.overallBudgetStatus.status === 'exceeded'
                  ? 'bg-rose-500'
                  : analytics.overallBudgetStatus.status === 'warning'
                  ? 'bg-orange-500'
                  : 'bg-indigo-500'
              }`}
              style={{
                width: `${Math.min(100, analytics.overallBudgetStatus.usedPercent ?? 0)}%`,
              }}
            />
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {analytics.categoryBreakdown
              .filter((c) => c.budgetLimitPaise != null && c.budgetLimitPaise > 0)
              .map((cat) => {
                const pct = Math.round((cat.totalPaise / cat.budgetLimitPaise!) * 100);
                return (
                  <div
                    key={cat.category}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] p-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="capitalize font-medium text-slate-800 dark:text-slate-200">
                        {cat.category}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {pct}%
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {formatMoney(cat.totalPaise, currency)} /{' '}
                      {formatMoney(cat.budgetLimitPaise!, currency)}
                    </p>
                    {cat.budgetStatus === 'exceeded' && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-500">
                        <AlertTriangle className="h-3 w-3" /> Over budget
                      </p>
                    )}
                  </div>
                );
              })}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Category Breakdown */}
        <Card className="p-5">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            Category-Wise Breakdown
          </h4>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={88}
                  paddingAngle={3}
                >
                  {categoryData.map((entry) => (
                    <Cell
                      key={entry.key}
                      fill={CATEGORY_COLORS[entry.key] ?? '#64748B'}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number) =>
                    formatMoney(Math.round(value * 100), currency)
                  }
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Day-wise Spending Trend */}
        <Card className="p-5">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            Day-Wise Spending Trend
          </h4>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyData}>
                <defs>
                  <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#4F46E5" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" opacity={0.35} />
                <XAxis dataKey="date" stroke="#94A3B8" fontSize={12} />
                <YAxis stroke="#94A3B8" fontSize={12} />
                <Tooltip
                  formatter={(value: number) =>
                    formatMoney(Math.round(value * 100), currency)
                  }
                />
                <Area
                  type="monotone"
                  dataKey="spent"
                  name="Daily Spend"
                  stroke="#4F46E5"
                  strokeWidth={2.5}
                  fill="url(#spendGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Paid vs Consumed */}
      <Card className="p-5">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
          Paid vs. Actual Consumed Spend per Member
        </h4>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={memberData} barGap={6}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" opacity={0.35} />
              <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
              <YAxis stroke="#94A3B8" fontSize={12} />
              <Tooltip
                formatter={(value: number) =>
                  formatMoney(Math.round(value * 100), currency)
                }
              />
              <Legend />
              <Bar dataKey="Paid" fill="#3B82F6" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Consumed" fill="#F97316" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
