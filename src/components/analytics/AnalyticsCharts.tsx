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
  stay: 'var(--chart-1)',
  food: 'var(--chart-2)',
  transport: 'var(--chart-3)',
  activities: 'var(--chart-4)',
  shopping: 'var(--chart-5)',
  other: 'var(--chart-6)',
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
              <h4 className="text-sm font-semibold text-text-primary">
                Trip Budget Intelligence
              </h4>
              <p className="text-xs text-text-secondary">
                Real-time budget progress across overall and category caps
              </p>
            </div>
            <Badge
              variant={
                analytics.overallBudgetStatus.status === 'exceeded'
                  ? 'error'
                  : analytics.overallBudgetStatus.status === 'warning'
                  ? 'warning'
                  : 'success'
              }
            >
              {analytics.overallBudgetStatus.usedPercent}% of{' '}
              {formatMoney(analytics.overallBudgetStatus.limitPaise, currency)} used
            </Badge>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-secondary">
            <div
              className={`h-full rounded-full transition-all ${
                analytics.overallBudgetStatus.status === 'exceeded'
                  ? 'bg-error'
                  : analytics.overallBudgetStatus.status === 'warning'
                  ? 'bg-warning'
                  : 'bg-text-primary'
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
                const budgetLimitPaise = cat.budgetLimitPaise;
                if (budgetLimitPaise == null || budgetLimitPaise <= 0) return null;
                const pct = Math.round((cat.totalPaise / budgetLimitPaise) * 100);
                return (
                  <div
                    key={cat.category}
                    className="rounded-xl border border-separator bg-surface-secondary p-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="capitalize font-medium text-text-primary">
                        {cat.category}
                      </span>
                      <span className="font-mono text-[11px] text-text-secondary">
                        {pct}%
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-text-secondary">
                      {formatMoney(cat.totalPaise, currency)} /{' '}
                      {formatMoney(budgetLimitPaise, currency)}
                    </p>
                    {cat.budgetStatus === 'exceeded' && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-error">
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
          <h4 className="text-sm font-semibold text-text-primary mb-4">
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
                      fill={CATEGORY_COLORS[entry.key] ?? 'var(--chart-6)'}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number) =>
                    formatMoney(Math.round(value * 100), currency)
                  }
                  contentStyle={{
                    backgroundColor: 'rgb(var(--color-surface))',
                    border: '1px solid var(--color-separator)',
                    borderRadius: 12,
                    color: 'rgb(var(--color-text-primary))',
                  }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Day-wise Spending Trend */}
        <Card className="p-5">
          <h4 className="text-sm font-semibold text-text-primary mb-4">
            Day-Wise Spending Trend
          </h4>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--color-separator)"
                />
                <XAxis
                  dataKey="date"
                  stroke="rgb(var(--color-text-secondary))"
                  fontSize={12}
                />
                <YAxis
                  stroke="rgb(var(--color-text-secondary))"
                  fontSize={12}
                />
                <Tooltip
                  formatter={(value: number) =>
                    formatMoney(Math.round(value * 100), currency)
                  }
                  contentStyle={{
                    backgroundColor: 'rgb(var(--color-surface))',
                    border: '1px solid var(--color-separator)',
                    borderRadius: 12,
                    color: 'rgb(var(--color-text-primary))',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="spent"
                  name="Daily Spend"
                  stroke="var(--chart-1)"
                  strokeWidth={2.5}
                  fill="var(--chart-1)"
                  fillOpacity={0.12}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Paid vs Consumed */}
      <Card className="p-5">
        <h4 className="text-sm font-semibold text-text-primary mb-4">
          Paid vs. Actual Consumed Spend per Member
        </h4>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={memberData} barGap={6}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--color-separator)"
              />
              <XAxis
                dataKey="name"
                stroke="rgb(var(--color-text-secondary))"
                fontSize={12}
              />
              <YAxis
                stroke="rgb(var(--color-text-secondary))"
                fontSize={12}
              />
              <Tooltip
                formatter={(value: number) =>
                  formatMoney(Math.round(value * 100), currency)
                }
                contentStyle={{
                  backgroundColor: 'rgb(var(--color-surface))',
                  border: '1px solid var(--color-separator)',
                  borderRadius: 12,
                  color: 'rgb(var(--color-text-primary))',
                }}
              />
              <Legend />
              <Bar dataKey="Paid" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
              <Bar
                dataKey="Consumed"
                fill="var(--chart-2)"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
