import { readFileSync } from 'node:fs'

export const TEMPLATES = ['kitchen', 'd2c', 'saas']

const packs = Object.fromEntries(
  TEMPLATES.map((id) => [id, JSON.parse(readFileSync(new URL(`./benchmarks/${id}.json`, import.meta.url), 'utf8'))])
)

/** The hand-written benchmark pack for a template, or null for an unknown template. */
export const benchmarkFor = (template) => packs[template] ?? null

/** Sanity limits for every assumption the model builder may write. Money is in rupees; rates are fractions. */
export const LIMITS = {
  price: [1, 1_000_000],
  unitCost: [0, 1_000_000],
  platformFee: [0, 0.6],
  ordersPerCustomer: [0.1, 60],
  cac: [1, 1_000_000],
  churn: [0, 0.6],
  referral: [0, 1],
  marketSize: [100, 50_000_000],
  capacity: [1, 50_000_000],
  fixedCosts: [0, 100_000_000],
  startupCost: [0, 1_000_000_000],
}
