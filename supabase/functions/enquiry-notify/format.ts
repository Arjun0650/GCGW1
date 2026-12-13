// Pure helpers for the enquiry notification function.
// No Deno or network calls live here, so this file is unit-testable with Node.

export const SERVICES = [
  'Guniting',
  'Structural repairs',
  'Concrete rehabilitation',
  'Grouting & crack treatment',
  'Specialised civil works',
  'Soil anchoring',
  'Sand blasting work',
  'Painting of MS structures',
  'Not sure / general enquiry'
];

export const PROPERTY_TYPES = ['Housing society', 'Commercial', 'Industrial', 'Other'];
export const STATUS_VALUES = ['new', 'contacted', 'site_visited', 'quoted', 'closed'];

export type FieldErrors = Record<string, string>;

export type Enquiry = {
  name: string;
  phone: string;
  email: string;
  location: string | null;
  service: string;
  property_type: string | null;
  preferred_date: string | null;
  message: string;
  source_page: string | null;
  device: 'mobile' | 'tablet' | 'desktop';
};

export type Meta = {
  ref: string;
  createdAt: string;
};

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function cleanText(value: unknown, max: number): string {
  return String(value ?? '')
    .replace(CONTROL, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function truncate(value: string, max: number): string {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…` : text;
}

/** Accepts 9876543210, 919876543210, +91 98765 43210. Returns +91XXXXXXXXXX or ''. */
export function normalisePhone(value: unknown): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : '';
}

export function displayPhone(e164: string): string {
  const digits = String(e164 || '').replace(/\D/g, '').slice(-10);
  return digits.length === 10 ? `+91 ${digits.slice(0, 5)} ${digits.slice(5)}` : e164;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

export function deviceFromUserAgent(ua: string): 'mobile' | 'tablet' | 'desktop' {
  const value = String(ua || '').toLowerCase();
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/.test(value)) return 'tablet';
  if (/mobi|iphone|ipod|android.*mobile|windows phone/.test(value)) return 'mobile';
  return 'desktop';
}

function istDateParts(value: Date): { iso: string; stamp: string } {
  const iso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(value);
  const stamp = `${new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric'
  }).format(value)}, ${new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true
  }).format(value)} IST`;
  return { iso, stamp };
}

export function istStamp(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : istDateParts(date).stamp;
}

/** Separate IST date and time for the submission-information section. */
export function istDateTime(value: string | Date): { date: string; time: string } {
  const instant = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(instant.getTime())) return { date: '', time: '' };
  return {
    date: new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(instant),
    time: `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
    }).format(instant)} IST`
  };
}

export function validateEnquiry(raw: Record<string, unknown>, now: Date = new Date()): {
  ok: boolean;
  errors: FieldErrors;
  value?: Enquiry;
} {
  const errors: FieldErrors = {};
  const name = cleanText(raw.name, 120);
  const phone = normalisePhone(raw.phone);
  const emailText = cleanText(raw.email, 160);
  const location = cleanText(raw.location, 120);
  const service = cleanText(raw.service, 120);
  const property = cleanText(raw.property_type, 40);
  const dateText = cleanText(raw.preferred_date, 10);
  const message = String(raw.message ?? raw.requirement ?? '').replace(CONTROL, ' ').trim().slice(0, 2000);
  const page = cleanText(raw.source_page, 60);
  const label = cleanText(raw.source_label, 40);
  const device = deviceFromUserAgent(String(raw.user_agent || ''));
  const today = istDateParts(now).iso;

  if (name.length < 2) errors.name = 'Enter your name.';
  if (!phone) errors.phone = 'Enter a valid 10-digit Indian mobile number (optional +91 code).';
  // Email is mandatory. Trim happens in cleanText; whitespace-only fails here.
  if (!emailText) errors.email = 'Enter your email address.';
  else if (!isValidEmail(emailText)) errors.email = 'Enter a valid email address.';
  if (!SERVICES.includes(service)) errors.service = 'Choose the service you need.';
  if (message.length < 10) errors.message = 'Add at least 10 characters about the work.';
  if (property && !PROPERTY_TYPES.includes(property)) errors.property_type = 'Choose a property type.';

  let preferred: string | null = null;
  if (dateText) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText) || Number.isNaN(new Date(`${dateText}T00:00:00Z`).getTime())) {
      errors.preferred_date = 'Enter a valid date.';
    } else if (dateText < today) {
      errors.preferred_date = 'Choose today or a later date.';
    } else if (dateText > istDateParts(new Date(now.getTime() + 400 * 86400000)).iso) {
      errors.preferred_date = 'Choose a date within the next year.';
    } else {
      preferred = dateText;
    }
  }

  if (Object.keys(errors).length) return { ok: false, errors };

  const sourcePage = [page, label].filter(Boolean).join(' · ').slice(0, 100) || null;
  return {
    ok: true,
    errors,
    value: {
      name,
      phone,
      email: emailText,
      location: location || null,
      service,
      property_type: property || null,
      preferred_date: preferred,
      message,
      source_page: sourcePage,
      device
    }
  };
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char] as string));
}

function multiline(value: string): string {
  return escapeHtml(value).replace(/\n/g, '<br>');
}

export function buildEmail(enquiry: Enquiry, meta: Meta): { subject: string; html: string; text: string } {
  const location = enquiry.location || 'Not specified';
  const property = enquiry.property_type || 'Not specified';
  const preferred = enquiry.preferred_date || 'Not specified';
  const received = istStamp(meta.createdAt);
  const submitted = istDateTime(meta.createdAt);
  const subject = `New Site Inspection Enquiry – ${enquiry.name} – ${location}`;

  const row = (label: string, value: string, href?: string): string => {
    const cell = href
      ? `<a href="${escapeHtml(href)}" style="color:#9c3b2e">${escapeHtml(value)}</a>`
      : escapeHtml(value);
    return `    <tr><td style="padding:5px 22px 5px 0;color:#5c6164;white-space:nowrap;vertical-align:top">${escapeHtml(label)}</td><td style="vertical-align:top">${cell}</td></tr>`;
  };
  const heading = (title: string): string =>
    `<h2 style="font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:.09em;text-transform:uppercase;color:#9c3b2e;margin:24px 0 10px">${escapeHtml(title)}</h2>`;
  const table = (rows: string): string =>
    `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">\n${rows}\n  </table>`;

  const customerRows = [
    row('Name', enquiry.name),
    row('Phone', displayPhone(enquiry.phone), `tel:${enquiry.phone}`),
    row('Email', enquiry.email, `mailto:${enquiry.email}`),
    row('Project Location', location),
    row('Property Type', property)
  ].join('\n');
  const projectRows = [
    row('Service Required', enquiry.service),
    row('Preferred Inspection Date', preferred)
  ].join('\n');
  const submissionRows = [
    row('Enquiry Reference', meta.ref),
    row('Submission Date', submitted.date),
    row('Submission Time', submitted.time)
  ].join('\n');

  const text = [
    'GCGW – GOPAL CHAVAN GUNITING WORK',
    '',
    'NEW SITE INSPECTION ENQUIRY',
    '',
    'CUSTOMER INFORMATION',
    '',
    `Name: ${enquiry.name}`,
    `Phone: ${displayPhone(enquiry.phone)}`,
    `Email: ${enquiry.email}`,
    `Project Location: ${location}`,
    `Property Type: ${property}`,
    '',
    'PROJECT DETAILS',
    '',
    `Service Required: ${enquiry.service}`,
    '',
    `Preferred Inspection Date: ${preferred}`,
    '',
    'REQUIREMENT DESCRIPTION',
    '',
    enquiry.message,
    '',
    'SUBMISSION INFORMATION',
    '',
    `Enquiry Reference: ${meta.ref}`,
    `Submission Date: ${submitted.date}`,
    `Submission Time: ${submitted.time}`,
    '',
    'ACTION REQUIRED',
    '',
    'Please review the enquiry and contact the customer to arrange the site inspection.'
  ].join('\n');

  const html = `<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#26282b;max-width:640px">
  <p style="font-size:12px;letter-spacing:.09em;text-transform:uppercase;color:#5c6164;margin:0 0 4px">GCGW – GOPAL CHAVAN GUNITING WORK</p>
  <h1 style="font-family:Arial,Helvetica,sans-serif;font-size:20px;line-height:1.3;margin:0 0 18px">NEW SITE INSPECTION ENQUIRY</h1>
  <p style="margin:0 0 8px">A new site inspection enquiry has been received from the GCGW website.</p>
  ${heading('CUSTOMER INFORMATION')}
  ${table(customerRows)}
  ${heading('PROJECT DETAILS')}
  ${table(projectRows)}
  <p style="margin:16px 0 6px;font-weight:700">REQUIREMENT DESCRIPTION</p>
  <div style="padding:12px 14px;background:#f5f4f0;border-left:3px solid #9c3b2e;white-space:pre-wrap">${multiline(enquiry.message)}</div>
  ${heading('SUBMISSION INFORMATION')}
  ${table(submissionRows)}
  ${heading('ACTION REQUIRED')}
  <p style="margin:0;padding:12px 14px;background:#f5f4f0">Please review the enquiry and contact the customer to arrange the site inspection.</p>
  <p style="margin:22px 0 0;color:#7b8083;font-size:12px">Gopal Chavan Guniting Work (GCGW) · +91 93985 77232</p>
</div>`;

  return { subject, html, text };
}

/**
 * Meta template parameters, in the exact order of the approved template body
 * documented in README.md (WHATSAPP_TEMPLATE). The Cloud API cannot send free
 * text outside the 24-hour customer-service window, so the approved template
 * supplies all static headings and {{1}}..{{10}} supply the enquiry values.
 */
export function buildWhatsApp(enquiry: Enquiry, meta: Meta): {
  params: string[];
  fallbackText: string;
  replyUrl: string;
} {
  const location = enquiry.location || 'Not specified';
  const property = enquiry.property_type || 'Not specified';
  const preferred = enquiry.preferred_date || 'Not specified';
  const received = istStamp(meta.createdAt);
  const replyUrl = `https://wa.me/${enquiry.phone.replace(/\D/g, '')}`;

  const params = [
    enquiry.name,                                       // {{1}}
    displayPhone(enquiry.phone),                        // {{2}}
    enquiry.email,                                      // {{3}}
    location,                                           // {{4}}
    property,                                           // {{5}}
    enquiry.service,                                    // {{6}}
    preferred,                                          // {{7}}
    truncate(enquiry.message.replace(/\s+/g, ' '), 300), // {{8}}
    meta.ref,                                           // {{9}}
    received                                            // {{10}}
  ].map(value => value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim());

  // Used only by the visitor's optional manual "Open WhatsApp draft" link.
  // This is a draft in a chat, never a claim that a notification was delivered.
  const fallbackText = [
    'GCGW – NEW SITE INSPECTION ENQUIRY',
    '',
    'CUSTOMER INFORMATION',
    '',
    `Name: ${enquiry.name}`,
    `Phone: ${displayPhone(enquiry.phone)}`,
    `Email: ${enquiry.email}`,
    '',
    'PROJECT DETAILS',
    '',
    `Location: ${location}`,
    `Property Type: ${property}`,
    `Service Required: ${enquiry.service}`,
    `Preferred Inspection Date: ${preferred}`,
    '',
    'REQUIREMENT',
    '',
    enquiry.message,
    '',
    `Enquiry Reference: ${meta.ref}`,
    `Submission Date: ${istDateTime(meta.createdAt).date}`,
    '',
    'Please review this enquiry and contact the customer.'
  ].join('\n');

  return { params, fallbackText, replyUrl };
}

export function buildWhatsAppFallbackUrl(ownerDigits: string, fallbackText: string): string {
  return `https://wa.me/${String(ownerDigits).replace(/\D/g, '')}?text=${encodeURIComponent(fallbackText)}`;
}

export function confirmationEmail(ref: string): { subject: string; text: string; html: string } {
  const line = `We've received your request (Ref ${ref}). We'll contact you shortly.`;
  return {
    subject: `We've received your request (Ref ${ref})`,
    text: `${line}\n\nGopal Chavan Guniting Work (GCGW)\n+91 93985 77232`,
    html: `<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#26282b">
  <p style="margin:0 0 14px">We've received your request (Ref ${escapeHtml(ref)}). We'll contact you shortly.</p>
  <p style="margin:0;color:#5c6164">Gopal Chavan Guniting Work (GCGW)<br><a href="tel:+919398577232" style="color:#9c3b2e">+91 93985 77232</a></p>
</div>`
  };
}
