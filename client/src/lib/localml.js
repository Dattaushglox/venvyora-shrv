/*
 * In-browser fallbacks for the ML service — same rules, smaller brain.
 * Used automatically when the Python service isn't reachable, so an import
 * never dead-ends during a demo. The Python versions stay the source of truth.
 */

// ── CSV ───────────────────────────────────────────────────
function splitCSVLine(line) {
  const out = []
  let cur = '', q = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++ } else q = !q
    } else if (ch === ',' && !q) { out.push(cur); cur = '' } else cur += ch
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

function toISO(d) {
  if (!d) return null
  const m = d.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/) // dd/mm/yy(yy) — Indian banks
  if (m) {
    const y = m[3].length === 2 ? '20' + m[3] : m[3]
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  const t = new Date(d)
  return isNaN(t) ? null : t.toISOString().slice(0, 10)
}

const num = (v) => {
  if (v === undefined || v === null || v === '') return 0
  const n = parseFloat(String(v).replace(/[₹,\s]/g, ''))
  return isNaN(n) ? 0 : n
}

export function parseCSV(text) {
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim())
  if (lines.length < 2) throw new Error('That file has no rows.')
  const head = splitCSVLine(lines[0]).map((h) => h.toLowerCase())
  const col = (...names) => head.findIndex((h) => names.includes(h))
  const di = col('date', 'txn date', 'transaction date', 'value date')
  const ni = col('narration', 'description', 'merchant', 'particulars', 'remarks')
  const ai = col('amount', 'amt')
  const wi = col('withdrawal amt.', 'withdrawal', 'debit')
  const ci = col('deposit amt.', 'deposit', 'credit')
  const ti = col('time', 'txn time')
  if (di < 0) throw new Error(`Couldn't find a date column in: ${head.join(', ')}`)
  const rows = []
  for (const line of lines.slice(1)) {
    const c = splitCSVLine(line)
    const amount = ai >= 0 ? num(c[ai]) : num(c[ci]) - num(c[wi])
    const date = toISO(c[di])
    if (!date || !amount) continue
    const merchant = ni >= 0 ? c[ni] : ''
    rows.push({ id: rows.length + 1, date, time: ti >= 0 ? c[ti] || null : null, amount, merchant, payee: payeeOf(merchant) })
  }
  return rows
}

// ── categories (mirror of ml-service RULES) ───────────────
const RULES = [
  ['Salary', ['SALARY', 'PAYROLL']],
  ['Income', ['RAZORPAY PAYOUT', 'FREELANCE', 'NEFT CR', 'IMPS CR', 'INTEREST CR', 'REFUND']],
  ['Rent', ['RENT']],
  ['EMI & Loans', ['EMI', 'BAJAJ FINANCE', 'LOAN']],
  ['Investments', ['SIP', 'ZERODHA', 'GROWW', 'MUTUAL FUND', 'COIN']],
  ['Bills & Utilities', ['BESCOM', 'ELECTRICITY', 'AIRTEL', 'JIO', 'FIBERNET', 'BROADBAND', 'BILLPAY', 'POSTPAID', 'GAS']],
  ['Subscriptions', ['NETFLIX', 'SPOTIFY', 'PRIME', 'HOTSTAR', 'YOUTUBE']],
  ['Food & Dining', ['SWIGGY', 'ZOMATO', 'CHAI', 'CAFE', 'RESTAURANT', 'DOMINOS']],
  ['Groceries', ['ZEPTO', 'BLINKIT', 'BIGBASKET', 'STORES', 'KIRANA', 'DMART', 'INSTAMART']],
  ['Transport', ['UBER', 'OLA', 'RAPIDO', 'METRO', 'PETROL', 'IOCL', 'HPCL', 'FASTAG', 'IRCTC']],
  ['Shopping', ['AMAZON', 'FLIPKART', 'MYNTRA', 'AJIO', 'NYKAA', 'ALIEXPRESS']],
  ['Health', ['PHARMACY', 'APOLLO', 'HOSPITAL', '1MG', 'PRACTO']],
  ['Entertainment', ['BOOKMYSHOW', 'PVR', 'INOX']],
  ['Cash', ['ATM', 'ATW', 'CASH WDL']],
  ['Transfers', ['UPI-', 'IMPS', 'NEFT', 'SPLIT', 'WALLET']],
]
export const CATEGORIES = RULES.map(([c]) => c).concat('Other')

export function payeeOf(narration = '') {
  const n = narration.toUpperCase().replace('ACH D- ', 'ACH D-')
  const parts = n.split('-').map((p) => p.trim()).filter(Boolean)
  if (parts.length >= 2 && ['UPI', 'ACH D', 'NEFT CR', 'IMPS', 'POS', 'SI', 'BILLPAY', 'ATW', 'PG'].includes(parts[0]))
    return parts[0] === 'POS' ? parts.slice(1, 3).join('-') : parts[1]
  return parts[0] || ''
}

export function categorize(rows) {
  return rows.map((t) => {
    const n = (t.merchant || '').toUpperCase()
    for (const [cat, keys] of RULES) {
      if (keys.some((k) => n.includes(k))) {
        if ((cat === 'Salary' || cat === 'Income') && t.amount < 0) continue
        return { id: t.id, category: cat, confidence: cat === 'Transfers' ? 0.55 : 0.9 }
      }
    }
    return { id: t.id, category: t.amount > 0 ? 'Income' : 'Other', confidence: 0.3 }
  })
}

// ── anomalies: the rule layer of the Python model ─────────
export function detect(rows) {
  const debits = rows.filter((r) => r.amount < 0).map((r) => -r.amount).sort((a, b) => a - b)
  const typical = debits[Math.floor(debits.length / 2)] || 1
  const count = {}
  rows.forEach((r) => (count[r.payee] = (count[r.payee] || 0) + 1))
  const reasons = Object.fromEntries(rows.map((r) => [r.id, []]))
  const ts = (r) => new Date(`${r.date}T${r.time || '12:00'}`).getTime()

  const byKey = {}
  rows.filter((r) => r.amount <= -200).forEach((r) => (byKey[r.payee + '|' + r.amount] ||= []).push(r))
  Object.values(byKey).forEach((g) => {
    g.sort((a, b) => ts(a) - ts(b))
    g.forEach((r, i) => {
      const near = (g[i - 1] && ts(r) - ts(g[i - 1]) <= 6e5) || (g[i + 1] && ts(g[i + 1]) - ts(r) <= 6e5)
      if (near) reasons[r.id].push(`Possible duplicate: same payee and ₹${(-r.amount).toLocaleString('en-IN')} within 10 minutes`)
    })
  })
  const tiny = {}
  rows.filter((r) => r.amount < 0 && r.amount >= -10).forEach((r) => (tiny[r.payee + r.date] ||= []).push(r))
  Object.values(tiny).forEach((g) => g.length >= 3 && g.forEach((r) => reasons[r.id].push(`Card-testing pattern: ${g.length} tiny charges to the same merchant in one day`)))

  rows.forEach((r) => {
    if (r.amount >= 0) return
    const a = -r.amount, m = (r.merchant || '').toUpperCase()
    const hour = r.time ? parseInt(r.time) : 12
    if (m.includes('INTL') || m.includes('FOREIGN')) reasons[r.id].push('International merchant')
    if (count[r.payee] === 1 && a >= 10 * typical && a >= 10000)
      reasons[r.id].push(`First payment to this payee, ${Math.round(a / typical)}× your median payment of ₹${Math.round(typical).toLocaleString('en-IN')}`)
    if (hour < 5 && a >= 5 * typical) reasons[r.id].push(`Large debit at ${r.time}, outside normal hours`)
  })
  const flagged = rows
    .filter((r) => reasons[r.id].length)
    .map((r) => ({ ...r, reasons: reasons[r.id], score: Math.min(0.99, 0.5 + reasons[r.id].length * 0.12) }))
  return { typical_debit: typical, flagged }
}
