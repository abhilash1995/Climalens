import { REQUEST_TIMEOUT_MS } from '../config/endpoints.js';

export class ApiError extends Error {
  constructor(message, { kind, status = null, record = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind; // 'timeout' | 'network' | 'http' | 'parse' | 'aborted'
    this.status = status;
    this.record = record;
  }
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * GET a JSON endpoint with a hard timeout and full inspector telemetry.
 * Resolves to a call record: { url, method, status, ok, latencyMs, bytes, data, startedAt }.
 * Rejects with ApiError (carrying the partial record) on timeout, network/CORS failure,
 * non-2xx status (Open-Meteo puts `{ error: true, reason }` in the body), or bad JSON.
 */
export async function getJson(url, { timeoutMs = REQUEST_TIMEOUT_MS, signal } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onOuterAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onOuterAbort, { once: true });
  }

  const startedAt = new Date().toISOString();
  const t0 = now();
  const record = { url, method: 'GET', status: null, ok: false, latencyMs: null, bytes: null, data: null, startedAt, error: null };

  try {
    let res;
    try {
      res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    } catch (err) {
      record.latencyMs = Math.round(now() - t0);
      if (timedOut) {
        record.error = `Timed out after ${timeoutMs / 1000}s`;
        throw new ApiError(record.error, { kind: 'timeout', record });
      }
      if (controller.signal.aborted) {
        record.error = 'Request cancelled';
        throw new ApiError(record.error, { kind: 'aborted', record });
      }
      record.error = 'Network error (offline, blocked, or CORS)';
      throw new ApiError(record.error, { kind: 'network', record });
    }

    const text = await res.text();
    record.latencyMs = Math.round(now() - t0);
    record.status = res.status;
    record.bytes = new Blob([text]).size;

    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      record.error = 'Response was not valid JSON';
      throw new ApiError(record.error, { kind: 'parse', status: res.status, record });
    }
    record.data = data;

    if (!res.ok || (data && data.error === true)) {
      const reason = (data && data.reason) || res.statusText || 'Request failed';
      record.error = `HTTP ${res.status}: ${reason}`;
      throw new ApiError(record.error, { kind: 'http', status: res.status, record });
    }

    record.ok = true;
    return record;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onOuterAbort);
  }
}
