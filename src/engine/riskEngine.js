import {
  EPA_BREAKPOINTS,
  SEVERITY_LEVELS,
  WHO_2021_SHORT_TERM,
  UV_BANDS,
  HEAT_BANDS,
  POLLEN_BANDS,
  POLLUTANT_NAMES,
  DRIVER_PRECEDENCE,
  toPpb,
} from './thresholds.js';
import { isMissing } from '../lib/format.js';
import { POLLEN_VARS } from '../config/endpoints.js';

const truncateTo = (v, places) => {
  const f = 10 ** places;
  return Math.floor(v * f + 1e-9) / f;
};

/** Linear EPA interpolation over a breakpoint table. Returns null if not computable. */
export function interpolate(rows, concentration) {
  if (isMissing(concentration) || concentration < 0) return null;
  for (const [cLo, cHi, iLo, iHi] of rows) {
    if (concentration <= cHi) {
      const c = Math.max(concentration, cLo);
      return Math.round(((iHi - iLo) / (cHi - cLo)) * (c - cLo) + iLo);
    }
  }
  return 500; // beyond the top of the scale
}

/** EPA sub-index for one pollutant from an Open-Meteo concentration (ug/m3). */
export function epaSubIndex(pollutant, ugm3) {
  const table = EPA_BREAKPOINTS[pollutant];
  if (!table || isMissing(ugm3)) return null;
  let c = ugm3;
  if (pollutant === 'ozone' || pollutant === 'nitrogen_dioxide') c = toPpb(ugm3, pollutant);
  c = truncateTo(c, table.truncate);
  if (pollutant === 'ozone') {
    // EPA method: hourly ozone only has an index from 125 ppb (1-hour table);
    // below that the 8-hour index needs an 8-hour average, so return null.
    return c >= table.oneHourMinPpb ? interpolate(table.oneHourRows, c) : null;
  }
  return interpolate(table.rows, c);
}

export function severityForAqi(aqi) {
  if (isMissing(aqi)) return null;
  const level = SEVERITY_LEVELS.find((l) => aqi <= l.max) ?? SEVERITY_LEVELS[SEVERITY_LEVELS.length - 1];
  const index = SEVERITY_LEVELS.indexOf(level);
  const detail = aqi > 300 ? 'Hazardous' : aqi > 200 ? 'Very Unhealthy' : null;
  return { ...level, index, detail };
}

export function bandFor(value, bands, key = 'max') {
  if (isMissing(value)) return null;
  if (key === 'max') return bands.find((b) => value <= b.max)?.label ?? null;
  return bands.find((b) => value >= b.min)?.label ?? null;
}

function hourlySeries(aq) {
  const h = aq?.hourly;
  if (!h || !Array.isArray(h.time)) return [];
  return h.time.map((time, i) => ({
    time,
    pm2_5: isMissing(h.pm2_5?.[i]) ? null : h.pm2_5[i],
    us_aqi: isMissing(h.us_aqi?.[i]) ? null : h.us_aqi[i],
  }));
}

function peakOf(series, key) {
  let best = null;
  for (const p of series) {
    if (p[key] === null) continue;
    if (!best || p[key] > best.value) best = { value: p[key], time: p.time };
  }
  return best;
}

/**
 * The deterministic risk assessment. Pure function of the two API payloads.
 *
 * For each pollutant we take the higher (more protective) of:
 *   - our EPA sub-index computed from the current concentration, and
 *   - Open-Meteo's own US AQI sub-index (which uses rolling averages).
 * Overall AQI = max(all sub-indices, Open-Meteo composite us_aqi).
 * Primary driver = pollutant with the highest sub-index (ties: PM2.5 > PM10 > O3 > NO2).
 * If every input is null, severity is reported as unavailable; it is never guessed.
 */
export function assessRisk(aq, weather = null) {
  const cur = aq?.current ?? {};
  const pollutants = DRIVER_PRECEDENCE.map((key) => {
    const concentration = isMissing(cur[key]) ? null : cur[key];
    const computed = epaSubIndex(key, concentration);
    const apiKey = `us_aqi_${key}`;
    const api = isMissing(cur[apiKey]) ? null : cur[apiKey];
    const candidates = [computed, api].filter((v) => v !== null);
    const subIndex = candidates.length ? Math.max(...candidates) : null;
    const who = WHO_2021_SHORT_TERM[key];
    const whoRatio = concentration !== null && who ? concentration / who.value : null;
    return {
      key,
      name: POLLUTANT_NAMES[key],
      concentration,
      computedSubIndex: computed,
      apiSubIndex: api,
      subIndex,
      source: subIndex === null ? null : subIndex === computed ? 'computed' : 'open-meteo',
      who,
      whoRatio,
      exceedsWho: whoRatio !== null && whoRatio > 1,
    };
  });

  const apiComposite = isMissing(cur.us_aqi) ? null : cur.us_aqi;
  const ranked = pollutants
    .filter((p) => p.subIndex !== null)
    .sort((a, b) => b.subIndex - a.subIndex || DRIVER_PRECEDENCE.indexOf(a.key) - DRIVER_PRECEDENCE.indexOf(b.key));
  const top = ranked[0] ?? null;

  const overallCandidates = [top?.subIndex ?? null, apiComposite].filter((v) => v !== null);
  const overallAqi = overallCandidates.length ? Math.max(...overallCandidates) : null;
  const severity = severityForAqi(overallAqi);

  const wcur = weather?.current ?? {};
  const uv = isMissing(cur.uv_index) ? null : cur.uv_index;
  const feelsLike = isMissing(wcur.apparent_temperature) ? null : wcur.apparent_temperature;

  const pollen = POLLEN_VARS.map((key) => ({
    key,
    name: key.replace('_pollen', '').replace(/^\w/, (c) => c.toUpperCase()),
    value: isMissing(cur[key]) ? null : cur[key],
  })).map((p) => ({ ...p, band: bandFor(p.value, POLLEN_BANDS) }));
  const pollenAvailable = pollen.some((p) => p.value !== null);
  const pollenTop = pollen
    .filter((p) => p.value !== null)
    .sort((a, b) => b.value - a.value)[0] ?? null;

  const series = hourlySeries(aq);
  const peakPm25 = peakOf(series, 'pm2_5');
  const peakAqi = peakOf(series, 'us_aqi');
  const peakSeverity = severityForAqi(peakAqi?.value ?? null);

  const audit = [];
  for (const p of pollutants) {
    if (p.subIndex === null) {
      audit.push(
        p.key === 'ozone' && p.concentration !== null
          ? `${p.name}: ${p.concentration} ug/m3 is below EPA's 1-hour threshold (125 ppb) and no 8-hour sub-index was returned, so it is not scored.`
          : `${p.name}: no data for this location, excluded from scoring.`,
      );
    } else if (p.key === 'ozone' && p.computedSubIndex === null) {
      audit.push(
        `${p.name}: ${p.concentration} ug/m3 is below EPA's 1-hour threshold (125 ppb), so Open-Meteo's 8-hour sub-index ${p.apiSubIndex} is used.`,
      );
    } else {
      audit.push(
        `${p.name}: ${p.concentration ?? 'n/a'} ug/m3 -> EPA sub-index ${p.computedSubIndex ?? 'n/a'} (computed), ${p.apiSubIndex ?? 'n/a'} (Open-Meteo); used ${p.subIndex}.`,
      );
    }
  }
  audit.push(`Open-Meteo composite US AQI: ${apiComposite ?? 'n/a'}.`);
  audit.push(
    severity
      ? `Overall AQI ${overallAqi} -> ${severity.label}${severity.detail ? ` (${severity.detail})` : ''}; primary driver ${top ? top.name : 'composite index'}.`
      : 'No pollutant data available: severity not assessed.',
  );

  return {
    available: severity !== null,
    overallAqi,
    severity,
    primaryDriver: top ? { key: top.key, name: top.name, subIndex: top.subIndex, concentration: top.concentration } : null,
    pollutants,
    apiComposite,
    europeanAqi: isMissing(cur.european_aqi) ? null : cur.european_aqi,
    uv: { value: uv, band: bandFor(uv, UV_BANDS) },
    heat: { feelsLike, band: bandFor(feelsLike, HEAT_BANDS, 'min') },
    weather: {
      temperature: isMissing(wcur.temperature_2m) ? null : wcur.temperature_2m,
      humidity: isMissing(wcur.relative_humidity_2m) ? null : wcur.relative_humidity_2m,
      wind: isMissing(wcur.wind_speed_10m) ? null : wcur.wind_speed_10m,
      feelsLike,
      available: Boolean(weather?.current),
    },
    pollen: { available: pollenAvailable, items: pollen, top: pollenTop },
    trend: { series, peakPm25, peakAqi, peakSeverity },
    audit,
  };
}
