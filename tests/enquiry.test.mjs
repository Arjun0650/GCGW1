// Node's built-in test runner can import the edge-function TypeScript directly
// (Node 22 type stripping). No extra test dependency is required.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmail,
  buildWhatsApp,
  normalisePhone,
  validateEnquiry
} from '../supabase/functions/enquiry-notify/format.ts';
import { handle } from '../supabase/functions/enquiry-notify/handler.ts';

const env = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'service-test-key',
  RESEND_API_KEY: 're_test_key',
  RESEND_FROM: 'GCGW Website <info@gcgw.co.in>',
  OWNER_EMAIL: 'gnchavan75@gmail.com',
  OWNER_EMAIL_2: 'keviljadhav19@gmail.com',
  OWNER_WHATSAPP: '9398577232',
  WHATSAPP_TOKEN: 'test_access_token',
  WHATSAPP_PHONE_ID: 'test_phone_id',
  WHATSAPP_TEMPLATE: 'site_inspection_enquiry_v2',
  WHATSAPP_TEMPLATE_LANG: 'en',
  RATE_LIMIT_SALT: 'test_salt',
  ALLOWED_ORIGINS: 'https://gcgw.co.in',
  VISITOR_CONFIRMATIONS: 'off'
};

function futureDate(days = 4) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date(Date.now() + days * 86400000));
}

function enquiry(overrides = {}) {
  return {
    name: 'Rahul Sharma',
    phone: '+91 98765 43210',
    email: 'rahul@example.com',
    location: 'Hyderabad',
    property_type: 'Housing society',
    preferred_date: futureDate(),
    service: 'Structural repairs',
    message: 'Repair and rehabilitation of damaged concrete structures.',
    source_page: 'Homepage contact section',
    user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    ...overrides
  };
}

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json' }
});

function mockFetch(overrides = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const target = String(url);
    const call = {
      url: target,
      method: init.method || 'GET',
      body: init.body ? JSON.parse(init.body) : null,
      headers: init.headers || {}
    };
    calls.push(call);
    if (target.includes('/enquiry_rate')) return json(overrides.rateRows || []);
    if (target.includes('/enquiries?select=')) {
      return json([{
        id: '11111111-1111-1111-1111-111111111111',
        ref: 'GC-0042',
        created_at: new Date().toISOString()
      }]);
    }
    if (target.includes('/enquiries?id=')) return new Response(null, { status: 204 });
    if (target.includes('api.resend.com')) {
      if (overrides.resendFailTo && call.body?.to?.[0] === overrides.resendFailTo) {
        return json({ error: { message: 'recipient rejected' } }, 400);
      }
      if (overrides.resendStatus) {
        return json({ error: { message: 'temporary provider error' } }, overrides.resendStatus);
      }
      return json({ id: 'email-id' });
    }
    if (target.includes('graph.facebook.com')) {
      if (overrides.whatsappStatus) {
        return json({ error: { message: 'temporary provider error' } }, overrides.whatsappStatus);
      }
      return json({ messaging_product: 'whatsapp', messages: [{ id: 'wamid.1' }] });
    }
    throw new Error(`Unexpected fetch: ${target}`);
  };
  return { fetch, calls };
}

function request(body, headers = {}) {
  return new Request('https://gcgw.co.in/functions/v1/enquiry-notify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://gcgw.co.in', ...headers },
    body: JSON.stringify(body)
  });
}

test('email is mandatory: blank, whitespace-only and missing values are rejected', () => {
  for (const email of ['', '   ', '  \t  ', undefined, null]) {
    const result = validateEnquiry(enquiry({ email }));
    assert.equal(result.ok, false);
    assert.match(result.errors.email, /enter your email address/i);
  }
});

test('invalid email formats are rejected and unnecessary spaces are trimmed', () => {
  for (const email of ['not-an-email', 'rahul', 'rahul@', 'rahul @example.com', 'rahul@example']) {
    const result = validateEnquiry(enquiry({ email }));
    assert.equal(result.ok, false, `expected rejection for ${email}`);
    assert.ok(result.errors.email);
  }
  const result = validateEnquiry(enquiry({ email: '  rahul@example.com  ' }));
  assert.equal(result.ok, true);
  assert.equal(result.value.email, 'rahul@example.com');
});

test('phone accepts Indian mobiles with optional +91 and rejects invalid numbers', () => {
  assert.equal(normalisePhone('9876543210'), '+919876543210');
  assert.equal(normalisePhone('919876543210'), '+919876543210');
  assert.equal(normalisePhone('+91 98765 43210'), '+919876543210');
  for (const phone of ['', '1234567890', '+91 1234567890', '98765', 'abcdefghij']) {
    const result = validateEnquiry(enquiry({ phone }));
    assert.equal(result.ok, false, `expected rejection for ${phone}`);
    assert.ok(result.errors.phone);
  }
});

test('name and requirement must contain meaningful text; service is required', () => {
  assert.equal(validateEnquiry(enquiry({ name: '   ' })).ok, false);
  assert.equal(validateEnquiry(enquiry({ message: '   ' })).ok, false);
  assert.equal(validateEnquiry(enquiry({ message: 'short' })).ok, false);
  assert.equal(validateEnquiry(enquiry({ service: '' })).ok, false);
});

test('location, property type and preferred date remain optional', () => {
  const result = validateEnquiry(enquiry({ location: '', property_type: '', preferred_date: '' }));
  assert.equal(result.ok, true);
  assert.equal(result.value.location, null);
});

test('email subject and body follow the required enquiry format and escape input', () => {
  const meta = { ref: 'GC-0042', createdAt: '2026-12-11T10:00:00Z' };
  const message = buildEmail(validateEnquiry(enquiry()).value, meta);
  assert.equal(message.subject, 'New Site Inspection Enquiry – Rahul Sharma – Hyderabad');
  for (const section of [
    'GCGW – GOPAL CHAVAN GUNITING WORK', 'NEW SITE INSPECTION ENQUIRY',
    'CUSTOMER INFORMATION', 'PROJECT DETAILS', 'REQUIREMENT DESCRIPTION',
    'SUBMISSION INFORMATION', 'ACTION REQUIRED',
    'Please review the enquiry and contact the customer to arrange the site inspection.'
  ]) {
    assert.ok(message.text.includes(section), `text missing: ${section}`);
    assert.ok(message.html.includes(section), `html missing: ${section}`);
  }
  for (const line of [
    'Name: Rahul Sharma', 'Email: rahul@example.com',
    'Enquiry Reference: GC-0042', 'Submission Date:', 'Submission Time:'
  ]) {
    assert.ok(message.text.includes(line), `text missing: ${line}`);
  }
  assert.ok(message.html.includes('GC-0042'));
  const hostile = buildEmail(validateEnquiry(enquiry({ name: '<script>alert(1)</script>' })).value, meta);
  assert.ok(hostile.html.includes('&lt;script&gt;'));
  assert.ok(!hostile.html.includes('<script>'));
});

test('WhatsApp template parameters are in the documented order', () => {
  const meta = { ref: 'GC-0042', createdAt: '2026-12-11T10:00:00Z' };
  const wa = buildWhatsApp(validateEnquiry(enquiry()).value, meta);
  assert.deepEqual(wa.params.slice(0, 8), [
    'Rahul Sharma',
    '+91 98765 43210',
    'rahul@example.com',
    'Hyderabad',
    'Housing society',
    'Structural repairs',
    futureDate()
  ].concat(['Repair and rehabilitation of damaged concrete structures.']));
  assert.equal(wa.params[8], 'GC-0042');
  assert.match(wa.params[9], /IST$/);
  assert.ok(wa.fallbackText.includes('CUSTOMER INFORMATION'));
  assert.ok(wa.fallbackText.includes('Please review this enquiry and contact the customer.'));
});

test('valid enquiries are stored before notifications and delivered to configured recipients', async () => {
  const mock = mockFetch();
  const response = await handle(request(enquiry()), env, { fetch: mock.fetch, sleep: async () => {} });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.ref, 'GC-0042');
  assert.equal(body.email, 'sent');
  assert.equal(body.whatsapp, 'sent');

  const storeIndex = mock.calls.findIndex(c => c.url.includes('/enquiries?select='));
  const emailIndex = mock.calls.findIndex(c => c.url.includes('api.resend.com'));
  const waIndex = mock.calls.findIndex(c => c.url.includes('graph.facebook.com'));
  assert.ok(storeIndex >= 0 && storeIndex < emailIndex && storeIndex < waIndex);

  const emailCalls = mock.calls.filter(c => c.url.includes('api.resend.com'));
  assert.equal(emailCalls.length, 2);
  assert.deepEqual(emailCalls.map(c => c.body.to[0]), [env.OWNER_EMAIL, env.OWNER_EMAIL_2]);
  for (const call of emailCalls) {
    assert.equal(call.body.reply_to, 'rahul@example.com');
    assert.equal(call.body.subject, 'New Site Inspection Enquiry – Rahul Sharma – Hyderabad');
    assert.equal(call.body.html, emailCalls[0].body.html);
    assert.equal(call.body.text, emailCalls[0].body.text);
    assert.equal(call.headers.Authorization, `Bearer ${env.RESEND_API_KEY}`);
  }

  const waCall = mock.calls[waIndex];
  assert.ok(waCall.url.includes(env.WHATSAPP_PHONE_ID));
  assert.equal(waCall.body.to, '919398577232');
  assert.equal(waCall.body.template.name, env.WHATSAPP_TEMPLATE);
  assert.equal(waCall.body.template.components[0].parameters.length, 10);
  assert.equal(waCall.headers.Authorization, `Bearer ${env.WHATSAPP_TOKEN}`);
  assert.ok(!JSON.stringify(body).includes('test_access_token'));
});

test('failed email notification is honest, retried, recorded, and does not discard the enquiry', async () => {
  const mock = mockFetch({ resendStatus: 500 });
  const response = await handle(request(enquiry()), env, { fetch: mock.fetch, sleep: async () => {} });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.email, 'failed');
  assert.equal(body.whatsapp, 'sent');
  assert.equal(mock.calls.filter(c => c.url.includes('api.resend.com')).length, 6);
  const delivery = mock.calls.find(c => c.method === 'PATCH' && c.url.includes('/enquiries?id='));
  assert.match(delivery.body.email_status, /recipient 1: 500 temporary provider error/);
  assert.match(delivery.body.email_status, /recipient 2: 500 temporary provider error/);
  assert.equal(delivery.body.whatsapp_status, 'sent');
});

test('one failing recipient still attempts WhatsApp and prevents complete success', async () => {
  const mock = mockFetch({ resendFailTo: env.OWNER_EMAIL_2 });
  const response = await handle(request(enquiry()), env, { fetch: mock.fetch, sleep: async () => {} });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.email, 'failed');
  assert.equal(body.whatsapp, 'sent');
  const emailCalls = mock.calls.filter(c => c.url.includes('api.resend.com'));
  assert.equal(emailCalls[0].body.to[0], env.OWNER_EMAIL);
  assert.equal(emailCalls.filter(c => c.body.to[0] === env.OWNER_EMAIL).length, 1);
  assert.equal(emailCalls.filter(c => c.body.to[0] === env.OWNER_EMAIL_2).length, 1);
  const delivery = mock.calls.find(c => c.method === 'PATCH' && c.url.includes('/enquiries?id='));
  assert.match(delivery.body.email_status, /recipient 2: 400 recipient rejected/);
  assert.ok(!delivery.body.email_status.includes(env.OWNER_EMAIL));
});

test('missing or duplicate recipient configuration fails without sending duplicate emails', async () => {
  for (const testEnv of [
    { ...env, OWNER_EMAIL_2: '' },
    { ...env, OWNER_EMAIL_2: env.OWNER_EMAIL }
  ]) {
    const mock = mockFetch();
    const response = await handle(request(enquiry()), testEnv, { fetch: mock.fetch, sleep: async () => {} });
    const body = await response.json();
    assert.equal(body.email, 'failed');
    assert.equal(mock.calls.filter(c => c.url.includes('api.resend.com')).length, 0);
  }
});

test('backend rejects a missing email with a field error before any storage', async () => {
  const mock = mockFetch();
  const response = await handle(request(enquiry({ email: '' })), env, { fetch: mock.fetch, sleep: async () => {} });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.ok(body.fields.email);
  assert.equal(mock.calls.length, 0);
});

test('per-IP rate limit rejects excessive submissions', async () => {
  const mock = mockFetch({ rateRows: new Array(5).fill({ id: 1 }) });
  const response = await handle(request(enquiry()), env, { fetch: mock.fetch, sleep: async () => {} });
  assert.equal(response.status, 429);
  assert.equal(mock.calls.some(c => c.url.includes('/enquiries?select=')), false);
});

test('honeypot submissions answer like success without storing or notifying', async () => {
  const mock = mockFetch();
  const response = await handle(request(enquiry({ company: 'bot' })), env, { fetch: mock.fetch, sleep: async () => {} });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ref, null);
  assert.equal(mock.calls.length, 0);
});
