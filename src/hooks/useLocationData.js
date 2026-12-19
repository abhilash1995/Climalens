import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchAirQuality, fetchWeather } from '../lib/openMeteo.js';
import { assessRisk } from '../engine/riskEngine.js';

/**
 * Fetches air quality + weather for a location in parallel.
 * - Aborts in-flight requests when the pin moves (no stale overwrites).
 * - Weather failure degrades gracefully; air-quality failure is a blocking error.
 * - Every call (success or failure) is recorded for the Developer API Inspector.
 */
export function useLocationData(location) {
  const [state, setState] = useState({ status: 'idle', aq: null, weather: null, assessment: null, error: null, weatherError: null, dataLocation: null });
  const [calls, setCalls] = useState({});
  const [reloadKey, setReloadKey] = useState(0);
  const controllerRef = useRef(null);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    if (!location) return undefined;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const { lat, lon } = location;

    setState((s) => ({ ...s, status: 'loading', error: null, weatherError: null }));
    setCalls((c) => ({ ...c, airQuality: { pending: true }, weather: { pending: true } }));

    Promise.allSettled([
      fetchAirQuality(lat, lon, { signal: controller.signal }),
      fetchWeather(lat, lon, { signal: controller.signal }),
    ]).then(([aqRes, wxRes]) => {
      if (controller.signal.aborted) return;
      const aqRecord = aqRes.status === 'fulfilled' ? aqRes.value : aqRes.reason?.record ?? { error: aqRes.reason?.message };
      const wxRecord = wxRes.status === 'fulfilled' ? wxRes.value : wxRes.reason?.record ?? { error: wxRes.reason?.message };
      setCalls((c) => ({ ...c, airQuality: aqRecord, weather: wxRecord }));

      const weather = wxRes.status === 'fulfilled' ? wxRes.value.data : null;
      const weatherError = wxRes.status === 'rejected' ? wxRes.reason?.message ?? 'Weather unavailable' : null;

      if (aqRes.status === 'rejected') {
        setState({ status: 'error', aq: null, weather, assessment: null, error: aqRes.reason, weatherError, dataLocation: location });
        return;
      }
      const aq = aqRes.value.data;
      let assessment = null;
      try {
        assessment = assessRisk(aq, weather);
      } catch (err) {
        setState({ status: 'error', aq, weather, assessment: null, error: err, weatherError, dataLocation: location });
        return;
      }
      setState({ status: 'success', aq, weather, assessment, error: null, weatherError, dataLocation: location });
    });

    return () => controller.abort();
  }, [location, reloadKey]);

  const recordCall = useCallback((key, record) => setCalls((c) => ({ ...c, [key]: record })), []);

  return { ...state, calls, retry, recordCall };
}
