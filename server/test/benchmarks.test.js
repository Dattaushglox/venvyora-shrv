// Every benchmark the app can show carries a source link and the date it was checked.
import test from 'node:test'
import assert from 'node:assert/strict'
import { benchmarkFor, TEMPLATES, LIMITS } from '../src/features/model/benchmarks.js'

test('every benchmark range and fact has an https link; ranges also name a source and a check date', () => {
  for (const t of TEMPLATES) {
    const pack = benchmarkFor(t)
    for (const [key, r] of Object.entries(pack.ranges)) {
      assert.ok(LIMITS[key], `${t}.${key} is an assumption key`)
      assert.match(r.url ?? '', /^https:\/\//, `${t}.${key} has a link`)
      assert.ok(r.source && r.checked, `${t}.${key} names its source and check date`)
      assert.ok(r.low <= r.high, `${t}.${key} low <= high`)
    }
    for (const f of pack.facts) assert.match(f.url ?? '', /^https:\/\//, `${t} fact "${f.label}" has a link`)
  }
})

test('a pasted Supabase API URL (…/rest/v1/) or a trailing slash is trimmed to the project URL', async () => {
  const { projectUrl } = await import('../src/lib/supabase.js')
  for (const v of ['https://abc.supabase.co', 'https://abc.supabase.co/', 'https://abc.supabase.co/rest/v1/', ' "https://abc.supabase.co/rest/v1" ', 'https://abc.supabase.co/auth/v1/'])
    assert.equal(projectUrl(v), 'https://abc.supabase.co')
})
