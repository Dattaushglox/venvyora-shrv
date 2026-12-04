/*
 * The engine the app calls. A facade with two engines behind it:
 *   flag off (the default)  the original engine, engineV1.js, untouched: same numbers as before
 *   flag on                 the v2 engine (features/simulate/engine), through its compatibility layer, legacy.js
 * Every other file keeps importing from './engine.js', so no screen changes. See features/simulate/engine/flag.js for how to
 * switch (VITE_ENGINE=v2 at build time, or localStorage 'vy.engine' = 'v2' at runtime) and the engine README for what differs.
 *
 * `export *` re-exports the constants and helpers (HORIZON, SHOCKS, rng, pickValues, EVIDENCE_WEIGHT, evidenceScore, ...);
 * the functions below take precedence over it and choose an engine on each call.
 */
import * as v1 from './engineV1.js'
import * as v2 from '../../features/simulate/engine/legacy.js'
import { engineV2On } from '../../features/simulate/engine/flag.js'

export * from './engineV1.js'

const pick = (name) => (...args) => (engineV2On() ? v2[name](...args) : v1[name](...args))

export const runPath = pick('runPath')
export const monteCarlo = pick('monteCarlo')
export const scenarios = pick('scenarios')
export const sensitivity = pick('sensitivity')
export const decisionMap = pick('decisionMap')
export const analyse = pick('analyse')
