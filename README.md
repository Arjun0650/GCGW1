# GCGW professional site

This is a calm, responsive public GCGW website with an owner-only content dashboard. Visitors can view the site normally; only an authenticated Supabase user marked as an admin can add, edit, or delete projects and team members.

## What is included

- No preloader, custom cursor, GSAP, parallax, or scroll-reveal effects. The visual design uses only native, subtle CSS transitions.
- A top-right **Owner login** button, hidden admin-management shortcut after authorisation, and editable project/team content.
- Secure data mutations through Netlify Functions. The Supabase **service role key stays only in Netlify**.
- Mobile-number recovery UI using Supabase Phone Auth. No OTP, password, phone number, or secret is in frontend code.
- Current GCGW wording, contacts, branding palette, and fallback project/team content.

## Before deploying

1. Copy the existing image files (`img 10.jpeg`, `img 11.jpeg`, `img 12.jpeg`, `img 13.jpeg`, and `logo1.jpeg`) into this folder. Replace them later with compressed WebP/JPEG images if possible.
2. Create a Supabase project. In its SQL editor, run `supabase-schema.sql`.
3. In Supabase Authentication, create your owner account using email/password. Copy its user UUID into the commented `profiles` insert in `supabase-schema.sql`, then run that insert. Nobody else becomes an admin unless you explicitly set `is_admin` to true.
4. Configure phone authentication in **Supabase Dashboard → Authentication → Providers → Phone**. Add an SMS provider (Twilio, MessageBird, or another supported provider), enable production phone confirmation, and add your site domain to the allowed redirect/domain settings. Supabase then sends the OTP—this project never handles or stores it.
5. In `config.js`, replace the two blank values with the Supabase project URL and **anon/public key**. These are safe to expose.
6. In Netlify → Site configuration → Environment variables, add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Never add the service-role key to `index.html`, Git, or a client-side config file.
7. Deploy this folder to Netlify. Netlify detects `netlify.toml`; run `npm install` during build so the functions receive `@supabase/supabase-js`.

## Location galleries

Locations are shown once, in alphabetical order. The owner dashboard has a **Locations** tab for each location's cover image and a **Gallery media** tab for its photo/video URLs and display order. Clicking **View gallery** opens that location's gallery on the homepage.

For an already configured Supabase database, run `supabase-location-gallery-migration.sql` once in the Supabase SQL Editor before using Gallery media.

## Free site inspection enquiries

Visitors submit the form from the contact band or the header enquiry dialog. Both copies post to the `enquiry-notify` Supabase Edge Function, which validates, rate-limits, stores, and then notifies GCGW by email and WhatsApp. The enquiry is always written to Supabase **before** notifications are attempted, so a provider outage never loses it.

Mandatory fields: **name, phone, email, service required, requirement**. Email is compulsory and must be a valid address; phone accepts a 10-digit Indian mobile with an optional `+91` prefix. Location, property type and preferred inspection date remain optional. Validation is enforced in the browser, in the Edge Function, and by database constraints.

Submission responses report `email` and `whatsapp` as `sent` or `failed`. The page only shows the full "successfully submitted" message when both were delivered; if a notification failed it shows an honest "saved, notification delayed" message with the reference ID and reveals a manual WhatsApp-draft link. Failed deliveries are logged (without phone numbers or email addresses) and recorded in `enquiries.email_status` / `enquiries.whatsapp_status` for follow-up in the owner dashboard. Transient provider errors are retried in-request with backoff.

### Edge Function secrets (Supabase → Edge Functions → Secrets)

Never put these in `config.js`, `index.html`, Git, or any client-side file.

| Secret | Purpose |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Server-side database access |
| `RESEND_API_KEY` | Resend API key for owner notification email |
| `RESEND_FROM` | Verified sender identity: `GCGW Enquiries <enquiries@mail.gcgw.co.in>` |
| `OWNER_EMAIL` | First business recipient: `gnchavan75@gmail.com` |
| `OWNER_EMAIL_2` | Second business recipient: `keviljadhav19@gmail.com`. Both addresses must be configured and distinct; a missing or duplicate address is reported as a delivery failure rather than silently sending to one person. |
| `OWNER_WHATSAPP` | `919398577232` (business WhatsApp, +91 93985 77232) |
| `WHATSAPP_TOKEN` | Meta/WhatsApp Cloud API access token |
| `WHATSAPP_PHONE_ID` | WhatsApp Business phone number ID |
| `WHATSAPP_TEMPLATE` | Name of the approved utility template below |
| `WHATSAPP_TEMPLATE_LANG` | Template language, default `en` |
| `RATE_LIMIT_SALT` | Secret salt used to hash visitor IPs in the rate-limit ledger |
| `ALLOWED_ORIGINS` | Optional comma-separated CORS allow-list (defaults to the GCGW domains and localhost) |
| `VISITOR_CONFIRMATIONS` | Optional; set to `off` to skip the visitor confirmation email |

Netlify Functions (`content`, `admin-check`) need `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as Netlify environment variables.

### WhatsApp Cloud API template

The Cloud API cannot push arbitrary free-text messages to the business outside the 24-hour service window. Create and get Meta approval for a **Utility** template (English) named by `WHATSAPP_TEMPLATE` with this exact body:

```text
GCGW – NEW SITE INSPECTION ENQUIRY

CUSTOMER INFORMATION

Name: {{1}}
Phone: {{2}}
Email: {{3}}

PROJECT DETAILS

Location: {{4}}
Property Type: {{5}}
Service Required: {{6}}
Preferred Inspection Date: {{7}}

REQUIREMENT

{{8}}

Enquiry Reference: {{9}}
Submission Date: {{10}}

Please review this enquiry and contact the customer.
```

Parameters are supplied in that order: name, phone, email, location, property type, service, preferred date, requirement (truncated to 300 characters), reference ID, submission date (IST). The wording of the delivered message is controlled by the **approved Meta template**, not by frontend code — if an already-approved template has older wording, update it in Meta Business Manager to match the text above. Requirements for real delivery: a Meta Business account, a WhatsApp Business number enrolled in the Cloud API, a phone number ID, a non-expiring access token with `whatsapp_business_messaging` permission, and an **approved** template. Until these exist, WhatsApp delivery genuinely fails and is recorded as such — a `wa.me` link only opens a draft and is never reported as delivered.

### Email

The owner notification uses Resend with `RESEND_FROM = GCGW Enquiries <enquiries@mail.gcgw.co.in>` and two recipients: `OWNER_EMAIL = gnchavan75@gmail.com` and `OWNER_EMAIL_2 = keviljadhav19@gmail.com`. Each recipient gets the same enquiry in its own Resend call; the overall email status is `sent` only when both succeed. The subject is `New Site Inspection Enquiry – Customer – Location`. The body is split into CUSTOMER INFORMATION, PROJECT DETAILS, REQUIREMENT DESCRIPTION, SUBMISSION INFORMATION (reference, date and time) and ACTION REQUIRED sections, with a plain-text fallback, and `reply_to` is the visitor's email so GCGW can reply directly.

### Owner access

Production currently has no `auth.users` or `public.profiles` rows, so the owner dashboard is not yet usable. The project does **not** define a designated owner login email; `OWNER_EMAIL` is the enquiry recipient only. Create the owner through Supabase Auth only after the exact login identity has been confirmed, then insert its UUID into `public.profiles` with `is_admin = true`. Never create an arbitrary owner account.

## Local test

Install Node 18+ and the Netlify CLI, then run `npm install` followed by `npm test` (pure validation/format/handler tests using Node's built-in test runner) and `netlify dev`. Test public viewing, owner sign-in, adding/editing/deleting both content types, and phone recovery with a real configured test number. Test the enquiry form with an invalid email, a blank email, a valid enquiry, and a duplicate rapid submit.

## Security notes

The database functions validate the signed-in user token and then verify `profiles.is_admin` before any create, update, or delete. Public data is readable, as a company website requires. Keep the Supabase dashboard and Netlify account protected with strong passwords and MFA.
