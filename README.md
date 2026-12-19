# ClimaLens · Interactive Climate API Explorer & Risk Translator

![ClimaLens Demo](./docs/demo.gif)

> _45-second demo GIF goes here: click New Delhi → severity + driver appear → toggle the three personas → open the Developer API Inspector and copy the Python snippet._

**ClimaLens turns a raw air-quality JSON payload into a decision a non-technical buyer can act on, without letting an AI decide how dangerous the air is.**

**Live demo:** https://abhilash1995.github.io/Climalens/

Live data from [Open-Meteo](https://open-meteo.com/) (free, keyless) on a Leaflet + OpenStreetMap map. 100% client-side. No API keys required.

---

## The PM case study

### Problem
Climate-data APIs sell to two audiences at once. The **integration developer** reads `{"pm2_5": 110.6, "us_aqi": 158}` and is satisfied. The **enterprise buyer** (a clinic network, a logistics operator, a city) sees numbers, not outcomes, and the demo loses momentum. The tempting fix, "let an LLM explain it", introduces the one failure a safety product can't afford: a model that quietly calls Unhealthy air "moderate".

### What I built
| Capability | Who it's for | Why it matters in a demo |
|---|---|---|
| Click-anywhere map + 6 city presets + geocoding search | Both | Prospects test *their* city live, not a canned screenshot |
| Deterministic risk engine (US EPA AQI + WHO 2021) | Buyer | One severity, one primary driver, with an audit trail |
| 3-way persona translator (Healthcare · Outdoor Workforce · Smart City) | Buyer | Same payload, three operational briefs in their language |
| Optional BYOK AI phrasing (Gemini API, OpenRouter or local Ollama) behind a guardrail | Buyer | Better tone, zero change in risk |
| Developer API Inspector (URL, status, latency, JSON, cURL/Python/JS) | Developer | Time-to-first-call in seconds, with the pinned lat/lon prefilled |

### Why severity is hard-coded and the LLM only writes sentences
Risk classification is a **safety-critical, auditable** decision; phrasing is a **communication** decision. They get different tools:

- **Severity is code.** `src/engine/` implements the US EPA AQI breakpoints (including the 2024 PM2.5 revision) and WHO 2021 guideline ratios. For each pollutant it takes the *more protective* of the EPA sub-index computed from the live concentration and Open-Meteo's own rolling-average sub-index; the overall AQI is the maximum. Same input, same output, covered by unit tests on real captured payloads. If every input is `null`, the app says *Not assessed* instead of guessing.
- **The LLM never sees an open question.** It receives the locked severity, a fact sheet and the rule-based draft, and is told to rewrite for clarity only.
- **A guardrail verifies, it doesn't trust.** Model output is rejected if it drops the severity label, introduces a different category, softens it ("moderate risk" when the truth is Unhealthy) or contains any number that isn't in the data. On rejection the rule-based brief stays on screen with the reason. The worst case is a less elegant sentence, never a wrong risk level.
- **It degrades to zero cost.** With no key, the deterministic translator is the product. AI is an enhancement, not a dependency.

### Edge cases found while building (from live Open-Meteo calls on 2026-12-18)
- **Pollen is Europe-only.** All six pollen variables are `null` for Bengaluru, New Delhi, Mumbai, Tokyo and San Francisco; London returns `0.0` (off-season). The UI shows **"N/A for region"** for `null` and "None / off-season" for `0`.
- **Instant vs rolling AQI can disagree a lot.** Tokyo: current PM2.5 of 33.2 µg/m³ indexes to ~95, while Open-Meteo's PM2.5 sub-index (rolling average) is 145. The engine takes the higher value and shows both in the audit trail.
- **Forecast escalation.** Mumbai was Unhealthy for Sensitive Groups (131) with the next-24-h US AQI peaking at 205 (Very Unhealthy). The Smart City brief calls out the peak and time.
- **Rate limits come back as JSON.** Open-Meteo answers `{"error": true, "reason": "..."}` (for example on a shared IP that hits the daily limit). Weather failing does not block the air-quality view; air-quality failing shows a retryable error.
- **Geocoding "no match" omits `results` entirely**, rather than returning an empty array.
- **Gases arrive in µg/m³; EPA breakpoints are in ppb.** Ozone and NO₂ are converted at 25 °C / 1 atm before indexing.
- **Hourly ozone follows EPA's method, not the 8-hour table.** An hourly reading isn't an 8-hour average, so it gets an index only from 125 ppb (EPA's 1-hour table); below that, Open-Meteo's rolling 8-hour ozone sub-index is used. Scoring one hour against the 8-hour table had pushed a live Mumbai reading (222 µg/m³ ozone) to 208, Very Unhealthy; EPA's method gives 155, Unhealthy, driven by PM2.5.

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (no backend)"]
    UI[Map · Search · Presets] -->|lat, lon| Hook[useLocationData<br/>parallel fetch · 10 s timeout · abort stale]
    Hook --> Engine[Risk Engine<br/>EPA AQI + WHO 2021<br/>deterministic]
    Engine --> Banner[Severity + Primary Driver<br/>+ audit trail]
    Engine --> Metrics[Metric strip · 24 h trend · pollen]
    Engine --> Rules[Rule-based Persona Translator]
    Rules -->|locked severity + facts + draft| LLM{{Optional BYOK LLM<br/>Gemini API / OpenRouter / Ollama}}
    LLM --> Guard[Guardrail validator]
    Guard -->|pass| Brief[3-bullet brief]
    Guard -->|reject: show reason| Rules
    Rules --> Brief
    Hook --> Inspector[Developer API Inspector<br/>URL · status · latency · JSON · snippets]
  end
  Hook -->|GET| AQ[(Open-Meteo<br/>Air Quality API)]
  Hook -->|GET| WX[(Open-Meteo<br/>Forecast API)]
  UI -->|GET| GEO[(Open-Meteo<br/>Geocoding API)]
  UI --> OSM[(OpenStreetMap tiles)]
```

```
src/
├── config/        endpoints, variables, preset cities
├── lib/           HTTP client (timeouts, telemetry), Open-Meteo URL builders, formatting
├── engine/        thresholds.js (EPA/WHO tables) · riskEngine.js (pure, tested)
├── translator/    personas · rule-based translator · LLM providers + guardrail
├── snippets/      cURL / Python / JS generators (same params as the live call)
├── hooks/         data fetching, BYOK settings, shareable URL hash
├── components/    Map, search, banner, metrics, chart, pollen, persona, inspector, settings
└── test/          62 tests: engine math, translator, guardrail, snippets, OpenRouter, full-app flows
```

---

## Run it locally (one command)

Requires Node 20.19+ (or 22.12+).

```bash
npm install && npm run dev
```

Open http://localhost:5173. Other scripts: `npm test` (Vitest + Testing Library, uses real captured payloads, no network), `npm run build`, `npm run preview`.

Shareable demo links: `http://localhost:5173/#lat=28.6139&lon=77.209&persona=workforce`.

### Optional AI rewording (BYOK)
Open **⚙ Settings** → tick **Use AI to reword the buyer brief**. The severity score never comes from AI; the badge on the score card says so.
- **Gemini API:** paste a key from Google AI Studio. Default model id `gemini-3.8-flash` (editable; `gemini-4-argon`, `gemini-3.6-flash`, `gemini-3.5-flash-lite` are suggested). The key stays in your browser (session storage unless you tick "remember").
- **OpenRouter (one key, hundreds of models):** paste a key from openrouter.ai, then **Test key** to see its label, credit left and free-model requests left today (uses `GET /api/v1/key`, no credits spent). The default model `openrouter/free` routes each request to a free model that supports structured output, at zero cost, and the brief shows which model answered. Requests ask for low, hidden reasoning (`reasoning: {effort: "low", exclude: true}`) with a 4,000-token budget, because free reasoning models otherwise spend a small budget thinking and return an empty reply; if that still happens, ClimaLens retries once with a larger budget. **Load live model list** pulls OpenRouter's public catalog and lists only text models that support JSON output, free ones first. Use a dedicated key with a small credit limit, since it lives in the browser. Free models are limited to about 20 requests a minute and 50 a day on accounts with under 10 credits purchased (per OpenRouter's limits page).
- **Ollama (fully local, free):** `ollama pull llama3.2`, then start Ollama with your app's origin allowed, e.g. `OLLAMA_ORIGINS=http://localhost:5173 ollama serve`.

## Deploy free on GitHub Pages (how the live demo runs)

`.github/workflows/deploy-pages.yml` runs on every push to `main`: `npm ci` → `npm test` → `npm run build` with `BASE_PATH=/<repo-name>/`, then publishes the build both to the `gh-pages` branch and as a Pages artifact. That way it works with either **Settings → Pages → Source** option: **Deploy from a branch** (`gh-pages`, `/ (root)`) or **GitHub Actions**. The app uses hash-based state, so no SPA 404 fallback is needed.

To build for a sub-path yourself: `BASE_PATH=/Climalens/ npm run build`.

## Deploy free on Vercel

**Dashboard:** push this repo to GitHub → [vercel.com/new](https://vercel.com/new) → import the repo. Vercel detects Vite; keep the defaults (build `npm run build`, output `dist`) → Deploy.

**CLI:**
```bash
npx vercel          # preview deployment
npx vercel --prod   # production
```
No environment variables are needed. If you use Ollama with a deployed site, add that origin to `OLLAMA_ORIGINS` (for the live demo: `OLLAMA_ORIGINS=https://abhilash1995.github.io`). Gemini and OpenRouter keys are entered by each visitor in Settings; never bake a key into the build.

---

## Data, licences and limits
- Air quality, weather and geocoding: [Open-Meteo](https://open-meteo.com/) (CAMS models), CC BY 4.0. Free for **non-commercial** use; commercial use needs Open-Meteo's paid API.
- Map tiles: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors; respect the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) (switch to a hosted tile provider for heavy traffic).
- ClimaLens is a screening and demo tool, not medical, occupational-safety or regulatory advice.

## Roadmap
EPA NowCast for PM (12-h weighted) · CSV/PDF export of the brief · persona packs as JSON so sales engineers can add verticals without code · Lighthouse CI.

## License
MIT
