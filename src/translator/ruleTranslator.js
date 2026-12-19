import { hourLabel } from '../lib/format.js';
import { personaById } from './personas.js';

const fmt = (n, d = 0) => (n === null || n === undefined ? 'n/a' : Number(n).toFixed(d));
const PARTICULATE = new Set(['pm2_5', 'pm10']);

function driverText(a) {
  return a.primaryDriver ? a.primaryDriver.name : 'the composite index';
}

function aqiTag(a) {
  return `US AQI ${a.overallAqi}, driven by ${driverText(a)}`;
}

function trendSentence(a) {
  const { peakPm25, peakAqi } = a.trend;
  if (!peakPm25 && !peakAqi) return 'Hourly forecast is N/A for region.';
  if (peakPm25) {
    return `PM2.5 is forecast to peak at ${fmt(peakPm25.value, 1)} µg/m³ around ${hourLabel(peakPm25.time)} (next 24 h).`;
  }
  return `US AQI is forecast to peak at ${peakAqi.value} around ${hourLabel(peakAqi.time)} (next 24 h).`;
}

// ---------------------------------------------------------------- Healthcare
const HC_ADVISORY = [
  (a) => `Patient advisory: air quality is Good (${aqiTag(a)}); no pollution-driven advisory for asthma or COPD patients.`,
  (a) => `Patient advisory: Moderate (${aqiTag(a)}); unusually sensitive patients may notice symptoms, so standard asthma action plans apply.`,
  (a) => `Patient advisory: Unhealthy for Sensitive Groups (${aqiTag(a)}); advise asthma, COPD, cardiac, pediatric and older patients to limit prolonged outdoor exertion and carry rescue inhalers.`,
  (a) => `Patient advisory: Unhealthy (${aqiTag(a)}); send proactive outreach to high-risk patients to stay indoors with windows closed and follow their asthma action plans.`,
  (a) => `Patient advisory: Very Unhealthy / Hazardous (${aqiTag(a)}); start high-risk patient outreach now and advise everyone to avoid outdoor activity and use filtered indoor air.`,
];
const HC_READINESS = [
  'Clinic readiness: business as usual; no surge staffing indicated.',
  'Clinic readiness: normal staffing; keep nebulizer and spacer stock at baseline.',
  'Clinic readiness: expect a modest rise in respiratory visits; confirm bronchodilator, nebulizer and spacer stock and brief triage nurses.',
  'Clinic readiness: plan for more respiratory and cardiac visits over the next 24-48 h; add triage capacity and pre-stage rescue medication.',
  'Clinic readiness: activate the respiratory surge protocol; extend tele-triage hours, pre-stage oxygen and bronchodilators, and run HEPA filtration in waiting areas.',
];
function hcAllergy(a) {
  const { available, top } = a.pollen;
  let pollen;
  if (!available) pollen = 'Allergy watch: pollen data is N/A for region (Open-Meteo pollen covers Europe only), so use local pollen counts.';
  else if (!top || top.value === 0) pollen = 'Allergy watch: modelled pollen is zero (off-season).';
  else if (top.band === 'High' || top.band === 'Very High')
    pollen = `Allergy watch: ${top.name} pollen is ${top.band} (${fmt(top.value, 1)} grains/m³); expect hay-fever and allergic-asthma calls.`;
  else pollen = `Allergy watch: pollen is ${top.band} (top: ${top.name}, ${fmt(top.value, 1)} grains/m³).`;
  return `${pollen} ${trendSentence(a)}`;
}

// ------------------------------------------------------------ Outdoor workforce
const WF_SHIFTS = [
  (a) => `Crew shifts: no air-quality restrictions (${aqiTag(a)}).`,
  (a) => `Crew shifts: normal schedules; let workers with asthma or heart conditions self-pace (${aqiTag(a)}).`,
  (a) => `Crew shifts: rotate heavy outdoor tasks and add rest breaks for sensitive workers (${aqiTag(a)}).`,
  (a) => `Crew shifts: cut prolonged heavy exertion, rotate crews hourly and move non-essential outdoor work indoors (${aqiTag(a)}).`,
  (a) => `Crew shifts: suspend non-essential outdoor work; essential crews only, with supervisor sign-off (${aqiTag(a)}).`,
];
function wfPpe(a) {
  const i = a.severity.index;
  const key = a.primaryDriver?.key;
  if (i <= 1) return 'PPE: no respirator requirement; offer masks on request.';
  if (key && !PARTICULATE.has(key)) {
    const gasTip =
      key === 'ozone'
        ? 'schedule heavy work for early morning, before the afternoon ozone peak'
        : 'keep crews away from heavy-traffic corridors and idling vehicles';
    return `PPE: N95 masks do not filter ${a.primaryDriver.name}; reduce exertion and ${gasTip}.`;
  }
  return [
    null,
    null,
    'PPE: offer NIOSH-approved N95 respirators to sensitive workers and anyone who asks.',
    'PPE: require fitted N95 respirators for outdoor shifts longer than 1 hour.',
    'PPE: N95 respirators mandatory outdoors under a respiratory protection program; cap exposure time.',
  ][i];
}
function wfHydration(a) {
  const { feelsLike, band } = a.heat;
  const parts = [];
  if (!a.weather.available || feelsLike === null) {
    parts.push('Hydration: weather data N/A, so follow the standard heat-stress plan.');
  } else if (band === 'Danger' || band === 'Extreme Danger') {
    parts.push(`Hydration: feels like ${fmt(feelsLike)}°C (${band}); enforce work-rest cycles, water every 15 min and shaded recovery.`);
  } else if (band) {
    parts.push(`Hydration: feels like ${fmt(feelsLike)}°C (${band}); water every 20 min and shaded breaks.`);
  } else {
    parts.push(`Hydration: feels like ${fmt(feelsLike)}°C, no heat-stress band; standard water breaks.`);
  }
  if (a.uv.value !== null && a.uv.value >= 6) {
    parts.push(`UV ${fmt(a.uv.value, 1)} (${a.uv.band}): sunscreen, long sleeves and brimmed hats.`);
  }
  const pm10 = a.pollutants.find((p) => p.key === 'pm10');
  if (a.weather.wind !== null && a.weather.wind >= 30 && (pm10?.subIndex ?? 0) > 50) {
    parts.push(`Wind ${fmt(a.weather.wind)} km/h can lift dust: eye protection on open sites.`);
  }
  return parts.join(' ');
}

// --------------------------------------------------------------- Smart city
const SC_ADVISORY = [
  (a) => `Public advisory: none required (${aqiTag(a)}).`,
  (a) => `Public advisory: optional low-key notice for sensitive residents (${aqiTag(a)}).`,
  (a) => `Public advisory: trigger a sensitive-groups alert on city channels and school and elder-care networks (${aqiTag(a)}).`,
  (a) => `Public advisory: issue a citywide health alert across SMS, signage and social media advising less outdoor activity (${aqiTag(a)}).`,
  (a) => `Public advisory: issue an emergency air-quality alert, open clean-air shelters and tell schools to keep activities indoors (${aqiTag(a)}).`,
];
const SC_HOTSPOT = {
  pm2_5: 'Hotspot response: dispatch inspections for open burning, waste fires and diesel sources; deploy mist cannons at hotspots.',
  pm10: 'Hotspot response: step up road sweeping and water spraying, and enforce dust covers on construction sites.',
  ozone: 'Hotspot response: message residents to refuel and mow after dusk and boost transit frequency through the afternoon peak.',
  nitrogen_dioxide: 'Hotspot response: retime signals and divert heavy vehicles on congested corridors; enforce anti-idling near schools.',
};
function scHotspot(a) {
  if (a.severity.index <= 1) return 'Hotspot response: routine sensor monitoring; no field deployment needed.';
  return SC_HOTSPOT[a.primaryDriver?.key] ?? 'Hotspot response: deploy field teams to the highest-reading monitoring zones.';
}
function scForecast(a) {
  const { peakAqi, peakSeverity } = a.trend;
  if (!peakAqi || !peakSeverity) return `Next 24 h: hourly forecast is N/A for region; re-check at the next update.`;
  if (peakSeverity.index > a.severity.index) {
    return `Next 24 h: US AQI is forecast to reach ${peakAqi.value} (${peakSeverity.label}) around ${hourLabel(peakAqi.time)}; pre-stage that escalation playbook now.`;
  }
  return `Next 24 h: no escalation beyond ${a.severity.label} forecast (peak US AQI ${peakAqi.value} around ${hourLabel(peakAqi.time)}); review at the next update.`;
}

/**
 * Deterministic persona translation: same payload + same severity in, same 3 bullets out.
 * @returns {{ persona, headline, bullets: string[], severityLabel, allowedSeverityLabels: string[] } | null}
 */
export function translateRuleBased(personaId, assessment, placeName = 'this location') {
  if (!assessment?.available) return null;
  const a = assessment;
  const i = a.severity.index;
  const persona = personaById(personaId);
  let bullets;
  if (persona.id === 'healthcare') bullets = [HC_ADVISORY[i](a), HC_READINESS[i], hcAllergy(a)];
  else if (persona.id === 'workforce') bullets = [WF_SHIFTS[i](a), wfPpe(a), wfHydration(a)];
  else bullets = [SC_ADVISORY[i](a), scHotspot(a), scForecast(a)];

  const allowed = new Set([a.severity.label]);
  if (a.trend.peakSeverity) allowed.add(a.trend.peakSeverity.label);

  return {
    persona,
    headline: `${a.severity.label} · ${driverText(a)} · ${placeName}`,
    bullets,
    severityLabel: a.severity.label,
    allowedSeverityLabels: [...allowed],
  };
}

/** Compact, model-safe fact sheet (only numbers the brief may cite). */
export function factSheet(assessment, placeName) {
  const a = assessment;
  return {
    location: placeName,
    severity: a.severity.label,
    severity_detail: a.severity.detail,
    us_aqi: a.overallAqi,
    primary_driver: a.primaryDriver?.name ?? null,
    pollutants: Object.fromEntries(
      a.pollutants.map((p) => [p.key, { ug_m3: p.concentration, epa_sub_index: p.subIndex }]),
    ),
    uv_index: a.uv.value,
    feels_like_c: a.heat.feelsLike,
    humidity_pct: a.weather.humidity,
    wind_kmh: a.weather.wind,
    pollen: a.pollen.available ? Object.fromEntries(a.pollen.items.map((p) => [p.key, p.value])) : 'N/A for region',
    next_24h_peak_us_aqi: a.trend.peakAqi?.value ?? null,
    next_24h_peak_pm2_5: a.trend.peakPm25?.value ?? null,
  };
}
