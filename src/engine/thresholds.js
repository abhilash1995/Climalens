/**
 * Deterministic thresholds. These tables are the single source of truth for severity.
 * No model output is ever allowed to change them or the category they produce.
 *
 * US EPA AQI breakpoints: 40 CFR Part 58, Appendix G, as revised by the 2024 PM NAAQS
 * rule (PM2.5 Good <= 9.0 ug/m3; PM2.5 and PM10 Hazardous merged into 301-500).
 * WHO values: 2021 Global Air Quality Guidelines (short-term, 24-hour / 8-hour).
 */

// Each row: [Clo, Chi, Ilo, Ihi]
export const EPA_BREAKPOINTS = {
  pm2_5: {
    unit: 'ug/m3',
    truncate: 1, // decimal places
    rows: [
      [0.0, 9.0, 0, 50],
      [9.1, 35.4, 51, 100],
      [35.5, 55.4, 101, 150],
      [55.5, 125.4, 151, 200],
      [125.5, 225.4, 201, 300],
      [225.5, 325.4, 301, 500],
    ],
  },
  pm10: {
    unit: 'ug/m3',
    truncate: 0,
    rows: [
      [0, 54, 0, 50],
      [55, 154, 51, 100],
      [155, 254, 101, 150],
      [255, 354, 151, 200],
      [355, 424, 201, 300],
      [425, 604, 301, 500],
    ],
  },
  // Ozone (ppb). EPA's 8-hour index needs an 8-hour average, which an hourly reading
  // is not, so ClimaLens does not score hourly ozone against the 8-hour table. EPA's
  // 1-hour index applies only from 125 ppb upward. Below that, ozone is scored with
  // Open-Meteo's own us_aqi_ozone sub-index (rolling 8-hour). `rows` is kept for reference.
  ozone: {
    unit: 'ppb',
    truncate: 0,
    rows: [
      [0, 54, 0, 50],
      [55, 70, 51, 100],
      [71, 85, 101, 150],
      [86, 105, 151, 200],
      [106, 200, 201, 300],
    ],
    oneHourMinPpb: 125,
    oneHourRows: [
      [125, 164, 101, 150],
      [165, 204, 151, 200],
      [205, 404, 201, 300],
      [405, 604, 301, 500],
    ],
  },
  nitrogen_dioxide: {
    unit: 'ppb',
    truncate: 0,
    rows: [
      [0, 53, 0, 50],
      [54, 100, 51, 100],
      [101, 360, 101, 150],
      [361, 649, 151, 200],
      [650, 1249, 201, 300],
      [1250, 2049, 301, 500],
    ],
  },
};

// ug/m3 -> ppb at 25 C and 1 atm: ppb = ug/m3 * 24.45 / molecular weight
export const MOLECULAR_WEIGHT = { ozone: 48.0, nitrogen_dioxide: 46.0055 };
export const toPpb = (ugm3, pollutant) => (ugm3 * 24.45) / MOLECULAR_WEIGHT[pollutant];

export const SEVERITY_LEVELS = [
  { id: 'good', label: 'Good', min: 0, max: 50, color: '#22c55e' },
  { id: 'moderate', label: 'Moderate', min: 51, max: 100, color: '#eab308' },
  { id: 'usg', label: 'Unhealthy for Sensitive Groups', min: 101, max: 150, color: '#f97316' },
  { id: 'unhealthy', label: 'Unhealthy', min: 151, max: 200, color: '#ef4444' },
  { id: 'very_unhealthy_hazardous', label: 'Very Unhealthy / Hazardous', min: 201, max: Infinity, color: '#a855f7' },
];

export const WHO_2021_SHORT_TERM = {
  pm2_5: { value: 15, unit: 'ug/m3', averaging: '24-hour' },
  pm10: { value: 45, unit: 'ug/m3', averaging: '24-hour' },
  ozone: { value: 100, unit: 'ug/m3', averaging: '8-hour (peak season)' },
  nitrogen_dioxide: { value: 25, unit: 'ug/m3', averaging: '24-hour' },
};

// WHO / WMO Global Solar UV Index categories
export const UV_BANDS = [
  { max: 2, label: 'Low' },
  { max: 5, label: 'Moderate' },
  { max: 7, label: 'High' },
  { max: 10, label: 'Very High' },
  { max: Infinity, label: 'Extreme' },
];

// US NWS heat-index style bands applied to Open-Meteo apparent_temperature (C)
export const HEAT_BANDS = [
  { min: 54, label: 'Extreme Danger' },
  { min: 41, label: 'Danger' },
  { min: 32, label: 'Extreme Caution' },
  { min: 27, label: 'Caution' },
];

// Indicative pollen bands (grains/m3), a generic screening scale, not a regulatory one.
export const POLLEN_BANDS = [
  { max: 0, label: 'None' },
  { max: 9.99, label: 'Low' },
  { max: 49.99, label: 'Moderate' },
  { max: 199.99, label: 'High' },
  { max: Infinity, label: 'Very High' },
];

export const POLLUTANT_NAMES = {
  pm2_5: 'PM2.5',
  pm10: 'PM10',
  ozone: 'Ozone (O3)',
  nitrogen_dioxide: 'Nitrogen dioxide (NO2)',
};

// Tie-break order when two pollutants share the top sub-index
export const DRIVER_PRECEDENCE = ['pm2_5', 'pm10', 'ozone', 'nitrogen_dioxide'];
