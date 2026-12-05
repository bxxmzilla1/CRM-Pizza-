import { appTimezone, formatDateTime, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { formatPhone } from "@/lib/phone";
import { getSettings } from "@/lib/settings";
import { twilioConfigured } from "@/lib/twilio";
import { couponLink } from "@/lib/url";
import { LeadsDashboard, type LeadRow } from "./LeadsDashboard";

export const maxDuration = 60;
export const metadata = { title: "Leads" };

type Row = {
  id: number;
  name: string;
  phone: string;
  submissions: number;
  opted_out: boolean;
  created_at: Date;
  updated_at: Date;
  sms_count: number;
  last_status: string | null;
  last_kind: string | null;
  last_error: string | null;
  last_at: Date | null;
};

export default async function AdminLeadsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const sql = await db();
  const tz = appTimezone();

  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const digits = q.replace(/\D/g, "");
  const where = q
    ? sql`where l.name ilike ${like} ${digits.length >= 3 ? sql`or l.phone like ${`%${digits}%`}` : sql``}`
    : sql``;

  const [rows, [stats], settings] = await Promise.all([
    sql<Row[]>`
      select l.id, l.name, l.phone, l.submissions, l.opted_out, l.created_at, l.updated_at,
             (select count(*)::int from sms_messages s where s.lead_id = l.id) as sms_count,
             m.status as last_status, m.kind as last_kind, m.error as last_error, m.created_at as last_at
      from leads l
      left join lateral (
        select status, kind, error, created_at from sms_messages
        where lead_id = l.id order by created_at desc limit 1
      ) m on true
      ${where}
      order by l.updated_at desc
      limit 500
    `,
    sql<{ total: number; today: number; week: number; sms_sent: number; sms_failed: number }[]>`
      select
        (select count(*)::int from leads) as total,
        (select count(*)::int from leads
          where created_at >= (date_trunc('day', now() at time zone ${tz}) at time zone ${tz})) as today,
        (select count(*)::int from leads where created_at >= now() - interval '7 days') as week,
        (select count(*)::int from sms_messages where status <> 'failed' and kind <> 'test') as sms_sent,
        (select count(*)::int from sms_messages where status in ('failed', 'undelivered') and kind <> 'test') as sms_failed
    `,
    getSettings(),
  ]);

  const leads: LeadRow[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone,
    phoneDisplay: formatPhone(r.phone),
    submissions: r.submissions,
    optedOut: r.opted_out,
    created: formatDateTime(r.created_at),
    updated: formatDateTime(r.updated_at),
    smsCount: r.sms_count,
    lastSms: r.last_status
      ? { status: r.last_status, kind: r.last_kind ?? "", error: r.last_error, at: formatDateTime(r.last_at) }
      : null,
  }));

  return (
    <LeadsDashboard
      leads={leads}
      query={q}
      stats={stats}
      twilioReady={twilioConfigured()}
      autoSmsEnabled={settings.autoSmsEnabled}
      reviewConfigured={Boolean(settings.reviewUrl)}
      templateContext={{
        businessName: settings.businessName,
        reviewUrl: settings.reviewUrl,
        couponPreview: couponLink("K7M2QX"),
      }}
      defaultMessage={settings.autoSmsTemplate}
    />
  );
}
