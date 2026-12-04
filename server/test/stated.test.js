// What the founder said, checked word for word, and the two questions for what they did not say.
import test from 'node:test'
import assert from 'node:assert/strict'
import { numbersIn, verifyStated, questionsFor } from '../src/features/model/stated.js'
import { builder } from '../src/features/model/agents.js'
import { callAgent } from '../src/features/model/run.js'

const IDEA = 'A tiffin subscription for students near Anna University, ₹2,500 a month. I have ₹3 lakh saved and can cook 120 meals a day.'

test('numbersIn reads Indian amounts: commas, lakh, crore, k and percent', () => {
  assert.ok(numbersIn('₹2,500 a month').includes(2500))
  assert.ok(numbersIn('₹3 lakh saved').includes(300000))
  assert.ok(numbersIn('1.2 crore').includes(12000000))
  assert.ok(numbersIn('18% commission').includes(0.18))
})
test('a stated number is kept only when its quote is in the idea and the number is in the quote', () => {
  const { facts, dropped } = verifyStated([
    { key: 'price', value: 2500, quote: '₹2,500 a month' },
    { key: 'capital', value: 300000, quote: 'I have ₹3 lakh saved' },
    { key: 'churn', value: 0.05, quote: 'students leave after exams' }, // quote not in the text
    { key: 'cac', value: 150, quote: '₹2,500 a month' }, // number not in the quote
    { key: 'price', value: 2600, quote: '₹2,500 a month' }, // second claim for the same key
  ], IDEA)
  assert.deepEqual(facts.map((f) => [f.key, f.value]), [['price', 2500], ['capital', 300000]])
  assert.equal(dropped, 3)
})
test('the builder replaces the AI estimate with the founder\'s own words and never clamps it', async () => {
  const reply = {
    name: 'Tiffin', oneLiner: 'Tiffins', unit: 'subscriber',
    assumptions: [{ key: 'price', low: 1800, likely: 2200, high: 2600, note: 'AI guess' }, { key: 'churn', low: 0.05, likely: 0.1, high: 0.2, note: 'guess' }],
    stated: [{ key: 'price', value: 2500, quote: '₹2,500 a month' }, { key: 'capital', value: 300000, quote: '₹3 lakh saved' }, { key: 'cac', value: 99, quote: 'free marketing' }],
    competitors: [], caveats: [],
  }
  const { out } = await callAgent(builder, { idea: IDEA, city: 'Chennai', template: 'kitchen' }, { complete: async () => ({ data: reply, provider: 'fake', model: 'fake' }) })
  const price = out.assumptions.find((a) => a.key === 'price')
  assert.deepEqual([price.low, price.likely, price.high, price.source], [2500, 2500, 2500, 'your_input'])
  assert.match(price.note, /You wrote/)
  assert.deepEqual(out.capital, { founderCash: 300000, source: 'your_input' })
  assert.ok(out.caveats.some((c) => /not in your text/.test(c)))
})
test('questions: at most two, only for founder-only numbers the idea did not state, most important first', () => {
  assert.deepEqual(questionsFor({ stated: [], unit: 'order' }).map((q) => q.key), ['price', 'capital'])
  assert.deepEqual(questionsFor({ stated: [{ key: 'price' }, { key: 'capital' }], unit: 'order' }).map((q) => q.key), ['capacity', 'fixedCosts'])
  assert.deepEqual(questionsFor({ stated: [{ key: 'price' }], request: { capital: 500000 } }).map((q) => q.key), ['capacity', 'fixedCosts'])
  assert.match(questionsFor({ unit: 'subscriber' })[0].ask, /one subscription/)
})
test('a per-day or per-week figure for a monthly key becomes per month, whether or not the AI converted it', () => {
  const idea = 'I can cook 120 meals a day and rent is ₹15,000 a month; ads ₹2,000 a week.'
  const { facts } = verifyStated([
    { key: 'capacity', value: 120, quote: '120 meals a day' }, // as written
    { key: 'fixedCosts', value: 15000, quote: 'rent is ₹15,000 a month' },
    { key: 'marketing', value: 8667, quote: 'ads ₹2,000 a week' }, // already converted
  ], idea)
  assert.deepEqual(facts.map((f) => [f.key, f.value]), [['capacity', 3600], ['fixedCosts', 15000], ['marketing', 8667]])
  assert.equal(facts[0].converted, 'per day x 30')
  assert.equal(verifyStated([{ key: 'price', value: 120, quote: '120 meals a day' }], idea).facts[0].value, 120) // price is not a monthly key
})
