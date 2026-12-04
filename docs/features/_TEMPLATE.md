# Feature brief: <name>

> Copy to `docs/features/<id>.md`. Product writes sections 1–3 before any code; the Claude session reads this first.

**Owner:** <person> · **Claude account:** #<n> · **Branch:** `feat/<id>` · **Status:** not started / building / in review / merged

## 1. Goal

One sentence: who uses it, what they get, why it matters for the problem statement.

## 2. Demo path (what judges will see, step by step)

1. …
2. …
3. …

## 3. Acceptance criteria

- [ ] …
- [ ] Empty state, and a clear message when the API / ML / AI key is missing
- [ ] Works at 1440 px and 1100 px; `npm run build` passes

## 4. Files this feature owns

- `client/src/features/<id>/`
- `server/src/features/<id>/` (if it has API routes)
- `ml-service/app/features/<id>.py` (if it has ML)
- `supabase/migrations/NNN_<id>.sql` (if it has tables)

## 5. API contract

### `POST /api/<id>/<route>`

Request:
```json
{ }
```
Response 200:
```json
{ }
```
Errors: `400 { "error": "…" }` when …

## 6. Data

| Table | Columns | Notes |
|---|---|---|
| | | RLS: own rows |

## 7. AI / ML

- Prompt(s): what goes in, what JSON comes out (schema), which task route (`fast` / `chat` / `reason` / `json` / `vision`).
- ML: inputs, outputs, how we prove it works (test data, expected result).

## 8. Out of scope

- …
