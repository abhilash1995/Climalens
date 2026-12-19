# ClimaLens PRD: Interactive Climate API Explorer & Risk Translator

**Owner:** Product · **Status:** v0.1 (first working build) · **Stack:** React + Vite + Tailwind, Leaflet/OSM, Open-Meteo (keyless)

## 1. Problem statement

Environmental data APIs return payloads like `{"pm2_5": 110.6, "us_aqi": 158, "grass_pollen": null}`. Integration developers read that fluently; enterprise buyers in a sales demo do not. The demo stalls at "so what does this mean for my clinic / my crews / my city?", and the value of the API is never connected to an operational decision. Teams then improvise translations with an LLM, which can silently re-rate risk, the one thing a safety product cannot get wrong.

**Goal:** in under 60 seconds of a live demo, show the *same* live payload as (a) a trustworthy, rule-based risk severity, (b) a 3-bullet operational brief for the buyer in the room, and (c) the exact API call a developer would integrate.

## 2. Target personas

| | Enterprise Buyer (economic / operational) | Integration Developer (technical evaluator) |
|---|---|---|
| Examples | Clinic network ops lead, logistics safety manager, smart-city program director | Backend / data engineer at the buyer, solutions engineer |
| Job to be done | "Tell me what to do today, and why I can trust it." | "Show me the exact request, response shape, latency and edge cases." |
| Success signal | Asks for a pilot scoped to their persona | Copies a snippet and runs it in their own environment |
| Surface | Risk banner, persona toggle, 24-h trend | Developer API Inspector drawer |

Buyer sub-personas served by the translator: **Healthcare (Asthma & Allergy Care)**, **Outdoor Workforce & Logistics**, **Smart City Operations**.

## 3. Deterministic-vs-AI safety trade-off

| Decision | Deterministic rules (chosen for severity) | LLM (allowed only for phrasing) |
|---|---|---|
| Correctness | Auditable against US EPA AQI breakpoints (2024 PM rule) and WHO 2021 guidelines | Can hallucinate a category or a number |
| Reproducibility | Same payload in, same severity out, unit-tested | Non-deterministic |
| Explainability | Audit trail lists every sub-index and the max rule | Opaque |
| Cost / latency / keys | Free, instant, zero keys | Needs a key or local model, 1-10 s (OpenRouter's free router keeps cost at zero but picks a different model per request, which the guardrail absorbs) |
| Tone per persona | Good but templated | Better |

**Policy:** severity, primary driver and every number come from code. The LLM is optional (BYOK Gemini, OpenRouter or local Ollama), receives the deterministic result as a locked input, and its output passes a guardrail that rejects any response that drops the severity, introduces another category, softens it ("moderate risk" when Unhealthy), or contains a number not present in the data. On rejection the rule-based brief is shown with the reason. Failure mode is always "less eloquent", never "less safe".

**Scoring rule (conservative by design):** for each pollutant take the higher of the EPA sub-index computed from the current concentration and Open-Meteo's own US AQI sub-index (a 24-h / 8-h rolling value); overall AQI is the max across pollutants and Open-Meteo's composite. When every input is `null`, severity is "Not assessed", never guessed. Hourly ozone is indexed only from 125 ppb (EPA 1-hour table); below that, the rolling 8-hour sub-index is used, because an hourly value is not an 8-hour average.

## 4. User stories and acceptance criteria

1. **Explore any location.** As a buyer, I click anywhere on the map or a city preset and see live conditions.
   - AC: a click drops a pin and fires the Air Quality and Weather calls in parallel; presets exist for Bengaluru, New Delhi, London, San Francisco, Tokyo, Mumbai; search accepts city names (Open-Meteo Geocoding) and `lat, lon`; wrapped longitudes are normalised to [-180, 180).
2. **Trust the severity.** As a buyer, I see one of Good / Moderate / Unhealthy for Sensitive Groups / Unhealthy / Very Unhealthy / Hazardous and the primary driver pollutant.
   - AC: computed only by `src/engine`; an audit trail shows each sub-index; unit tests pin known payloads (e.g. New Delhi capture → AQI 190, Unhealthy, PM2.5).
3. **Get my brief.** As a buyer, I toggle Healthcare / Workforce / Smart City and get 3 bullets that cite the same severity.
   - AC: switching persona never refetches or changes severity; bullets work with zero keys; optional AI phrasing shows "passed guardrail" or the rejection reason.
4. **See the next 24 hours.** As a buyer, I see a PM2.5 and US AQI trend with the WHO PM2.5 line.
   - AC: nulls render as gaps; when the forecast escalates a category, the Smart City brief names the peak and time.
5. **Integrate it.** As a developer, I open the Inspector and copy a working call.
   - AC: shows exact URL, HTTP status badge, latency (ms), size, highlighted JSON; cURL, Python `requests` and JS `fetch` snippets are populated with the pinned lat/lon and match the URL the app fetched.
6. **Never crash on gaps.** As anyone, I see "N/A for region" for null metrics.
   - AC: pollen outside Europe, missing weather (e.g. HTTP 429), all-null points, and 10 s timeouts each render a clear state with Retry where relevant.

## 5. Non-goals (v0.1)

- Not a medical, occupational-safety or regulatory compliance tool; no diagnosis or legal thresholds beyond the cited public scales.
- No backend, accounts, persistence of user data, alerting or notifications.
- No historical analytics beyond the next-24-h forecast; no EPA NowCast (rolling 12-h weighting).
- No commercial-scale traffic: Open-Meteo's free tier is for non-commercial use; production use needs their paid API key.
- No server-side LLM proxy; BYOK keys stay in the browser.

## 6. Success metrics (for a real rollout)

Demo-to-pilot conversion by persona · time-to-first-successful-call for developers (snippet copy → 200) · % of AI phrasing rejected by the guardrail (target < 5%, investigated weekly).
