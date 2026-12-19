export const NA_LABEL = 'N/A for region';

export function isMissing(v) {
  return v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v));
}

/** Format a metric value; null/undefined/NaN become "N/A for region" (never throws). */
export function formatValue(v, { digits = 1, unit = '' } = {}) {
  if (isMissing(v)) return NA_LABEL;
  const n = Number(v);
  if (!Number.isFinite(n)) return NA_LABEL;
  const s = Number.isInteger(n) && digits > 0 ? String(n) : n.toFixed(digits);
  return unit ? `${s} ${unit}` : s;
}

export function round(n, d = 4) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

/** Normalise a longitude from a wrapped Leaflet world copy into [-180, 180). */
export function normalizeLon(lon) {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

export function clampLat(lat) {
  return Math.max(-90, Math.min(90, lat));
}

export function formatCoords(lat, lon) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${ns}, ${Math.abs(lon).toFixed(4)}°${ew}`;
}

/** "2026-12-18T23:00" -> "23:00" (API already returns local time with timezone=auto). */
export function hourLabel(iso) {
  if (typeof iso !== 'string') return '';
  const t = iso.split('T')[1];
  return t ? t.slice(0, 5) : iso;
}

/** Parse "12.97, 77.59" or "12.97 77.59" into coordinates; returns null if not coordinates. */
export function parseCoordinates(text) {
  const m = String(text)
    .trim()
    .match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}
