// Demo data so every screen looks alive before the DB is wired. Swap for api() calls tomorrow.
export const trend = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, i) => ({
  month: m,
  income: Math.round(42000 + i * 1800 + Math.sin(i) * 4000),
  spend: Math.round(31000 + i * 900 + Math.cos(i * 1.3) * 5000),
}))

export const transactions = [
  { id: 1, date: '2026-12-02', merchant: 'AWS India', category: 'Cloud', amount: -8420, status: 'cleared' },
  { id: 2, date: '2026-12-02', merchant: 'Client — Stroke LLC', category: 'Revenue', amount: 125000, status: 'cleared' },
  { id: 3, date: '2026-12-01', merchant: 'Swiggy Corporate', category: 'Food', amount: -2310, status: 'pending' },
  { id: 4, date: '2026-11-30', merchant: 'Razorpay payout', category: 'Revenue', amount: 48250, status: 'cleared' },
  { id: 5, date: '2026-11-29', merchant: 'Unknown — 0xA3F…', category: 'Transfer', amount: -99000, status: 'flagged' },
  { id: 6, date: '2026-11-28', merchant: 'Figma', category: 'SaaS', amount: -1650, status: 'cleared' },
]

export const inr = (n) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n)
