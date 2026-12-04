/*
 * Scenarios move several assumptions together for the whole run (v2 plan, page 14). The values are our calibration
 * choices, stated on screen, not measured constants.
 */
export const SCENARIOS = {
  downturn: { id: 'downturn', label: 'Downturn', demand: 0.75, cac: 1.4, supply: 1.15, fundingDelay: 6, detail: 'Demand -25%, CAC +40%, supply cost +15%, funding 6 months late' },
  base: { id: 'base', label: 'Base', demand: 1, cac: 1, supply: 1, fundingDelay: 0, detail: 'As modelled' },
  boom: { id: 'boom', label: 'Boom', demand: 1.2, cac: 0.85, supply: 1, fundingDelay: 0, detail: 'Demand +20%, CAC -15%' },
}
export const scenarioOf = (id) => SCENARIOS[id] ?? SCENARIOS.base
