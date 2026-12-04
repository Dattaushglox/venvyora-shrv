/*
 * Turns one set of assumption values into the numbers the monthly loop needs. One place, so the loop, the diagnostics
 * and the tests all agree on what "variable cost per order" means for each template.
 */
export const HORIZON = 36

/** A value in its natural unit: unit "%" is stored as a percent (24) and used as a fraction (0.24). */
export const nat = (a, x) => (a.unit === '%' ? x / 100 : x)

/** key -> natural value, from raw draws (raw = in the assumption's own unit). */
export function valuesOf(model, draws) {
  const out = {}
  for (const a of model.assumptions) out[a.key] = nat(a, draws[a.key] ?? a.likely)
  return out
}
export const likelyValues = (model) => valuesOf(model, {})

/**
 * Per-order economics for a template, from natural values.
 *   variable    cost of one order or one customer-month (does not scale with price: a bowl costs the same to make)
 *   feePct      payment fees, as a share of the price actually charged
 *   commission  share of revenue paid to a platform
 *   keep        share of orders that stick (D2C loses return-to-origin orders)
 *   fixed       monthly fixed costs
 */
export function economics(v, template) {
  const n = (k) => (Number.isFinite(v[k]) ? v[k] : 0)
  let variable
  if (template === 'local_b2c') variable = v.aov * n('foodCostPct') + n('packaging')
  else if (template === 'd2c') variable = v.aov * (1 - n('grossMargin')) + n('shippingPerOrder')
  else variable = n('hostingCost')
  return {
    variable,
    feePct: template === 'd2c' ? n('paymentFeePct') : 0, // a share of the price actually charged, so it moves with price cuts and price wars
    commission: n('commission'),
    keep: template === 'd2c' ? 1 - n('rtoPct') : 1,
    fixed: n('rent') + n('staff') + n('fixedCosts'),
    orders: Number.isFinite(v.ordersPerCustomer) ? v.ordersPerCustomer : 1,
    setup: n('setupCost'),
    organic: n('organic'),
  }
}
