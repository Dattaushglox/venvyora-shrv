import { createClient } from '@supabase/supabase-js'

// Placeholder values (from an old .env.example) count as "not configured".
const real = (v) => v && !/YOUR-PROJECT|your-anon/i.test(v)
const url = real(import.meta.env.VITE_SUPABASE_URL) ? import.meta.env.VITE_SUPABASE_URL : ''
const anon = real(import.meta.env.VITE_SUPABASE_ANON_KEY) ? import.meta.env.VITE_SUPABASE_ANON_KEY : ''

// If env isn't filled yet the app runs in DEMO mode (mock data, no login) —
// so designers can work on UI before the backend is wired.
export const supabase = url && anon ? createClient(url, anon) : null
export const isDemo = !supabase
