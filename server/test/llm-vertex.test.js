// Vertex AI providers in server/src/lib/llm.js and the token helper in gcpAuth.js. No network: fetch is stubbed.
import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generateKeyPairSync, createVerify } from 'node:crypto'
import { complete, stream } from '../src/lib/llm.js'
import { googleAccessToken, resetGoogleTokenCache } from '../src/lib/gcpAuth.js'

const dir = mkdtempSync(join(tmpdir(), 'vertex-test-'))
const userCred = join(dir, 'adc.json')
writeFileSync(userCred, JSON.stringify({ type: 'authorized_user', client_id: 'cid', client_secret: 'csecret', refresh_token: 'rtoken' }))

const ENV = ['VERTEX_REASONING_EFFORT', 'VERTEX_THINKING_HEADROOM', 'VERTEX_API_KEY', 'VERTEX_PROJECT', 'VERTEX_LOCATION', 'VERTEX_CLAUDE_LOCATION', 'VERTEX_CLAUDE_ENABLED', 'GOOGLE_APPLICATION_CREDENTIALS', 'K_SERVICE', 'LLM_ROUTE_CHAT', 'GROQ_API_KEY', 'GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'OPENROUTER_API_KEY']

/** Stubs fetch for one test; `handlers` answers by URL. Records every call. */
function setup(t, env, handlers) {
  const saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]))
  const realFetch = globalThis.fetch
  ENV.forEach((k) => delete process.env[k])
  Object.assign(process.env, { VERTEX_CLAUDE_ENABLED: 'true' }, env)
  resetGoogleTokenCache()
  const calls = []
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url)
    calls.push({ url: u, init, body: typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : init.body })
    for (const [match, fn] of handlers) if (u.includes(match)) return fn(u, init)
    throw new Error(`unexpected fetch ${u}`)
  }
  t.after(() => { globalThis.fetch = realFetch; ENV.forEach((k) => (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]))); resetGoogleTokenCache() })
  return calls
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status })
const TOKEN = ['oauth2.googleapis.com/token', () => json({ access_token: 'tok-1', expires_in: 3600 })]
const GEMINI_OK = ['endpoints/openapi/chat/completions', () => json({ choices: [{ message: { content: 'hello from vertex' } }] })]

test('vertex: Gemini goes to the regional OpenAI-compatible endpoint with a Google token and the quota project', async (t) => {
  const calls = setup(t, { VERTEX_PROJECT: 'venvyora-demo', VERTEX_LOCATION: 'asia-south1', GOOGLE_APPLICATION_CREDENTIALS: userCred, LLM_ROUTE_CHAT: 'vertex:google/gemini-3.6-flash' }, [TOKEN, GEMINI_OK])
  const out = await complete({ task: 'chat', messages: [{ role: 'user', content: 'hi' }] })
  assert.equal(out.text, 'hello from vertex')
  assert.equal(out.provider, 'vertex')
  const call = calls.find((c) => c.url.includes('aiplatform'))
  assert.equal(call.url, 'https://asia-south1-aiplatform.googleapis.com/v1/projects/venvyora-demo/locations/asia-south1/endpoints/openapi/chat/completions')
  assert.equal(call.init.headers.Authorization, 'Bearer tok-1')
  assert.equal(call.init.headers['x-goog-user-project'], 'venvyora-demo')
  assert.equal(call.body.model, 'google/gemini-3.6-flash')
  const grant = new URLSearchParams(calls[0].init.body)
  assert.equal(grant.get('grant_type'), 'refresh_token')
})

test('vertex: "|global" picks the global host for that model only', async (t) => {
  const calls = setup(t, { VERTEX_PROJECT: 'p', VERTEX_LOCATION: 'asia-south1', GOOGLE_APPLICATION_CREDENTIALS: userCred, LLM_ROUTE_CHAT: 'vertex:google/gemini-3.6-flash|global' }, [TOKEN, GEMINI_OK])
  await complete({ task: 'chat', messages: [{ role: 'user', content: 'hi' }] })
  assert.equal(calls.find((c) => c.url.includes('aiplatform')).url, 'https://aiplatform.googleapis.com/v1/projects/p/locations/global/endpoints/openapi/chat/completions')
})

test('vertex-claude: Claude goes to rawPredict with anthropic_version in the body and no model field', async (t) => {
  const calls = setup(t, { VERTEX_PROJECT: 'p', GOOGLE_APPLICATION_CREDENTIALS: userCred, LLM_ROUTE_CHAT: 'vertex-claude:claude-sonnet-5-5' },
    [TOKEN, [':rawPredict', () => json({ content: [{ type: 'text', text: 'judged' }] })]])
  const out = await complete({ task: 'chat', system: 'be brief', messages: [{ role: 'user', content: 'hi' }], json: true })
  assert.equal(out.text, 'judged')
  const call = calls.find((c) => c.url.includes('aiplatform'))
  assert.equal(call.url, 'https://aiplatform.googleapis.com/v1/projects/p/locations/global/publishers/anthropic/models/claude-sonnet-5-5:rawPredict')
  assert.equal(call.body.anthropic_version, 'vertex-2023-10-16')
  assert.equal(call.body.model, undefined)
  assert.match(call.body.system, /be brief/)
  assert.equal(call.init.headers['x-api-key'], undefined)
})

test('vertex-claude: a model id with "@version" keeps it, and "|region" still works', async (t) => {
  const calls = setup(t, { VERTEX_PROJECT: 'p', GOOGLE_APPLICATION_CREDENTIALS: userCred, LLM_ROUTE_CHAT: 'vertex-claude:claude-sonnet-5-5@20261101|us-east5' },
    [TOKEN, [':rawPredict', () => json({ content: [{ type: 'text', text: 'ok' }] })]])
  await complete({ task: 'chat', messages: [{ role: 'user', content: 'hi' }] })
  assert.equal(calls.find((c) => c.url.includes('aiplatform')).url, 'https://us-east5-aiplatform.googleapis.com/v1/projects/p/locations/us-east5/publishers/anthropic/models/claude-sonnet-5-5@20261101:rawPredict')
})

test('vertex-claude streaming uses streamRawPredict and yields Anthropic deltas', async (t) => {
  const sse = 'data: {"type":"content_block_delta","delta":{"text":"Hel"}}\n\ndata: {"type":"content_block_delta","delta":{"text":"lo"}}\n\n'
  setup(t, { VERTEX_PROJECT: 'p', GOOGLE_APPLICATION_CREDENTIALS: userCred, LLM_ROUTE_CHAT: 'vertex-claude:claude-sonnet-5-5' }, [TOKEN, [':streamRawPredict', () => new Response(sse)]])
  let text = ''
  for await (const tok of stream({ task: 'chat', messages: [{ role: 'user', content: 'hi' }] })) text += tok
  assert.equal(text, 'Hello')
})

test('the token is cached across calls and renewed when close to expiry', async (t) => {
  let n = 0
  const calls = setup(t, { VERTEX_PROJECT: 'p', GOOGLE_APPLICATION_CREDENTIALS: userCred }, [['oauth2.googleapis.com/token', () => json({ access_token: `tok-${++n}`, expires_in: 3600 })]])
  assert.equal(await googleAccessToken(), 'tok-1')
  assert.equal(await googleAccessToken(), 'tok-1')
  assert.equal(calls.length, 1)
  resetGoogleTokenCache()
  const [a, b] = await Promise.all([googleAccessToken(), googleAccessToken()])
  assert.equal(a, b) // concurrent callers share one refresh
  assert.equal(calls.length, 2)
})

test('a token about to expire is refreshed, not reused', async (t) => {
  let n = 0
  setup(t, { VERTEX_PROJECT: 'p', GOOGLE_APPLICATION_CREDENTIALS: userCred }, [['oauth2.googleapis.com/token', () => json({ access_token: `tok-${++n}`, expires_in: 60 })]])
  assert.equal(await googleAccessToken(), 'tok-1')
  assert.equal(await googleAccessToken(), 'tok-2') // 60 s left is inside the 2-minute margin
})

test('service-account files are signed with RS256 locally, and the signature verifies', async (t) => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const sa = join(dir, 'sa.json')
  writeFileSync(sa, JSON.stringify({ type: 'service_account', client_email: 'bot@p.iam.gserviceaccount.com', private_key_id: 'k1', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }))
  const calls = setup(t, { GOOGLE_APPLICATION_CREDENTIALS: sa }, [TOKEN])
  assert.equal(await googleAccessToken(), 'tok-1')
  const assertion = new URLSearchParams(calls[0].init.body).get('assertion')
  const [h, c, s] = assertion.split('.')
  assert.ok(createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, s, 'base64url'))
  const claims = JSON.parse(Buffer.from(c, 'base64url').toString())
  assert.equal(claims.iss, 'bot@p.iam.gserviceaccount.com')
  assert.equal(claims.scope, 'https://www.googleapis.com/auth/cloud-platform')
})

test('on Cloud Run the metadata server is used, with no key file', async (t) => {
  const calls = setup(t, { K_SERVICE: 'venvyora-api', GOOGLE_APPLICATION_CREDENTIALS: join(dir, 'missing.json') },
    [['metadata.google.internal', () => json({ access_token: 'meta-tok', expires_in: 3599 })]])
  assert.equal(await googleAccessToken(), 'meta-tok')
  assert.equal(calls[0].init.headers['Metadata-Flavor'], 'Google')
})

test('with no Google credentials, Vertex fails with what to do, and the router falls back to the next provider', async (t) => {
  setup(t, { VERTEX_PROJECT: 'p', GOOGLE_APPLICATION_CREDENTIALS: join(dir, 'missing.json'), GROQ_API_KEY: 'g', LLM_ROUTE_CHAT: 'vertex:google/gemini-3.6-flash,groq:llama-3.3-70b-versatile' },
    [['api.groq.com', () => json({ choices: [{ message: { content: 'from groq' } }] })]])
  await assert.rejects(googleAccessToken(), /GOOGLE_APPLICATION_CREDENTIALS points to a file that does not exist/)
  const warn = console.warn; console.warn = () => {}; t.after(() => { console.warn = warn })
  const out = await complete({ task: 'chat', messages: [{ role: 'user', content: 'hi' }] })
  assert.equal(out.provider, 'groq')
})

test('a refused sign-in says to log in again and never echoes the refresh token', async (t) => {
  setup(t, { GOOGLE_APPLICATION_CREDENTIALS: userCred }, [['oauth2.googleapis.com/token', () => json({ error: 'invalid_grant' }, 400)]])
  await assert.rejects(googleAccessToken(), (e) => /gcloud auth application-default login/.test(e.message) && !e.message.includes('rtoken'))
})

test('with no credentials file and no env var, the error says to run the gcloud login', async (t) => {
  const saved = process.env.APPDATA, home = process.env.HOME
  setup(t, { HOME: dir, APPDATA: dir }, [])
  t.after(() => { process.env.HOME = home; saved === undefined ? delete process.env.APPDATA : (process.env.APPDATA = saved) })
  await assert.rejects(googleAccessToken(), /gcloud auth application-default login/)
})

test('Vertex stays off without VERTEX_PROJECT, so routes skip it', async (t) => {
  setup(t, { LLM_ROUTE_CHAT: 'vertex:google/gemini-3.6-flash' }, [])
  await assert.rejects(complete({ task: 'chat', messages: [{ role: 'user', content: 'hi' }] }), /No LLM provider configured/)
})

test('VERTEX_API_KEY: Gemini sends the key as x-goog-api-key and never asks Google for a token', async (t) => {
  const calls = setup(t, { VERTEX_PROJECT: '123456789012', VERTEX_LOCATION: 'asia-south1', VERTEX_API_KEY: 'vk-test', LLM_ROUTE_CHAT: 'vertex:google/gemini-3.5-flash' }, [GEMINI_OK])
  const out = await complete({ task: 'chat', messages: [{ role: 'user', content: 'hi' }] })
  assert.equal(out.text, 'hello from vertex')
  assert.equal(calls.length, 1) // no oauth2 call
  assert.equal(calls[0].url, 'https://asia-south1-aiplatform.googleapis.com/v1/projects/123456789012/locations/asia-south1/endpoints/openapi/chat/completions')
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'vk-test')
  assert.equal(calls[0].init.headers.Authorization, undefined)
  assert.ok(!calls[0].url.includes('vk-test')) // the key is a header, never in the URL (it would end up in logs)
})

test('VERTEX_API_KEY is not used for Claude, which needs an access token', async (t) => {
  const calls = setup(t, { VERTEX_PROJECT: 'p', VERTEX_API_KEY: 'vk-test', GOOGLE_APPLICATION_CREDENTIALS: userCred, LLM_ROUTE_CHAT: 'vertex-claude:claude-sonnet-5-5' },
    [TOKEN, [':rawPredict', () => json({ content: [{ type: 'text', text: 'ok' }] })]])
  await complete({ task: 'chat', messages: [{ role: 'user', content: 'hi' }] })
  const call = calls.find((c) => c.url.includes('aiplatform'))
  assert.equal(call.init.headers.Authorization, 'Bearer tok-1')
  assert.equal(call.init.headers['x-goog-api-key'], undefined)
})

test('Vertex Gemini asks for light thinking and adds headroom so thinking cannot cut the JSON off', async (t) => {
  const calls = setup(t, { VERTEX_PROJECT: 'p', VERTEX_API_KEY: 'vk', LLM_ROUTE_CHAT: 'vertex:google/gemini-3.5-flash' }, [GEMINI_OK])
  await complete({ task: 'chat', messages: [{ role: 'user', content: 'hi' }], maxTokens: 800, json: true })
  assert.equal(calls[0].body.reasoning_effort, 'low')
  assert.equal(calls[0].body.max_tokens, 800 + 2048)
  assert.deepEqual(calls[0].body.response_format, { type: 'json_object' })
})

test('the thinking level and headroom can be tuned from .env', async (t) => {
  const calls = setup(t, { VERTEX_PROJECT: 'p', VERTEX_API_KEY: 'vk', VERTEX_REASONING_EFFORT: 'medium', VERTEX_THINKING_HEADROOM: '4096', LLM_ROUTE_CHAT: 'vertex:google/gemini-3.5-flash' }, [GEMINI_OK])
  await complete({ task: 'chat', messages: [{ role: 'user', content: 'hi' }], maxTokens: 500 })
  assert.equal(calls[0].body.reasoning_effort, 'medium')
  assert.equal(calls[0].body.max_tokens, 4596)
})

test('non-Vertex providers get no reasoning_effort and their max_tokens unchanged', async (t) => {
  const calls = setup(t, { GROQ_API_KEY: 'gk', LLM_ROUTE_CHAT: 'groq:llama-3.3-70b-versatile' }, [['api.groq.com', () => json({ choices: [{ message: { content: 'x' } }] })]])
  await complete({ task: 'chat', messages: [{ role: 'user', content: 'hi' }], maxTokens: 800 })
  assert.equal(calls[0].body.reasoning_effort, undefined)
  assert.equal(calls[0].body.max_tokens, 800)
})

test('existing providers are unchanged: Groq still uses its key, not a Google token', async (t) => {
  const calls = setup(t, { GROQ_API_KEY: 'gk', LLM_ROUTE_CHAT: 'groq:llama-3.3-70b-versatile' }, [['api.groq.com', () => json({ choices: [{ message: { content: 'x' } }] })]])
  await complete({ task: 'chat', messages: [{ role: 'user', content: 'hi' }] })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].init.headers.Authorization, 'Bearer gk')
  assert.equal(calls[0].url, 'https://api.groq.com/openai/v1/chat/completions')
})

test('default routes: Vertex Gemini 3.5 Flash leads json, chat and reason, so a Vertex-only server is not left with empty routes', async () => {
  const { getRoute } = await import('../src/lib/llm.js')
  const saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]))
  ENV.forEach((k) => delete process.env[k])
  process.env.VERTEX_PROJECT = 'venvyora-demo'
  try {
    for (const task of ['json', 'chat', 'reason', 'vision', 'fast']) {
      const r = getRoute(task)
      assert.ok(r.length >= 2, `${task} has a Vertex route`)
      assert.deepEqual(r[0], { provider: 'vertex', model: 'google/gemini-3.5-flash' })
    }
    assert.ok(!getRoute('json').some((x) => x.provider === 'vertex-claude'))
  } finally {
    ENV.forEach((k) => (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k])))
  }
})
