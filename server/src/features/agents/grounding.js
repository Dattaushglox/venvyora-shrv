// "The AI never produces a number that skips the assumption sheet."
// After an agent answers, every number in its text is compared with the numbers it was given.
// Numbers it was not given are reported as warnings; the UI can show them next to the answer.

const NUMBER = /\d[\d,]*(?:\.\d+)?/g

/** Every number written in a piece of text, as numbers. "₹1,50,000" gives 150000. */
export function numbersIn(text) {
  return (String(text).match(NUMBER) || []).map((s) => Number(s.replace(/,/g, ''))).filter(Number.isFinite)
}

/** All the ways the data could reasonably be quoted: as given, as a percent, in lakh or crore, rounded. */
export function allowedNumbers(context) {
  const allowed = new Set()
  const add = (n) => {
    if (!Number.isFinite(n)) return
    for (const x of [n, Math.round(n), Math.round(n * 10) / 10, Math.round(n * 100) / 100]) allowed.add(x)
    if (Math.abs(n) <= 1) for (const x of [n * 100, Math.round(n * 100), Math.round(n * 1000) / 10]) allowed.add(x) // 0.61 -> 61%
    if (Math.abs(n) >= 1e5) for (const x of [n / 1e5, Math.round(n / 1e5), Math.round((n / 1e5) * 10) / 10]) allowed.add(x) // lakh
    if (Math.abs(n) >= 1e7) for (const x of [n / 1e7, Math.round((n / 1e7) * 10) / 10]) allowed.add(x) // crore
    if (Math.abs(n) >= 1e3) allowed.add(Math.round(n / 1e3)) // "400k"
  }
  numbersIn(JSON.stringify(context)).forEach(add)
  return allowed
}

const near = (a, b) => Math.abs(a - b) <= Math.max(0.5, Math.abs(b) * 0.01)

/**
 * Numbers in `text` that do not appear in `context`.
 * Whole numbers up to 12 are always allowed: months, counts of items, "three tests".
 */
export function ungrounded(text, context) {
  const allowed = [...allowedNumbers(context)]
  const bad = new Set()
  for (const n of numbersIn(text)) {
    if (Number.isInteger(n) && n <= 12) continue
    if (!allowed.some((a) => near(n, a))) bad.add(n)
  }
  return [...bad]
}
