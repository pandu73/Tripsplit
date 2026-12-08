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
  splitEqualPaise,
  tryRupeesToPaise,
} from '@/lib/finance';
import { getErrorMessage } from '@/lib/errors';
import { isExpenseCategory } from '@/lib/domainGuards';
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
  }, [open, isoExpenseDate, isFixedAdvance, bundle.members]);

  useEffect(() => {
    const firstMember = bundle.members[0];
    if (open && !paidByMemberId && firstMember) {
      setPaidByMemberId(firstMember.id);
    }
  }, [open, paidByMemberId, bundle.members]);

  const parsedAmountPaise = useMemo(() => {
    const paise = tryRupeesToPaise(amountStr || '0');
    return paise !== null && paise > 0 ? paise : 0;
  }, [amountStr]);

  const equalPreview = useMemo(() => {
    if (splitType !== 'equal' || parsedAmountPaise <= 0 || selectedIds.length === 0) {
      return new Map<string, number>();
    }
    const shares = splitEqualPaise(parsedAmountPaise, selectedIds);
    return new Map(shares.map((s) => [s.memberId, s.sharePaise]));
  }, [splitType, parsedAmountPaise, selectedIds]);

  const exactSumPaise = useMemo(() => {
    let total = 0;
    for (const id of selectedIds) {
      total += tryRupeesToPaise(exactInputs[id] || '0') ?? 0;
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
      exactShares = [];
      for (const memberId of selectedIds) {
        const sharePaise = tryRupeesToPaise(exactInputs[memberId] || '0');
        if (sharePaise === null) {
          setError('Invalid exact amount entered for one or more participants.');
          return;
        }
        exactShares.push({ memberId, sharePaise });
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
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to save expense'));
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
          <div className="flex items-start gap-2 rounded-xl border border-error/30 bg-error/10 p-3 text-xs text-error">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label htmlFor="expense-title" className="block text-xs font-medium text-text-secondary mb-1">
            Expense Title *
          </label>
          <Input
            id="expense-title"
            required
            placeholder="e.g. Dinner in Jaipur"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="expense-amount" className="block text-xs font-medium text-text-secondary mb-1">
              Amount ({bundle.trip.baseCurrency}) *
            </label>
            <Input
              id="expense-amount"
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
            <label htmlFor="expense-category" className="block text-xs font-medium text-text-secondary mb-1">
              Category
            </label>
            <Select
              id="expense-category"
              value={category}
              onChange={(e) => {
                if (isExpenseCategory(e.target.value)) setCategory(e.target.value);
              }}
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
            <label htmlFor="expense-date" className="block text-xs font-medium text-text-secondary mb-1">
              Expense Date & Time *
            </label>
            <Input
              id="expense-date"
              type="datetime-local"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="expense-payer" className="block text-xs font-medium text-text-secondary mb-1">
              Paid By *
            </label>
            <Select
              id="expense-payer"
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

        <label htmlFor="fixed-advance-expense" aria-label="Fixed / Advance Booking Expense" className="flex items-center gap-2.5 rounded-xl border border-separator bg-surface-secondary px-3.5 py-2.5 cursor-pointer">
          <input
            id="fixed-advance-expense"
            type="checkbox"
            checked={isFixedAdvance}
            onChange={(e) => setIsFixedAdvance(e.target.checked)}
            className="h-4 w-4 rounded accent-primary"
          />
          <span>
            <span className="block text-xs font-medium text-text-primary">
              Fixed / Advance Booking Expense
            </span>
            <span className="block text-[11px] text-text-secondary">
              Hotel, cab, or ticket booked up front — future joiners will never be auto-charged.
            </span>
          </span>
        </label>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span id="expense-split-type-label" className="text-xs font-medium text-text-secondary">
              Split Type
            </span>
            <div role="group" aria-labelledby="expense-split-type-label" className="inline-flex rounded-xl bg-surface-secondary p-0.5 text-xs">
              <button
                type="button"
                aria-pressed={splitType === 'equal'}
                onClick={() => setSplitType('equal')}
                className={`px-3 py-1 rounded-lg font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                  splitType === 'equal'
                    ? 'bg-primary text-on-primary'
                    : 'text-text-secondary'
                }`}
              >
                Equal Split
              </button>
              <button
                type="button"
                aria-pressed={splitType === 'exact'}
                onClick={() => setSplitType('exact')}
                className={`px-3 py-1 rounded-lg font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                  splitType === 'exact'
                    ? 'bg-primary text-on-primary'
                    : 'text-text-secondary'
                }`}
              >
                Exact Amounts
              </button>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-separator p-3">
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
                    htmlFor={`expense-member-${m.id}`}
                    className={`flex items-center gap-2.5 text-sm ${
                      disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      id={`expense-member-${m.id}`}
                      type="checkbox"
                      disabled={disabled}
                      checked={checked}
                      onChange={() => toggleMember(m.id, eligible)}
                      className="h-4 w-4 rounded accent-primary"
                    />
                    <span className="font-medium text-text-primary">
                      {m.displayName}
                    </span>
                    {!eligible && (
                      <Badge variant="warning">
                        {m.leftAt ? 'Departed' : 'Joined Later'}
                      </Badge>
                    )}
                  </label>

                  {checked && splitType === 'equal' && (
                    <span className="font-mono text-xs font-semibold text-text-primary">
                      {formatMoney(equalPreview.get(m.id) ?? 0, bundle.trip.baseCurrency)}
                    </span>
                  )}

                  {checked && splitType === 'exact' && (
                    <Input
                      aria-label={`Exact amount for ${m.displayName}`}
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
              <div className="flex items-center justify-between border-t border-separator pt-2 mt-2 text-xs">
                <span className="text-text-secondary">Exact Split Total</span>
                <span
                  className={`font-mono font-semibold flex items-center gap-1 ${
                    exactSumPaise === parsedAmountPaise
                      ? 'text-success'
                      : 'text-error'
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
          <div className="rounded-xl border border-warning/30 bg-warning/10 p-3 space-y-2">
            <label htmlFor="admin-participation-override" className="flex items-center gap-2 text-xs font-semibold text-warning cursor-pointer">
              <input
                id="admin-participation-override"
                type="checkbox"
                checked={allowAdminOverride}
                onChange={(e) => setAllowAdminOverride(e.target.checked)}
                className="h-4 w-4 accent-warning"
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
          <label htmlFor="expense-notes" className="block text-xs font-medium text-text-secondary mb-1">
            Notes (optional)
          </label>
          <Input
            id="expense-notes"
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
