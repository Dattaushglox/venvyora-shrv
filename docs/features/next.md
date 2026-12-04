# New features — UI contract (`client/src/lib/sim/next.js`)

The new screens (Strategies, Customer panel, AI Council, and the Overview / What kills you additions) import **only**
from `client/src/lib/sim/next.js`. Today that file is a stand-in built on top of the existing engine; `engine.js` is untouched.
The engine owners can move any function into `engine.js` or the Python engine — **keep the names and return shapes** and the UI keeps working.

| Function | Returns | Stand-in today → what the real engine should do |
|---|---|---|
| `inMarket(venture, 'downturn' \| 'base' \| 'boom')` | venture with scaled ranges | Multipliers on market size, CAC, churn, purchases |
| `compareStrategies(venture, { market })` | `{ rows[{ id, label, survival, breakEven18, rev24, cash36, medianBreakEven, dead12, months, levers }], recommended, safest, floor }` | Same seed for every strategy. **Raise at month 6** is a blend of "round closes" (40%) and "round fails" with the money arriving at launch — the engine should add the round in month 6, with the chance depending on traction |
| `verdictOf(results)` | `{ id: 'Viable' \| 'Unproven' \| 'Risky' \| 'Rethink', rank, tone, why }` | 36-month survival everywhere. ≥70% with Evidence < 40 → **Unproven** |
| `burn(venture)` | `{ months[{ m, net }], peak, burnMonths, lastBurn, totalBurn }` | Realistic case. Engine could return P50 net cash flow instead |
| `costBreakdown(venture)` | `{ startup, capital, monthly[{ key, label, value }], monthlyTotal, revenue12 }` | Month 12 of the realistic case |
| `failureAnalysis(venture)` | `{ first[{ key: cash \| capacity \| market \| none, share, month }], causes[{ key, label, share, count }], dead, runs }` | Classified after the fact from each run's path. Engine should log the cause per run |
| `vanWestendorp(answers)` | `{ grid, curves, pmc, opp, ipp, pme }` | Final — pure maths |
| `councilFromFigures(venture, results, { strategies, failures })` | `{ analysts: { executioner, microscope, forge, pricing }, judge: { verdict, memo, conditions } }` | Offline/cached council. The live one is `POST /api/ai/structured { prompt: 'council' }`, same shape |
| `capVerdict(judge, engine)` | verdict id | The judge can never be more optimistic than the engine |

Customer panel personas live in `client/src/features/panel/personas.js` (a **sample** library, labelled as such in the UI).
Replace it with the sourced audience pack; each persona needs `{ name, who, segment, source, prices: { tooCheap, cheap, expensive, tooExpensive } (as multiples of the likely price), wouldTry (0–1) }`.
The panel's try share is shown and exposed for the engine (Bass market potential *m*); the UI only applies the acceptable price range to the price assumption.
