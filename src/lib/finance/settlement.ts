import type { MemberBalance } from './balances';
import { assertSafePaise, paiseToRupees } from './money';

export interface SettlementInstruction {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  toUpiId?: string | null;
  amountPaise: number;
}

/**
 * Deterministic Minimum-Payment Debt Simplification Algorithm.
 *
 * 1. Separates creditors (netBalancePaise > 0) and debtors (netBalancePaise < 0).
 * 2. Verifies total credits === total debts.
 * 3. Repeatedly matches the largest remaining debtor with the largest remaining creditor,
 *    transferring min(debt, credit) and reducing both balances.
 * 4. Eliminates circular debts (A -> B -> C -> A simplifies cleanly to net flows).
 * 5. Guarantees:
 *    - All amounts are positive integer paise
 *    - No self-transfers
 *    - No duplicate (from, to) transactions
 *    - Simulated post-settlement balances are strictly 0 for every member
 */
export function computeMinimumSettlements(
  balances: MemberBalance[]
): SettlementInstruction[] {
  const creditors: Array<{ memberId: string; name: string; upiId?: string | null; amount: number }> = [];
  const debtors: Array<{ memberId: string; name: string; amount: number }> = [];

  let totalCredits = 0;
  let totalDebts = 0;

  for (const b of balances) {
    assertSafePaise(b.netBalancePaise, `netBalancePaise(${b.memberId})`);
    if (b.netBalancePaise > 0) {
      creditors.push({
        memberId: b.memberId,
        name: b.displayName,
        upiId: b.upiId,
        amount: b.netBalancePaise,
      });
      totalCredits += b.netBalancePaise;
    } else if (b.netBalancePaise < 0) {
      const debt = -b.netBalancePaise;
      debtors.push({
        memberId: b.memberId,
        name: b.displayName,
        amount: debt,
      });
      totalDebts += debt;
    }
  }

  if (totalCredits !== totalDebts) {
    throw new Error(
      `Cannot compute settlements: total credits (${totalCredits}) !== total debts (${totalDebts})`
    );
  }

  const instructions: SettlementInstruction[] = [];

  const sortDesc = <T extends { amount: number; memberId: string }>(arr: T[]) => {
    arr.sort((a, b) => {
      if (b.amount !== a.amount) return b.amount - a.amount;
      return a.memberId.localeCompare(b.memberId);
    });
  };

  while (debtors.length > 0 && creditors.length > 0) {
    sortDesc(debtors);
    sortDesc(creditors);

    const debtor = debtors[0];
    const creditor = creditors[0];

    const transfer = Math.min(debtor.amount, creditor.amount);
    if (transfer <= 0) break;

    if (debtor.memberId === creditor.memberId) {
      throw new Error('Settlement invariant violation: self-transfer detected');
    }

    instructions.push({
      fromMemberId: debtor.memberId,
      fromName: debtor.name,
      toMemberId: creditor.memberId,
      toName: creditor.name,
      toUpiId: creditor.upiId,
      amountPaise: transfer,
    });

    debtor.amount -= transfer;
    creditor.amount -= transfer;

    if (debtor.amount === 0) debtors.shift();
    if (creditor.amount === 0) creditors.shift();
  }

  // Verify simulated post-settlement balances are strictly 0
  const simulated = new Map<string, number>(
    balances.map((b) => [b.memberId, b.netBalancePaise])
  );
  for (const inst of instructions) {
    simulated.set(inst.fromMemberId, (simulated.get(inst.fromMemberId) ?? 0) + inst.amountPaise);
    simulated.set(inst.toMemberId, (simulated.get(inst.toMemberId) ?? 0) - inst.amountPaise);
  }
  for (const [memberId, finalBal] of simulated.entries()) {
    if (finalBal !== 0) {
      throw new Error(
        `Settlement verification failed: member ${memberId} has residual balance ${finalBal} paise`
      );
    }
  }

  return instructions;
}

/**
 * Generates an NPCI-compliant UPI deep link for instant INR settlement on mobile devices.
 */
export function buildUpiDeepLink(params: {
  upiId: string;
  payeeName: string;
  amountPaise: number;
  note: string;
}): string {
  assertSafePaise(params.amountPaise, 'amountPaise');
  const amountStr = paiseToRupees(params.amountPaise).toFixed(2);
  const query = new URLSearchParams({
    pa: params.upiId,
    pn: params.payeeName,
    am: amountStr,
    cu: 'INR',
    tn: params.note,
  });
  return `upi://pay?${query.toString()}`;
}
