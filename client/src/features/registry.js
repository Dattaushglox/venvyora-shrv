// Finds every feature: any folder in src/features with an index.js default export.
// Adding a feature = adding a folder. Nothing else in the app needs editing.
const modules = import.meta.glob('./*/index.js', { eager: true })

export const FEATURES = Object.values(modules)
  .map((m) => m.default)
  .filter((f) => f && !f.disabled)
  .sort((a, b) => (a.order ?? 500) - (b.order ?? 500))

const ids = new Set()
for (const f of FEATURES) {
  if (ids.has(f.id)) console.error(`[features] duplicate id "${f.id}" — two folders claim it`)
  ids.add(f.id)
}

export const navFor = (section) => FEATURES.filter((f) => f.nav !== false && (f.section || 'workspace') === section)
export const urlOf = (f) => (f.path ? `/app/${f.path}` : '/app')
export const titleFor = (pathname) => FEATURES.find((f) => urlOf(f) === pathname)?.label
