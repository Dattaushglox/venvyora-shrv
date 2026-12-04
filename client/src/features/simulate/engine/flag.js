/*
 * The engine switch. ON by default: the app runs the v2 engine (features/simulate/engine) through its compatibility layer.
 * Fall back to the original engine (lib/sim/engineV1.js) with either of
 *   build time   VITE_ENGINE=v1 npm --prefix client run build   (or in client/.env)
 *   at runtime   localStorage.setItem('vy.engine', 'v1')  then reload;  localStorage.removeItem('vy.engine') turns v2 back on
 * Read on every call, so a test or a console can flip it without rebuilding.
 */
export function engineV2On() {
  try {
    const stored = globalThis.localStorage?.getItem('vy.engine')
    if (stored) return stored !== 'v1'
    return import.meta.env?.VITE_ENGINE !== 'v1'
  } catch {
    return true
  }
}
