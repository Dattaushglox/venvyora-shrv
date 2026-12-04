# Venvyora — setup & deploy checklist

Do Part A once on one laptop, Part B once for the team, Part C as a dry run today.
Settings → **System status** in the app tells you exactly what's still missing.

---

## A. Keys and services (≈15 min)

1. **Supabase** → https://supabase.com/dashboard → New project (region: Mumbai).
   - SQL Editor → paste `supabase/schema.sql` → Run. Safe to run again later.
   - Authentication → Sign In / Providers → Email: **turn off "Confirm email"** (usernames use a hidden email, so confirmation mails can't arrive).
   - Project Settings → API → copy **Project URL**, **anon key**, **service_role key**.
2. **Groq** → https://console.groq.com/keys → create key (free, fast).
3. **Gemini** → https://aistudio.google.com/apikey → create key (free tier; this one reads receipts).
4. Fill the env files (copy from the `.env.example` next to each):

   `client\.env`
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
   `server\.env`
   ```
   SUPABASE_URL=https://xxxx.supabase.co
   SUPABASE_ANON_KEY=eyJ...
   SUPABASE_SERVICE_ROLE_KEY=eyJ...      # server only, never in client/.env
   GROQ_API_KEY=gsk_...
   GEMINI_API_KEY=AIza...
   ```
5. Run `setup.bat` once (installs Node + Python packages), then `npm run dev` from the `venvyora` folder.
6. Open http://localhost:5173 → sign up → **Settings → System status**. Every row should be green. Press **Send a test prompt**.
7. **Import → Use the sample statement**. Expect 961 rows, 10 flagged, every step marked "ML service".

Model IDs checked on Dec 5 2026: Groq `openai/gpt-oss-120b` and `openai/gpt-oss-20b` are live (`llama-3.3-70b-versatile` was retired);
Gemini `gemini-3.6-flash` is the stable Flash. Change any of them in `server\.env` (`LLM_ROUTE_*`) without touching code.

## B. GitHub (≈5 min)

```bash
cd venvyora
git init && git add . && git commit -m "Venvyora starter"
gh repo create midnight-syntax/venvyora --private --source . --push     # or create it on github.com and push
```
`.env` files are git-ignored — share keys over DM, never commit them.

**Team flow for the day:** everyone branches from `main` (`feat/import-ui`, `feat/ml-score` …), pushes often,
one person merges. Pull `main` before starting anything new. Don't share one branch.

## C. Deploy dry run (≈20 min, do it today so tonight is a redeploy)

1. **Backend on Render** → https://dashboard.render.com → New → **Blueprint** → pick the repo.
   `render.yaml` creates `venvyora-api` (Node) and `venvyora-ml` (Python). Paste the secrets when asked.
   After the first deploy, set on `venvyora-api`:
   - `ML_SERVICE_URL` = the `venvyora-ml` URL (e.g. `https://venvyora-ml.onrender.com`)
   - `CLIENT_ORIGIN` = your Vercel URL from step 2
2. **Frontend on Vercel** → https://vercel.com/new → import the repo → **Root Directory: `client`**.
   Environment variables:
   ```
   VITE_SUPABASE_URL=...
   VITE_SUPABASE_ANON_KEY=...
   VITE_API_URL=https://venvyora-api.onrender.com
   ```
3. Supabase → Authentication → URL Configuration → add the Vercel URL to **Redirect URLs** (needed for Google sign-in later).
4. Open the Vercel URL → System status → all green.

### Before you present
- Render's free services **sleep after 15 minutes idle and take about a minute to wake**. Open
  `…/api/health` and `…/health` on both services 2 minutes before the demo, or demo from localhost.
- Keep the demo account (`demo` / `demo123`, works without Supabase) as a fallback login.
- Record a 2-minute backup video of the full flow in case the venue Wi-Fi fails.

---

## What's built (PS-agnostic)

| Screen | What it does | Works without keys? |
|---|---|---|
| Import | CSV → parse → categorise → AI fixes unclear rows → anomaly check → save | Yes (in-browser fallback, no AI step) |
| Transactions | Filter, search, flagged reasons, export CSV | Yes |
| Scan receipt | Photo → vendor, date, GSTIN, tax, line items → editable → save | Needs `GEMINI_API_KEY` |
| Assistant | Streams answers grounded in your imported figures | Needs one LLM key |
| Reports | A4 report, charts, flagged table, summary; **Download PDF** = browser print → Save as PDF | Yes (AI rewrite needs a key) |
| System status | Live check of frontend, API, DB, LLMs, ML + test prompt | — |

Sample data: `ml-service/scripts/generate_transactions.py` (`--months`, `--seed`, `--out`).
It writes the statement plus `*_answers.csv` listing the 10 planted anomalies, so you can show the detector catches all of them.
