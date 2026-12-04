/*
 * The engine switch. Off by default: the app runs the original engine (lib/sim/engineV1.js), unchanged.
 * Turn the v2 engine on with either of
 *   build time   VITE_ENGINE=v2 npm --prefix client run build   (or in client/.env)
 *   at runtime   localStorage.setItem('vy.engine', 'v2')  then reload;  localStorage.removeItem('vy.engine') turns it off
 * Read on every call, so a test or a console can flip it without rebuilding.
 */
export function engineV2On() {
  try {
    return globalThis.localStorage?.getItem('vy.engine') === 'v2' || import.meta.env?.VITE_ENGINE === 'v2'
  } catch {
    return false
  }
}
