# Review SMS CRM

An installable web app (PWA) for collecting customer names and phone numbers, sending them to your Google review page, and following up by SMS through Twilio.

- **Landing page** (`/`): customer enters their name and mobile number, agrees to texts, and is redirected to your Google review link.
- **Auto SMS**: optionally texts each person right after they submit (at most once per 24 hours per number).
- **Admin** (`/admin`): password-protected dashboard to view, search, export (CSV) and delete leads, text one or many leads with templates, see message history and delivery status, and edit all settings.
- **PWA**: installable on phones and desktop, with an offline fallback page.

Built with Next.js 16, Tailwind CSS 4, Postgres and the Twilio REST API.

## Deploy

### 1. Push to GitHub

Create an empty repository on GitHub, then:

```bash
git remote add origin https://github.com/YOUR_USERNAME/review-sms-crm.git
git push -u origin main
```

### 2. Import into Vercel

1. In [Vercel](https://vercel.com/new), import the GitHub repository. The defaults are fine.
2. Connect your Supabase database (contacts and SMS history are stored there). Either:
   - **Manually:** in Supabase open your project > **Connect** > **Transaction pooler**, copy the URI, replace `[YOUR-PASSWORD]` with your database password, and save it in Vercel as `DATABASE_URL`; or
   - **Integration:** in Vercel open **Storage** > **Connect Database** > **Supabase**. This sets `POSTGRES_URL` automatically.

   The `leads`, `sms_messages` and `settings` tables are created automatically on the first request, with Row Level Security enabled so they aren't readable through Supabase's public API.
3. In Vercel go to **Settings > Environment Variables** and add the variables below. `ADMIN_PASSWORD` is the password you type at `/admin`; to change it later, edit it there and redeploy.

| Variable | Required | Example |
| --- | --- | --- |
| `DATABASE_URL` | Yes (unless using the integration) | Supabase transaction pooler URI |
| `ADMIN_PASSWORD` | Yes | a strong password |
| `UNDO_PASSWORD` | To undo redeemed coupons | a different password, e.g. for managers only |
| `SESSION_SECRET` | Recommended | output of `openssl rand -hex 32` |
| `TWILIO_ACCOUNT_SID` | For SMS | `ACxxxxxxxx...` |
| `TWILIO_AUTH_TOKEN` | For SMS | from the Twilio console |
| `TWILIO_PHONE_NUMBER` | For SMS* | `+15875550123` |
| `TWILIO_MESSAGING_SERVICE_SID` | For SMS* | `MGxxxxxxxx...` |
| `BUSINESS_NAME` | No | `Buster's Pizza & Donair` |
| `GOOGLE_REVIEW_URL` | No | `https://g.page/r/XXXX/review` |
| `APP_TIMEZONE` | No | `America/Edmonton` (default) |
| `DEFAULT_COUNTRY_CODE` | No | `1` (default, Canada/US) |
| `PUBLIC_APP_URL` | No | your custom domain, for Twilio delivery callbacks |

\* Set either a phone number or a Messaging Service SID.

4. Redeploy so the variables take effect, then open `https://your-app.vercel.app/admin`.

You can view your contacts directly in Supabase too, under **Table Editor > leads**.

### 3. Configure in the admin

Go to **Admin > Settings** and:

- Paste your Google review link. In Google Business Profile, choose **Ask for reviews** and copy the link.
- Adjust the landing page text and optional logo URL.
- Turn automatic SMS on or off, and edit its message. Available variables: `{first_name}`, `{name}`, `{business_name}`, `{review_link}`.
- Use **Send test** to text yourself the auto message.

## Twilio notes

- Buy an SMS-capable number in the Twilio console (a Canadian number works well for Canadian customers).
- Sending to **US** numbers from a US long code requires A2P 10DLC registration in Twilio.
- Twilio handles STOP/START replies automatically. If someone has opted out, the send fails with error 21610 and the app marks that lead as **Opted out** and skips them in bulk sends. You can also toggle this manually from a lead's history.
- Delivery status (delivered / undelivered) updates automatically through `/api/twilio/status`. The callback URL defaults to your Vercel production domain, or `PUBLIC_APP_URL` if set. Requests are verified with your Twilio auth token.

## Local development

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

Open http://localhost:3000 for the landing page and http://localhost:3000/admin for the dashboard. The service worker only registers in production builds (`npm run build && npm start`).

## Project structure

```
app/
  page.tsx                  Landing page
  thanks/                   Shown when no review link is configured
  api/leads/                Public form endpoint (saves lead, triggers auto SMS)
  api/twilio/status/        Twilio delivery status webhook
  api/admin/leads/export/   CSV export
  admin/login/              Admin sign in
  admin/(dashboard)/        Leads dashboard and settings
  admin/actions.ts          Server actions (send SMS, delete, settings, auth)
  manifest.ts, pwa-icon/    PWA manifest and generated icons
lib/                        Database, settings, Twilio, auth, phone and template helpers
proxy.ts                    Protects /admin routes
public/sw.js                Service worker
```
