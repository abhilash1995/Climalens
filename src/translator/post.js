/** POST JSON with a timeout; throws Error with a readable message on failure. */
export async function getJsonPost(url, body, { headers = {}, signal, timeoutMs = 20000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throw new Error(
        controller.signal.aborted
          ? `Model request timed out after ${timeoutMs / 1000}s.`
          : 'Could not reach the model endpoint (offline, CORS, or Ollama not running).',
      );
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = data?.error?.message || data?.error || res.statusText;
      throw new Error(`Model endpoint returned HTTP ${res.status}: ${msg}`);
    }
    return data;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
