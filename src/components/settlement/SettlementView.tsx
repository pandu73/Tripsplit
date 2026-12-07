import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Scale,
} from 'lucide-react';
import type { CurrencyCode, SettlementRecord } from '@/types/domain';
import {
  buildUpiDeepLink,
  formatMoney,
  type MemberBalance,
  type SettlementInstruction,
} from '@/lib/finance';
import { Badge, Button, Card, EmptyState, Modal, Input } from '@/components/ui/primitives';

interface SettlementViewProps {
  tripName: string;
  currency: CurrencyCode;
  balances: MemberBalance[];
  instructions: SettlementInstruction[];
  history: SettlementRecord[];
  onConfirmPayment: (
    inst: SettlementInstruction,
    referenceNote: string
  ) => Promise<void>;
}

export function SettlementView({
  tripName,
  currency,
  balances,
  instructions,
  history,
  onConfirmPayment,
}: SettlementViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<SettlementInstruction | null>(null);
  const [refNote, setRefNote] = useState('');
  const [saving, setSaving] = useState(false);

  const memberName = (id: string) =>
    balances.find((b) => b.memberId === id)?.displayName ?? 'Member';

  const copyInstruction = (inst: SettlementInstruction) => {
    const key = `${inst.fromMemberId}-${inst.toMemberId}`;
    const text = `TripSplit Settlement (${tripName}): ${inst.fromName} pays ${inst.toName} ${formatMoney(inst.amountPaise, currency)}${inst.toUpiId ? ` via UPI (${inst.toUpiId})` : ''}.`;
    navigator.clipboard?.writeText(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleConfirm = async () => {
    if (!confirming) return;
    setSaving(true);
    try {
      await onConfirmPayment(confirming, refNote.trim());
      setConfirming(null);
      setRefNote('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Balances Table */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Member Ledger & Net Balances
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Net Balance = Total Paid − Actual Consumed (adjusted for confirmed settlements)
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-[#0B1120] text-xs uppercase text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Member</th>
                <th className="px-5 py-3 text-right">Paid</th>
                <th className="px-5 py-3 text-right">Consumed</th>
                <th className="px-5 py-3 text-right">Net Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {balances.map((b) => (
                <tr key={b.memberId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-white">
                    {b.displayName}
                    {b.status === 'left' && (
                      <Badge variant="slate" className="ml-2">
                        Departed
                      </Badge>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono text-slate-700 dark:text-slate-300">
                    {formatMoney(b.paidPaise, currency)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono text-slate-700 dark:text-slate-300">
                    {formatMoney(b.consumedPaise, currency)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono font-semibold">
                    <span
                      className={
                        b.netBalancePaise > 0
                          ? 'text-emerald-500'
                          : b.netBalancePaise < 0
                          ? 'text-rose-500'
                          : 'text-slate-400'
                      }
                    >
                      {formatMoney(b.netBalancePaise, currency, { showSign: true })}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Minimum-Payment Settlement Plan */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Minimized Settlement Plan
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Deterministic debt simplification eliminates circular debts into the fewest transfers.
            </p>
          </div>
          <Badge variant="indigo">
            {instructions.length} {instructions.length === 1 ? 'transfer' : 'transfers'}
          </Badge>
        </div>

        {instructions.length === 0 ? (
          <EmptyState
            icon={<Scale className="h-6 w-6" />}
            title="All settled up!"
            description="Every member's net balance is ₹0. No further payments are needed."
          />
        ) : (
          <div className="space-y-3">
            {instructions.map((inst) => {
              const key = `${inst.fromMemberId}-${inst.toMemberId}`;
              const upiLink =
                currency === 'INR' && inst.toUpiId
                  ? buildUpiDeepLink({
                      upiId: inst.toUpiId,
                      payeeName: inst.toName,
                      amountPaise: inst.amountPaise,
                      note: `TripSplit ${tripName}`,
                    })
                  : null;

              return (
                <Card
                  key={key}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <span className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-rose-500">
                        {inst.fromName}
                      </span>
                      <ArrowRight className="h-4 w-4 text-slate-400" />
                      <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-emerald-500">
                        {inst.toName}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <span className="font-mono text-base font-bold text-slate-900 dark:text-white mr-2">
                      {formatMoney(inst.amountPaise, currency)}
                    </span>

                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => copyInstruction(inst)}
                    >
                      {copiedId === key ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> Copy
                        </>
                      )}
                    </Button>

                    {upiLink && (
                      <a
                        href={upiLink}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-orange-500/15 border border-orange-500/30 px-3 text-xs font-medium text-orange-600 dark:text-orange-300 hover:bg-orange-500/25 transition"
                      >
                        Pay via UPI <ExternalLink className="h-3 w-3" />
                      </a>
                    )}

                    <Button size="sm" onClick={() => setConfirming(inst)}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Settled
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Settlement History */}
      {history.length > 0 && (
        <Card className="p-5">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            Settlement History
          </h4>
          <div className="space-y-2">
            {history.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-[#0B1120] px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  <span className="font-medium text-slate-900 dark:text-white">
                    {memberName(h.fromMemberId)} paid {memberName(h.toMemberId)}
                  </span>
                  {h.referenceNote && (
                    <span className="text-slate-500">({h.referenceNote})</span>
                  )}
                </div>
                <span className="font-mono font-semibold text-emerald-500">
                  {formatMoney(h.amountPaise, currency)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Confirm Settlement Payment"
        subtitle={
          confirming
            ? `${confirming.fromName} → ${confirming.toName} · ${formatMoney(confirming.amountPaise, currency)}`
            : undefined
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Recording this payment will immediately update both members&apos; live balances and add an entry to the trip audit log.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              UPI Reference / Note (optional)
            </label>
            <Input
              placeholder="e.g. GPay UTR #439281..."
              value={refNote}
              onChange={(e) => setRefNote(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(null)}>
              Cancel
            </Button>
            <Button onClick={handleConfirm} disabled={saving}>
              {saving ? 'Confirming...' : 'Confirm Payment'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
