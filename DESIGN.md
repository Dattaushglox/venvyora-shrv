# Venvyora design system

**Black is the only accent, and colour only ever means something.**
References: the monochrome glass "Coders / Management" dashboard (for the app) and our Tenzyl landing page (for the dark editorial pages).
Tokens: `client/src/styles/index.css` · components: `client/src/components/ui/index.jsx` · live sheet: `/app/design`.

## Principles

1. **Two surfaces, one system.** *Desk* (the app) is light: a bone frame, white cards and ink type. *Stage* (the landing page and the login page's left panel) is near-black with ivory type. The rules are the same, reversed.
2. **Colour carries meaning, never decoration.** Green = money in, saved, healthy. Amber = needs review. Red = something is wrong. Everything else is greyscale.
3. **One hero per screen.** Each screen gets exactly one black (`InkCard`) card, for the AI or the most important thing.
4. **Hairlines, not shadows.** Cards are white with a 1 px border. Depth comes from the frame.
5. **Numbers are the product.** Use tabular digits (`num` class), Indian grouping (₹8,42,300) and a unit on every figure.
6. **Honest UI.** Show which engine or model did the work, how confident it is, and why something was flagged. Never show fake success.

## Colour tokens

| Token | Hex | Use |
|---|---|---|
| `canvas` | #e7e7ea | Page background behind the app frame |
| `frame` | #f3f3f5 | The big rounded app frame |
| `sheet` | #ffffff | Cards, inputs |
| `wash` | #f7f7f8 | Hover rows, inset areas |
| `rule` / `rule-2` | #e7e7eb / #d8d8de | Hairlines / input borders |
| `ink` | #0e0e10 | Text, active nav, primary button, the hero card |
| `ink-2` | #4b4b53 | Secondary text |
| `ink-3` | #8b8b94 | Captions, placeholders |
| `up` | #2f7a52 | Money in, success, connected |
| `warn` | #a06a1e | Flagged, needs review, unsure |
| `down` | #b3443a | Errors, notification dot |
| `night` / `-2` / `-3` | #0b0b0c / #131315 / #1b1b1e | Stage backgrounds and cards |
| `ivory` / `-2` / `-3` | #f2f0eb / #b6b4ae / #7c7a75 | Text on Stage |

Use them as Tailwind classes (`bg-ink`, `text-ink-3`, `border-rule`, `text-up`). Never write a raw hex in a component.

## Typography

| Role | Font | Size / weight |
|---|---|---|
| Display (landing) | Geist | 92–150 px / 450, tracking −4.5% |
| Emphasis line | Instrument Serif *italic* | same size as the line above |
| Page title (app) | Geist | 40 px / 400, tracking −4.5% |
| Card title | Geist | 15 px / 500 |
| Body | Geist | 14–15 px |
| Meta / caption | Geist | 12–13 px, `ink-3` |
| Figures | Geist, tabular (`num`) | 22–36 px / 400 |
| Technical meta | Geist Mono (`mono`) | 11 px |

The fonts are bundled with the app, so nothing loads from Google Fonts. Serif italic is used only for the second line of a big headline or for the user's name on the login page.

## Shape, space, motion

- Radius: frame 28 px, cards 22, inputs 14. Buttons, nav items and chips are full pills.
- Spacing: 4 px grid. Card padding is 20–24 px and the gap between cards is 16 px.
- Icons: `lucide-react`, 15–18 px, stroke 1.7.
- Motion: one ease, `cubic-bezier(.16,1,.3,1)`, 200–700 ms. Headlines rise out of a mask (GSAP). All motion stops when the user has turned on reduced motion.

## Components (`components/ui`)

`Card` · `InkCard` (hero; `silk` adds the line texture) · `CardHead` · `Button` (`ink`, `white`, `ghost`, `invert`) ·
`Circle` (round icon holder; `ink` = black) · `IconButton` · `Badge` (`ink`, `soft`, `up`, `warn`, `down`) · `Input` ·
`Progress` · `Stat` · `Segmented` · `Avatars` · `Empty` · `PageHeader` (subtitle + actions; titles live in the shell).

## Screens

**Landing `/`** (`pages/landing/`). Nav that blurs on scroll → hero → scroll story → bento → build facts → closing CTA → footer.
- Hero: "Test the idea," in Geist, then "*before the money.*" in serif. The right side is `Device.jsx`, a live mini-app of a sample cloud kitchen that cycles Describe → Source → Stress → Explain.
- Scroll story: four steps; the same device sticks beside them and changes as each step reaches the middle of the screen.
- Bento: six tiles with diagrams from `Diagrams.jsx` (assumption sheet, fan chart, tornado, stress lab, Evidence Score, AI router).
- Build facts: 2,000 futures · 36 months · 6 AI providers · 0 numbers the AI makes up.

**Login `/login`**. A split screen.
- Left (Stage): a greeting for the time of day, which adds the user's name in serif as they type it. A feed of simulated futures adds a row every 2.6 s (green = break-even, red = cash out); it blurs while the password field is focused.
- Right (Desk): a sliding Sign in / Create account tab, an `@` username field, password show/hide, a caps-lock warning, a strength meter, an error message that shakes, and a green success state.

**App shell**. One rounded frame on the canvas. A 212 px sidebar built from `client/src/features/*/index.js`. The top bar has a 40 px title, then pills for the data source, the current idea (survival % · evidence %, click to switch ideas), **New idea**, the bell and the inbox.

**Overview `/app`**: the ink hero card is the survival probability with a dark fan chart. Beside it: three futures and the Evidence Score with the next three experiments. Below: four stat cards (break-even, runs out in year one, capacity bottleneck, revenue at month 12), the tornado and the idea with competitors.

**Assumptions**: one table, sorted by impact. Low / likely / high inputs keep low ≤ likely ≤ high. Source badges: You (grey), AI guess (amber), Benchmark (grey), Tested (green), Sample (amber). Editing an AI guess makes it yours; only an experiment makes it Tested.

**Simulator**: decisions (sliders) and the stress lab on the left; the ink card is survival; charts switch between cash range, survival and three futures; the decision map is a heatmap (green = survives, amber = coin flip, red = runs out) with the best cell ringed and the current plan dashed.

**What kills you**: tornado (red = bad end, green = good end), shocks one at a time, bottleneck card, and the ink pre-mortem panel.

**Validation**: the ink card is the Evidence Score. Experiments are cards with cost, days and a pass rule; recording a result shows survival and evidence before → after.

**Investor report**: an A4 memo. The print CSS hides the app chrome, so Download PDF gives a clean PDF.

## Words

- Short and specific: "10 flagged for review", not "Potential anomalies detected!".
- Say what happens and why: "Hidden while you type your password".
- No emoji, no exclamation marks, no "AI-powered", no "seamless".
- An error says what to do next.

## Don't

- No gradient blobs, glows, neon or purple-to-blue gradients, and no emoji icons.
- No second accent colour. For emphasis, use ink, size or weight.
- No invented numbers. A figure is either from data or labelled sample.
- No new card styles. Use `Card` or `InkCard`.
