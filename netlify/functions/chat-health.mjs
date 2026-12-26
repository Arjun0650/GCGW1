/* Lightweight warm-up proxy.
   Calls only the Render /health endpoint, which returns a small JSON status
   and does not run embeddings, vector search or answer generation.
   A slow or failed health check never returns an error page to the browser. */

const HEALTH_TIMEOUT_MS = 10000;

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    },
    body: JSON.stringify(body)
  };
}

export async function handler(event) {
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'HEAD') {
    return json(405, { warm: false, error: 'Method not allowed.' });
  }

  const ragUrl = (process.env.RAG_URL || '').trim().replace(/\/+$/, '');
  if (!ragUrl) return json(200, { warm: false, configured: false });

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);

  try {
    const response = await fetch(`${ragUrl}/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    const latencyMs = Date.now() - started;
    if (!response.ok) return json(200, { warm: false, status: response.status, latencyMs });
    return json(200, { warm: true, latencyMs });
  } catch (error) {
    const latencyMs = Date.now() - started;
    return json(200, { warm: false, timeout: Boolean(error && error.name === 'AbortError'), latencyMs });
  } finally {
    clearTimeout(timer);
  }
}
