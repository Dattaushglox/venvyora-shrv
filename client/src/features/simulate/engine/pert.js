/*
 * PERT sampling: a Beta distribution built from low / likely / high, weighted towards the likely value.
 *   alpha = 1 + 4 (likely - low) / (high - low),  beta = 1 + 4 (high - likely) / (high - low),  value = low + Beta(alpha, beta) (high - low)
 * A Beta draw is X / (X + Y) with X ~ Gamma(alpha) and Y ~ Gamma(beta) (Marsaglia and Tsang). The Gamma needs normal draws (Box-Muller).
 * Everything takes the same `r` (a function returning [0, 1)), so one seeded stream drives it all.
 */
export function normal(r) {
  const u = Math.max(r(), 1e-12)
  const v = r()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

export function gamma(shape, r) {
  if (shape < 1) return gamma(shape + 1, r) * Math.pow(Math.max(r(), 1e-12), 1 / shape)
  const d = shape - 1 / 3
  const c = 1 / Math.sqrt(9 * d)
  for (;;) {
    let x, v
    do { x = normal(r); v = 1 + c * x } while (v <= 0)
    v = v * v * v
    const u = r()
    if (u < 1 - 0.0331 * x ** 4) return d * v
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v
  }
}

export function beta(a, b, r) {
  const x = gamma(a, r)
  const y = gamma(b, r)
  return x / (x + y)
}

export function pert(low, likely, high, r) {
  if (low === high) return low
  const span = high - low
  return low + beta(1 + (4 * (likely - low)) / span, 1 + (4 * (high - likely)) / span, r) * span
}
