import { describe, it, expect } from 'vitest';
import { assessRisk, epaSubIndex, severityForAqi } from '../engine/riskEngine.js';
import bengaluru from '../__fixtures__/bengaluru-aq.json';
import delhi from '../__fixtures__/delhi-aq.json';
import london from '../__fixtures__/london-aq.json';
import nullRegion from '../__fixtures__/null-region-aq.json';
import weather from '../__fixtures__/weather.json';

describe('EPA sub-index math', () => {
  it('uses the 2024 PM2.5 breakpoints', () => {
    expect(epaSubIndex('pm2_5', 9.0)).toBe(50);
    expect(epaSubIndex('pm2_5', 9.05)).toBe(50); // truncated to 9.0, no gap
    expect(epaSubIndex('pm2_5', 35.4)).toBe(100);
    expect(epaSubIndex('pm2_5', 35.5)).toBe(101);
    expect(epaSubIndex('pm2_5', 110.6)).toBe(190);
    expect(epaSubIndex('pm2_5', 1000)).toBe(500);
  });
  it('converts gases from ug/m3 to ppb before indexing', () => {
    expect(epaSubIndex('nitrogen_dioxide', 63.3)).toBe(31); // ~33.6 ppb
    expect(epaSubIndex('ozone', 450)).toBeGreaterThan(200); // ~229 ppb -> 1-hour table
  });
  it('returns null (never 0) for missing data', () => {
    expect(epaSubIndex('pm10', null)).toBeNull();
    expect(epaSubIndex('pm10', undefined)).toBeNull();
    expect(severityForAqi(null)).toBeNull();
  });
  it('maps AQI to the five severity buckets', () => {
    expect(severityForAqi(50).label).toBe('Good');
    expect(severityForAqi(51).label).toBe('Moderate');
    expect(severityForAqi(150).label).toBe('Unhealthy for Sensitive Groups');
    expect(severityForAqi(151).label).toBe('Unhealthy');
    expect(severityForAqi(250).label).toBe('Very Unhealthy / Hazardous');
    expect(severityForAqi(350).detail).toBe('Hazardous');
  });
});

describe('assessRisk on real Open-Meteo payloads', () => {
  it('Bengaluru: Moderate, PM2.5 driver, takes the more protective API sub-index', () => {
    const a = assessRisk(bengaluru, null);
    expect(a.overallAqi).toBe(95);
    expect(a.severity.label).toBe('Moderate');
    expect(a.primaryDriver.key).toBe('pm2_5');
    const pm = a.pollutants.find((p) => p.key === 'pm2_5');
    expect(pm.computedSubIndex).toBe(86);
    expect(pm.subIndex).toBe(95);
    expect(a.pollen.available).toBe(false);
    expect(a.weather.available).toBe(false);
  });
  it('New Delhi: Unhealthy, driven by PM2.5 (computed 190 beats composite 158)', () => {
    const a = assessRisk(delhi, weather);
    expect(a.overallAqi).toBe(190);
    expect(a.severity.label).toBe('Unhealthy');
    expect(a.primaryDriver.name).toBe('PM2.5');
    expect(a.trend.peakPm25.value).toBe(110.6);
    expect(a.trend.peakSeverity.label).toBe('Unhealthy');
    expect(a.weather.temperature).toBe(14.2);
  });
  it('London: Good, pollen present as zeros (European off-season)', () => {
    const a = assessRisk(london, null);
    expect(a.severity.label).toBe('Good');
    expect(a.overallAqi).toBe(40);
    expect(a.pollen.available).toBe(true);
    expect(a.pollen.items.every((p) => p.value === 0)).toBe(true);
  });
  it('all-null region: severity not assessed, no crash', () => {
    const a = assessRisk(nullRegion, null);
    expect(a.available).toBe(false);
    expect(a.severity).toBeNull();
    expect(a.primaryDriver).toBeNull();
    expect(a.trend.peakAqi).toBeNull();
  });
  it('survives missing blocks entirely', () => {
    expect(() => assessRisk({}, {})).not.toThrow();
    expect(assessRisk(undefined).available).toBe(false);
  });
  it('is deterministic', () => {
    expect(assessRisk(delhi, weather)).toEqual(assessRisk(delhi, weather));
  });
});

import mumbai from '../__fixtures__/mumbai-aq.json';
import tokyo from '../__fixtures__/tokyo-aq.json';
import { translateRuleBased } from '../translator/ruleTranslator.js';

describe('more live captures', () => {
  it('Tokyo: Open-Meteo 24h-average sub-index (145) outranks the instantaneous one (~95)', () => {
    const a = assessRisk(tokyo, null);
    const pm = a.pollutants.find((p) => p.key === 'pm2_5');
    expect(pm.computedSubIndex).toBeLessThan(100);
    expect(a.overallAqi).toBe(145);
    expect(a.severity.label).toBe('Unhealthy for Sensitive Groups');
    expect(a.primaryDriver.key).toBe('pm2_5');
  });
  it('Mumbai: USG now, forecast escalates to Very Unhealthy / Hazardous; Smart City brief flags it', () => {
    const a = assessRisk(mumbai, null);
    expect(a.overallAqi).toBe(131);
    expect(a.severity.label).toBe('Unhealthy for Sensitive Groups');
    expect(a.trend.peakAqi.value).toBe(205);
    expect(a.trend.peakSeverity.label).toBe('Very Unhealthy / Hazardous');
    const b = translateRuleBased('smartcity', a, 'Mumbai');
    expect(b.bullets[2]).toMatch(/forecast to reach 205 \(Very Unhealthy \/ Hazardous\)/);
    expect(b.allowedSeverityLabels).toContain('Very Unhealthy / Hazardous');
  });
});

describe('EPA ozone method', () => {
  it('gives hourly ozone an index only from 125 ppb (1-hour table)', () => {
    expect(epaSubIndex('ozone', 222)).toBeNull(); // ~113 ppb: below the 1-hour threshold
    expect(epaSubIndex('ozone', 244)).toBeNull(); // ~124.3 ppb
    expect(epaSubIndex('ozone', 246)).toBeGreaterThanOrEqual(101); // ~125.3 ppb
    expect(epaSubIndex('ozone', 246)).toBeLessThanOrEqual(150);
  });
  it('live Mumbai reading (2026-12-19): 222 ug/m3 ozone no longer drives Very Unhealthy', () => {
    const aq = {
      current: { us_aqi: 153, pm2_5: 61.7, pm10: 64.7, ozone: 222, nitrogen_dioxide: 50.3, uv_index: 0.7 },
      hourly: { time: [], pm2_5: [], us_aqi: [] },
    };
    const a = assessRisk(aq, null);
    expect(a.severity.label).toBe('Unhealthy');
    expect(a.overallAqi).toBe(155);
    expect(a.primaryDriver.key).toBe('pm2_5');
    expect(a.audit.join(' ')).toMatch(/below EPA's 1-hour threshold/);
  });
  it('uses Open-Meteo 8-hour ozone sub-index below the threshold', () => {
    const a = assessRisk({ current: { ozone: 120, us_aqi_ozone: 109 } }, null);
    const o3 = a.pollutants.find((p) => p.key === 'ozone');
    expect(o3.computedSubIndex).toBeNull();
    expect(o3.subIndex).toBe(109);
    expect(o3.source).toBe('open-meteo');
  });
});
