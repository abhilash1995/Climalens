import {
  ENDPOINTS,
  AQ_CURRENT_VARS,
  AQ_HOURLY_VARS,
  WEATHER_CURRENT_VARS,
} from '../config/endpoints.js';
import { getJson } from './http.js';

/** Query parameters as an ordered list of [key, value] pairs (shared by fetch + code snippets). */
export function airQualityParams(lat, lon) {
  return [
    ['latitude', String(lat)],
    ['longitude', String(lon)],
    ['current', AQ_CURRENT_VARS.join(',')],
    ['hourly', AQ_HOURLY_VARS.join(',')],
    ['forecast_hours', '24'],
    ['timezone', 'auto'],
  ];
}

export function weatherParams(lat, lon) {
  return [
    ['latitude', String(lat)],
    ['longitude', String(lon)],
    ['current', WEATHER_CURRENT_VARS.join(',')],
    ['wind_speed_unit', 'kmh'],
    ['timezone', 'auto'],
  ];
}

export function geocodingParams(name) {
  return [
    ['name', name],
    ['count', '5'],
    ['language', 'en'],
    ['format', 'json'],
  ];
}

/** Build a URL, keeping commas readable (Open-Meteo accepts both raw and encoded commas). */
export function buildUrl(base, params) {
  const qs = params
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v).replace(/%2C/g, ',')}`)
    .join('&');
  return `${base}?${qs}`;
}

export const airQualityUrl = (lat, lon) => buildUrl(ENDPOINTS.airQuality, airQualityParams(lat, lon));
export const weatherUrl = (lat, lon) => buildUrl(ENDPOINTS.weather, weatherParams(lat, lon));
export const geocodingUrl = (name) => buildUrl(ENDPOINTS.geocoding, geocodingParams(name));

export const fetchAirQuality = (lat, lon, opts) => getJson(airQualityUrl(lat, lon), opts);
export const fetchWeather = (lat, lon, opts) => getJson(weatherUrl(lat, lon), opts);
export const fetchGeocoding = (name, opts) => getJson(geocodingUrl(name), opts);

/** Geocoding returns no `results` key at all when nothing matches. */
export function geocodingResults(record) {
  const results = record?.data?.results;
  return Array.isArray(results) ? results : [];
}
