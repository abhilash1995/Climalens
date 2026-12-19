# Test fixtures

- `bengaluru-aq.json`, `delhi-aq.json`, `london-aq.json`, `mumbai-aq.json`, `tokyo-aq.json`: real Open-Meteo Air Quality responses
  captured on 2026-12-18 (~18:00 UTC). Delhi and London were captured with a smaller `current`
  list (no `us_aqi_*` sub-indices), which also exercises missing-key handling.
- `weather.json`: constructed in the documented Open-Meteo Forecast `current` shape (the live
  forecast endpoint was rate-limited from the capture machine's shared IP that day).
- `null-region-aq.json`: constructed worst case where every value is `null`.
