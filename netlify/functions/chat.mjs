const MAX_MESSAGE_LENGTH = 500;
const MAX_BODY_BYTES = 4096;
const UPSTREAM_TIMEOUT_MS = Math.min(52000, Math.max(5000, Number(process.env.RAG_TIMEOUT_MS) || 50000));
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60000;

const ALLOWED_ORIGIN_HOSTS = new Set(['gcgw.co.in', 'www.gcgw.co.in', 'localhost', '127.0.0.1']);
const rateBuckets = new Map();

function json(statusCode, body, extraHeaders = {}) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders
    },
    body: JSON.stringify(body)
  };
}

function addEnvOrigin(hosts, value) {
  if (!value) return;
  try {
    hosts.add(new URL(value).hostname.toLowerCase());
  } catch {
    // Ignore malformed environment values.
  }
}

function isAllowedRequest(event) {
  const headers = event.headers || {};
  const origin = headers.origin;
  const referer = headers.referer;
  let source = '';
  if (origin) source = origin;
  else if (referer) {
    try { source = new URL(referer).origin; } catch { return false; }
  } else {
    return false;
  }
  try {
    const url = new URL(source);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    const hosts = new Set(ALLOWED_ORIGIN_HOSTS);
    addEnvOrigin(hosts, process.env.URL);
    addEnvOrigin(hosts, process.env.DEPLOY_PRIME_URL);
    addEnvOrigin(hosts, process.env.DEPLOY_URL);
    return hosts.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function clientIp(event) {
  const headers = event.headers || {};
  const direct = headers['x-nf-client-connection-ip'] || headers['x-forwarded-for'] || '';
  return direct.split(',')[0].trim() || 'unknown';
}

function isRateLimited(ip) {
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    if (rateBuckets.size > 5000) {
      for (const [key, value] of rateBuckets) {
        if (now > value.resetAt) rateBuckets.delete(key);
      }
    }
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX;
}

function bodyText(event) {
  const raw = event.body || '';
  if (event.isBase64Encoded) return Buffer.from(raw, 'base64').toString('utf8');
  return raw;
}

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method not allowed.' }, { Allow: 'POST' });
  }

  const ragUrl = (process.env.RAG_URL || '').trim().replace(/\/+$/, '');
  if (!ragUrl) {
    return json(500, { error: 'The assistant is not configured yet. Please contact GCGW directly.', code: 'not_configured' });
  }

  if (!isAllowedRequest(event)) {
    return json(403, { error: 'This assistant is only available on the GCGW website.', code: 'forbidden_origin' });
  }

  const contentType = String((event.headers || {})['content-type'] || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return json(415, { error: 'Unsupported request format.', code: 'unsupported_media_type' });
  }

  const raw = bodyText(event);
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
    return json(413, { error: 'The request is too large.', code: 'payload_too_large' });
  }

  let body;
  try {
    body = JSON.parse(raw || '{}');
  } catch {
    return json(400, { error: 'Invalid request.', code: 'invalid_json' });
  }

  if (!body || typeof body.message !== 'string') {
    return json(400, { error: 'Please type a question.', code: 'invalid_message' });
  }

  const message = body.message.replace(/\s+/g, ' ').trim();
  if (!message) {
    return json(400, { error: 'Please type a question.', code: 'empty_message' });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return json(400, { error: `Please keep your question under ${MAX_MESSAGE_LENGTH} characters.`, code: 'message_too_long' });
  }

  if (isRateLimited(clientIp(event))) {
    return json(429, { error: 'Too many questions in a short time. Please wait a minute and try again.', code: 'rate_limited' }, { 'Retry-After': '60' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    let response = null;
    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        response = await fetch(`${ragUrl}/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ message }),
          signal: controller.signal
        });
        lastError = null;
        if (response.ok || (response.status !== 502 && response.status !== 503 && response.status !== 504)) break;
      } catch (error) {
        if (error && error.name === 'AbortError') throw error;
        lastError = error;
      }
      if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 600));
    }

    if (lastError) throw lastError;
    if (!response) {
      return json(502, { error: 'The assistant is temporarily unavailable. Please try again or contact GCGW directly.', code: 'upstream_unreachable' });
    }

    if (!response.ok) {
      return json(502, { error: 'The assistant is temporarily unavailable. Please try again or contact GCGW directly.', code: 'upstream_error' });
    }

    let data;
    try {
      data = await response.json();
    } catch {
      return json(502, { error: 'The assistant returned an invalid response. Please try again.', code: 'upstream_invalid' });
    }

    if (!data || typeof data.answer !== 'string') {
      return json(502, { error: 'The assistant returned an invalid response. Please try again.', code: 'upstream_invalid' });
    }

    return json(200, {
      answer: data.answer,
      matched: Boolean(data.matched),
      confidence: typeof data.confidence === 'number' && Number.isFinite(data.confidence) ? data.confidence : 0,
      route: typeof data.route === 'string' ? data.route : (data.matched ? 'known' : 'unknown')
    });
  } catch (error) {
    if (error && error.name === 'AbortError') {
      return json(504, { error: 'The assistant took too long to respond. Please try again in a moment.', code: 'upstream_timeout' });
    }
    return json(502, { error: 'The assistant is temporarily unavailable. Please try again or contact GCGW directly.', code: 'upstream_unreachable' });
  } finally {
    clearTimeout(timer);
  }
}
