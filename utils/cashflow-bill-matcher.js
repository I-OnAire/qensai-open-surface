/**
 * Standalone Cashflow Bank-to-Bill Reconciliation Matcher
 *
 * Pure deterministic matching engine for pairing bank register transactions
 * against scheduled recurring bills. Classifies matches as:
 * - `strong`: exact amount (within $0.01) AND bill token appears in bank text
 * - `check`:  bill token matches and amount is within configurable tolerance (default 15%)
 * - `weak`:   exact amount within date window, no text token match
 *
 * Enforces one-to-one transaction assignment (`usedTxnIds`) so a single bank
 * debit is never double-counted across two bills.
 *
 * Zero external dependencies.
 */

const STOP_WORDS = new Set([
  'payment', 'payments', 'monthly', 'annual', 'annually', 'yearly', 'weekly', 'quarterly',
  'subscription', 'bill', 'bills', 'account', 'services', 'service', 'online', 'card',
  'debit', 'credit', 'with', 'from', 'renewals', 'renewal', 'autopay',
])

const toNum = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''))
  return Number.isFinite(n) ? n : 0
}

const round2 = (n) => Math.round(n * 100) / 100

const daysBetween = (isoA, isoB) =>
  Math.round((Date.parse(`${isoB.slice(0, 10)}T00:00:00Z`) - Date.parse(`${isoA.slice(0, 10)}T00:00:00Z`)) / 86_400_000)

/** Extract meaningful search tokens from a bill's name and payee. */
export function billTokens(bill) {
  const words = `${bill?.name || ''} ${bill?.payee || ''}`.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []
  return [...new Set(words.filter((w) => !STOP_WORDS.has(w) && !/^\d+$/.test(w)))]
}

/** True for an explicit debit or any negative signed transaction amount. */
export function isDebit(txn) {
  const type = String(txn?.transaction_type || '').toLowerCase()
  return type === 'debit' || toNum(txn?.amount) < 0
}

/**
 * Match bank register rows against a list of expected bill occurrences.
 *
 * @param {Array<{ id: string, name: string, payee?: string, amount_due: number, due_date: string }>} bills
 * @param {Array<{ id: string, date: string, amount: number, payee?: string, description?: string, transaction_type?: string }>} bankRows
 * @param {{ windowBefore?: number, windowAfter?: number, tolerancePct?: number, usedTxnIds?: Set<string> }} [opts]
 */
export function matchBankRowsToBills(bills, bankRows, opts = {}) {
  const windowBefore = opts.windowBefore ?? 7
  const windowAfter = opts.windowAfter ?? 10
  const tolerancePct = opts.tolerancePct ?? 0.15
  const claimed = new Set(opts.usedTxnIds ? [...opts.usedTxnIds] : [])
  const candidates = []

  const debits = (bankRows || []).filter((t) => isDebit(t) && !claimed.has(t.id))

  for (const bill of bills || []) {
    const expected = Math.abs(toNum(bill.amount_due))
    if (expected <= 0 || !bill.due_date) continue
    const tokens = billTokens(bill)

    for (const txn of debits) {
      const dateDiff = daysBetween(bill.due_date, txn.date)
      if (dateDiff < -windowBefore || dateDiff > windowAfter) continue

      const paid = Math.abs(toNum(txn.amount))
      const amountDiff = round2(paid - expected)
      const exactAmount = Math.abs(amountDiff) <= 0.01
      const closeAmount = Math.abs(amountDiff) / expected <= tolerancePct

      const text = `${txn.payee ?? ''} ${txn.description ?? ''}`.toLowerCase()
      const textHit = tokens.some((tok) => text.includes(tok))

      let strength = null
      if (exactAmount && textHit) strength = 'strong'
      else if (textHit && closeAmount) strength = 'check'
      else if (exactAmount) strength = 'weak'

      if (!strength) continue

      candidates.push({
        billId: bill.id,
        billName: bill.name,
        expectedAmount: expected,
        dueDate: bill.due_date,
        txnId: txn.id,
        txnDate: txn.date,
        txnAmount: paid,
        strength,
        amountDiff,
        dateDiff,
      })
    }
  }

  const rank = { strong: 0, check: 1, weak: 2 }
  candidates.sort(
    (a, b) => rank[a.strength] - rank[b.strength] || Math.abs(a.dateDiff) - Math.abs(b.dateDiff) || Math.abs(a.amountDiff) - Math.abs(b.amountDiff),
  )

  const matchedBills = new Set()
  const matches = []
  for (const c of candidates) {
    if (matchedBills.has(c.billId) || claimed.has(c.txnId)) continue
    matchedBills.add(c.billId)
    claimed.add(c.txnId)
    matches.push(c)
  }

  return matches
}
