import { readFileSync } from 'node:fs'
import { TEMPLATES } from './benchmarks.js'
import { num } from './validate.js'

/*
 * The preset audience library: one file per template, 8 to 12 profiles each once sourced (the v2 plan, Person 4).
 * A profile is { id, name, income:[lo,hi], monthly_spend:[lo,hi], purchase_frequency:[lo,hi], current_alternative, pays_today, price_sensitivity, source, url }.
 * Ranges are in rupees (income, spend, pays_today) and purchases per month (frequency). Nothing here is invented:
 * a profile with any null range is "unsourced" and cannot seat panel buyers.
 */
const libs = Object.fromEntries(
  TEMPLATES.map((id) => [id, JSON.parse(readFileSync(new URL(`./audiences/${id}.json`, import.meta.url), 'utf8'))])
)

export const audienceLibrary = (template) => libs[template]?.profiles ?? []

const range = (r) => Array.isArray(r) && r.length === 2 && r.every((x) => num(x) !== null) && num(r[0]) <= num(r[1]) && num(r[0]) > 0
/** True when a profile has every range a panel buyer is built from. */
export const isSourced = (p) => range(p.income) && range(p.monthly_spend) && range(p.purchase_frequency) && Boolean(p.source)
