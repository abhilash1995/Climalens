// Every public endpoint ClimaLens calls. All are free and keyless for non-commercial use.
// Commercial use of Open-Meteo requires their paid API (customer- prefix + apikey).

export const ENDPOINTS = {
  airQuality: 'https://air-quality-api.open-meteo.com/v1/air-quality',
  weather: 'https://api.open-meteo.com/v1/forecast',
  geocoding: 'https://geocoding-api.open-meteo.com/v1/search',
};

// Pollen is modelled by CAMS Europe only (seasonal, ~4-day forecast). Outside Europe
// Open-Meteo returns `null` for these keys; in Europe off-season they read 0.0.
export const POLLEN_VARS = [
  'alder_pollen',
  'birch_pollen',
  'grass_pollen',
  'mugwort_pollen',
  'olive_pollen',
  'ragweed_pollen',
];

export const AQ_CURRENT_VARS = [
  'us_aqi',
  'european_aqi',
  'pm2_5',
  'pm10',
  'ozone',
  'nitrogen_dioxide',
  'uv_index',
  'us_aqi_pm2_5',
  'us_aqi_pm10',
  'us_aqi_ozone',
  'us_aqi_nitrogen_dioxide',
  ...POLLEN_VARS,
];

export const AQ_HOURLY_VARS = ['pm2_5', 'us_aqi'];

export const WEATHER_CURRENT_VARS = [
  'temperature_2m',
  'relative_humidity_2m',
  'wind_speed_10m',
  'apparent_temperature',
];

export const REQUEST_TIMEOUT_MS = 10000;
