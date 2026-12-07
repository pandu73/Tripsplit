import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type {
  ExpenseCategory,
  ExpenseShare,
  MemberRole,
  SplitType,
  TripBundle,
} from '@/types/domain';
import {
  formatMoney,
  isMemberEligibleForExpense,
  rupeesToPaise,
  splitEqualPaise,
} from '@/lib/finance';
import { Badge, Button, Input, Modal, Select } from '@/components/ui/primitives';

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  bundle: TripBundle;
  actorRole: MemberRole;
  onSubmit: (payload: {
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
  }) => Promise<void>;
}

export function ExpenseModal({
  open,
  onClose,
  bundle,
  actorRole,
  onSubmit,
}: ExpenseModalProps) {
  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [expenseDate, setExpenseDate] = useState(() =>
    new Date().toISOString().slice(0, 16)
  );
  const [paidByMemberId, setPaidByMemberId] = useState(
    bundle.members[0]?.id ?? ''
  );
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [isFixedAdvance, setIsFixedAdvance] = useState(false);
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exactInputs, setExactInputs] = useState<Record<string, string>>({});
  const [allowAdminOverride, setAllowAdminOverride] = useState(false);
  const [overrideNote, setOverrideNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isoExpenseDate = useMemo(() => {
    const parsed = new Date(expenseDate);
    return Number.isNaN(parsed.getTime())
      ? new Date().toISOString()
      : parsed.toISOString();
  }, [expenseDate]);

  // Auto-select eligible members whenever expense date changes
  useEffect(() => {
    if (!open) return;
    const eligible = bundle.members
      .filter((m) => isFixedAdvance || isMemberEligibleForExpense(m, isoExpenseDate))
      .map((m) => m.id);
    setSelectedIds(eligible);
    if (!paidByMemberId && bundle.members[0]) {
      setPaidByMemberId(bundle.members[0].id);
    }
  }, [open, isoExpenseDate, isFixedAdvance, bundle.members]);

  const parsedAmountPaise = useMemo(() => {
    try {
      const p = rupeesToPaise(amountStr || '0');
      return p > 0 ? p : 0;
    } catch {
      return 0;
    }
  }, [amountStr]);

  const equalPreview = useMemo(() => {
    if (splitType !== 'equal' || parsedAmountPaise <= 0 || selectedIds.length === 0) {
      return new Map<string, number>();
    }
    try {
      const shares = splitEqualPaise(parsedAmountPaise, selectedIds);
      return new Map(shares.map((s) => [s.memberId, s.sharePaise]));
    } catch {
      return new Map<string, number>();
    }
  }, [splitType, parsedAmountPaise, selectedIds]);

  const exactSumPaise = useMemo(() => {
    let total = 0;
    for (const id of selectedIds) {
      try {
        total += rupeesToPaise(exactInputs[id] || '0');
      } catch {
        // ignore partial typing
      }
    }
    return total;
  }, [selectedIds, exactInputs]);

  const hasIneligibleSelected = useMemo(() => {
    if (isFixedAdvance) return false;
    return selectedIds.some((id) => {
      const m = bundle.members.find((x) => x.id === id);
      return m ? !isMemberEligibleForExpense(m, isoExpenseDate) : false;
    });
  }, [selectedIds, bundle.members, isoExpenseDate, isFixedAdvance]);

  const toggleMember = (id: string, eligible: boolean) => {
    if (!eligible && !isFixedAdvance && actorRole !== 'admin') return;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Please enter an expense title.');
      return;
    }
    if (parsedAmountPaise <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one participant.');
      return;
    }

    let exactShares: ExpenseShare[] | undefined;
    if (splitType === 'exact') {
      try {
        exactShares = selectedIds.map((memberId) => ({
          memberId,
          sharePaise: rupeesToPaise(exactInputs[memberId] || '0'),
        }));
      } catch {
        setError('Invalid exact amount entered for one or more participants.');
        return;
      }
      if (exactSumPaise !== parsedAmountPaise) {
        setError(
          `Exact shares (${formatMoney(exactSumPaise, bundle.trip.baseCurrency)}) must equal total (${formatMoney(parsedAmountPaise, bundle.trip.baseCurrency)}).`
        );
        return;
      }
    }

    if (hasIneligibleSelected && (!allowAdminOverride || actorRole !== 'admin')) {
      setError(
        'Selected participants include a late joiner or departed member. Enable Admin Override to proceed.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        amountPaise: parsedAmountPaise,
        category,
        expenseDate: isoExpenseDate,
        paidByMemberId,
        splitType,
        selectedMemberIds: selectedIds,
        exactShares,
        isFixedAdvance,
        description: description.trim() || undefined,
        allowAdminOverride,
        overrideNote: overrideNote.trim() || undefined,
      });
      setTitle('');
      setAmountStr('');
      setDescription('');
      setAllowAdminOverride(false);
      setOverrideNote('');
      onClose();
    } catch (err: any) {
      setError(err?.message ?? 'Failed to save expense');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Shared Expense"
      subtitle="Participation-aware integer paise splitting"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-500 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Expense Title *
          </label>
          <Input
            required
            placeholder="e.g. Dinner in Jaipur"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Amount ({bundle.trip.baseCurrency}) *
            </label>
            <Input
              required
              type="number"
              step="0.01"
              min="0.01"
              placeholder="2400"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Category
            </label>
            <Select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            >
              <option value="stay">Stay</option>
              <option value="food">Food</option>
              <option value="transport">Transport</option>
              <option value="activities">Activities</option>
              <option value="shopping">Shopping</option>
              <option value="other">Other</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Expense Date & Time *
            </label>
            <Input
              type="datetime-local"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Paid By *
            </label>
            <Select
              value={paidByMemberId}
              onChange={(e) => setPaidByMemberId(e.target.value)}
            >
              {bundle.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName} {m.role === 'admin' ? '(Admin)' : ''}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={isFixedAdvance}
            onChange={(e) => setIsFixedAdvance(e.target.checked)}
            className="h-4 w-4 rounded accent-indigo-600"
          />
          <div>
            <p className="text-xs font-medium text-slate-900 dark:text-white">
              Fixed / Advance Booking Expense
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Hotel, cab, or ticket booked up front — future joiners will never be auto-charged.
            </p>
          </div>
        </label>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Split Type
            </label>
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSplitType('equal')}
                className={`px-3 py-1 rounded-lg font-medium transition ${
                  splitType === 'equal'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Equal Split
              </button>
              <button
                type="button"
                onClick={() => setSplitType('exact')}
                className={`px-3 py-1 rounded-lg font-medium transition ${
                  splitType === 'exact'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Exact Amounts
              </button>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            {bundle.members.map((m) => {
              const eligible = isFixedAdvance || isMemberEligibleForExpense(m, isoExpenseDate);
              const checked = selectedIds.includes(m.id);
              const disabled = !eligible && actorRole !== 'admin';

              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 py-1"
                >
                  <label
                    className={`flex items-center gap-2.5 text-sm ${
                      disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={disabled}
                      checked={checked}
                      onChange={() => toggleMember(m.id, eligible)}
                      className="h-4 w-4 rounded accent-indigo-600"
                    />
                    <span className="font-medium text-slate-900 dark:text-white">
                      {m.displayName}
                    </span>
                    {!eligible && (
                      <Badge variant="amber">
                        {m.leftAt ? 'Departed' : 'Joined Later'}
                      </Badge>
                    )}
                  </label>

                  {checked && splitType === 'equal' && (
                    <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {formatMoney(equalPreview.get(m.id) ?? 0, bundle.trip.baseCurrency)}
                    </span>
                  )}

                  {checked && splitType === 'exact' && (
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      className="w-28 h-8 text-right font-mono text-xs"
                      value={exactInputs[m.id] ?? ''}
                      onChange={(e) =>
                        setExactInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                    />
                  )}
                </div>
              );
            })}

            {splitType === 'exact' && parsedAmountPaise > 0 && (
              <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 pt-2 mt-2 text-xs">
                <span className="text-slate-500">Exact Split Total</span>
                <span
                  className={`font-mono font-semibold flex items-center gap-1 ${
                    exactSumPaise === parsedAmountPaise
                      ? 'text-emerald-500'
                      : 'text-rose-500'
                  }`}
                >
                  {exactSumPaise === parsedAmountPaise && (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {formatMoney(exactSumPaise, bundle.trip.baseCurrency)} /{' '}
                  {formatMoney(parsedAmountPaise, bundle.trip.baseCurrency)}
                </span>
              </div>
            )}
          </div>
        </div>

        {hasIneligibleSelected && actorRole === 'admin' && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-300 cursor-pointer">
              <input
                type="checkbox"
                checked={allowAdminOverride}
                onChange={(e) => setAllowAdminOverride(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
              <ShieldAlert className="h-4 w-4" />
              Confirm Audited Admin Participation Override
            </label>
            <Input
              placeholder="Reason for overriding eligibility (saved to audit trail)"
              value={overrideNote}
              onChange={(e) => setOverrideNote(e.target.value)}
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Notes (optional)
          </label>
          <Input
            placeholder="Receipt note or context..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving...' : 'Save Expense'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
