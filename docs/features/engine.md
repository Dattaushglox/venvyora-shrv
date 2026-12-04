# Simulation engine — contract

**Owner:** stream A (engine). **Status:** the browser engine in `client/src/lib/sim/engine.js` is live and drives every screen.
The Python engine (`ml-service/app/features/engine.py` → `/api/ml/engine/*`) should implement the same maths and the same JSON,
so the client can switch to it without UI changes, and the browser engine stays as the offline fallback.

## Input: a venture

```json
{
  "assumptions": [
    { "key": "price", "low": 199, "likely": 229, "high": 269, "better": "high", "unit": "₹", "source": "user" }
  ],
  "levers":  { "priceMult": 1, "marketing": 60000, "capital": 1500000 },
  "refMarketing": 60000,
  "shocks":  ["competitor", "supply", "funding", "slump", "festive"],
  "paymentLag": 0,
  "elasticity": 2.2
}
```

Assumption keys: `price`, `unitCost`, `platformFee` (fraction), `ordersPerCustomer`, `cac`, `churn` (fraction / month),
`referral` (new customers per active customer per month), `marketSize`, `capacity` (units / month), `fixedCosts` (₹ / month), `startupCost`.
Sources: `user`, `ai`, `benchmark`, `test`, `sample`.

## Model, each month m = 1…36

```
room       = max(0, 1 − customers / marketSize)
cac_eff    = cac × (marketing / refMarketing)^0.4 × (1.25 if competitor shock and m ≥ 6)
churn_eff  = churn × priceMult^(elasticity/2) × (1.3 if competitor shock and m ≥ 6)
paid       = marketing / cac_eff × room × priceMult^(−elasticity) × season
customers  = customers × (1 − churn_eff) + paid + referral × customers × room
demand     = customers × ordersPerCustomer × season
units      = min(demand, capacity)                 → bottleneck when demand > capacity
revenue    = units × price × priceMult             → received paymentLag months later
costs      = units × unitCost (×1.15 from m4 with supply shock) + revenue × platformFee + fixedCosts + marketing
cash       = capital (70% at launch with funding shock, 30% in m5) − startupCost + Σ(received − costs)
```
`season` = 0.7 in months 8–13 with `slump`, × 1.25 in months 10–11 with `festive`.
A run is dead in the first month cash < 0. Break-even = first month with profit > 0.

## Outputs

- `monteCarlo(v, { runs: 2000, seed })` — triangular sampling of every assumption →
  `{ months: [{ m, p10, p50, p90, rev50, alive }], survival, breakEven18, dead12, medianBreakEven, medianDeath, bottleneck: { share, firstMonth } }`
- `scenarios(v)` — every assumption at its bad / likely / good end → worst, realistic, best with `dead`, `breakEven`, `minCash`, `endCash`, `rev12`, `series`
- `sensitivity(v)` — one assumption at a time to its bad and good end, cash at month 24 → rows sorted by swing, with `share`
- `evidenceScore(v, sens)` — Σ share × weight (test 1, benchmark 0.6, user 0.3, ai 0.1, sample 0.1), as 0–100
- `decisionMap(v)` — survival over price × {0.8…1.3} and marketing × {0.5…2}, 250 runs each, plus the best cell

## Acceptance

1. Same input and seed → same output.
2. Hand-checked case: kitchen sample, all assumptions at likely, no shocks → break-even month 5, never runs out (matches `scenarios()[1]`).
3. 2,000 runs × 36 months in under 300 ms (browser) / 100 ms (numpy).
