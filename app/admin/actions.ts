"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { formatDateTime, ownerUnlocked, requireAdmin } from "@/lib/admin";
import {
  adminConfigured,
  checkPassword,
  createSessionToken,
  OWNER_COOKIE,
  OWNER_MAX_AGE,
  ownerConfigured,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
} from "@/lib/auth";
import { buildLeadMessage, normalizeCode } from "@/lib/coupons";
import { db } from "@/lib/db";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { getSettings, saveSettings, type Settings } from "@/lib/settings";
import { sendAndLog } from "@/lib/sms";
import { twilioConfigured } from "@/lib/twilio";

export type FormState = { ok?: boolean; error?: string; message?: string } | undefined;

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!adminConfigured()) return { error: "ADMIN_PASSWORD is not set on the server." };

  if (!(await checkPassword(String(formData.get("password") ?? "")))) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    return { error: "Incorrect password." };
  }

  (await cookies()).set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  redirect("/admin");
}

export async function logout() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete({ name: OWNER_COOKIE, path: "/admin" });
  redirect("/admin/login");
}

export type SendSmsResult = { sent: number; failed: number; skipped: number; error?: string };

export async function sendSmsToLeads(leadIds: number[], message: string): Promise<SendSmsResult> {
  await requireAdmin();
  const ids = [...new Set(leadIds.map(Number).filter(Number.isInteger))].slice(0, 1000);
  const text = message.trim();

  if (!ids.length) return { sent: 0, failed: 0, skipped: 0, error: "Select at least one lead." };
  if (!text) return { sent: 0, failed: 0, skipped: 0, error: "Message can't be empty." };
  if (text.length > 1600) return { sent: 0, failed: 0, skipped: 0, error: "Message is too long (1600 max)." };
  if (!twilioConfigured()) return { sent: 0, failed: 0, skipped: 0, error: "Twilio is not configured." };

  const sql = await db();
  const settings = await getSettings();
  const leads = await sql<{ id: number; name: string; phone: string; opted_out: boolean }[]>`
    select id, name, phone, opted_out from leads where id in ${sql(ids)}
  `;

  const queue = leads.filter((lead) => !lead.opted_out);
  const result: SendSmsResult = { sent: 0, failed: 0, skipped: leads.length - queue.length };

  async function worker() {
    for (let lead = queue.shift(); lead; lead = queue.shift()) {
      try {
        const body = await buildLeadMessage(text, lead, settings);
        const res = await sendAndLog({ leadId: lead.id, to: lead.phone, body, kind: "manual" });
        if (res.ok) result.sent++;
        else {
          result.failed++;
          result.error ??= res.error;
        }
      } catch (err) {
        result.failed++;
        result.error ??= err instanceof Error ? err.message : "Failed to send";
      }
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));

  revalidatePath("/admin");
  return result;
}

export async function deleteLeads(leadIds: number[]) {
  await requireAdmin();
  const ids = leadIds.map(Number).filter(Number.isInteger);
  if (!ids.length) return;
  const sql = await db();
  await sql`delete from leads where id in ${sql(ids)}`;
  revalidatePath("/admin");
}

export async function setLeadOptOut(leadId: number, optedOut: boolean) {
  await requireAdmin();
  const sql = await db();
  await sql`update leads set opted_out = ${optedOut} where id = ${Number(leadId)}`;
  revalidatePath("/admin");
}

export type HistoryItem = { id: number; body: string; kind: string; status: string; error: string | null; at: string };

export async function getLeadHistory(leadId: number): Promise<HistoryItem[]> {
  await requireAdmin();
  const sql = await db();
  const rows = await sql<{ id: number; body: string; kind: string; status: string; error: string | null; created_at: Date }[]>`
    select id, body, kind, status, error, created_at
    from sms_messages where lead_id = ${Number(leadId)}
    order by created_at desc limit 100
  `;
  return rows.map((r) => ({ ...r, at: formatDateTime(r.created_at) }));
}

function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export async function updateSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const field = (key: string, max = 500) => String(formData.get(key) ?? "").trim().slice(0, max);

  const next: Settings = {
    businessName: field("businessName", 80),
    logoUrl: field("logoUrl"),
    reviewUrl: field("reviewUrl"),
    headline: field("headline", 120),
    subheadline: field("subheadline", 400),
    buttonText: field("buttonText", 40),
    autoSmsEnabled: formData.get("autoSmsEnabled") === "on",
    autoSmsTemplate: field("autoSmsTemplate", 1600),
    couponOffer: field("couponOffer", 80),
    couponTerms: field("couponTerms", 300),
    couponValidDays: Math.max(0, Math.min(365, Math.floor(Number(formData.get("couponValidDays")) || 0))),
  };

  if (!next.businessName) return { error: "Business name is required." };
  if (!next.headline || !next.buttonText) return { error: "Headline and button text are required." };
  if (next.reviewUrl && !isHttpUrl(next.reviewUrl)) return { error: "Review link must start with https://" };
  if (next.logoUrl && !isHttpUrl(next.logoUrl) && !next.logoUrl.startsWith("/")) {
    return { error: "Logo URL must start with https://" };
  }
  if (next.autoSmsEnabled && !next.autoSmsTemplate) return { error: "Auto SMS message can't be empty." };
  if (!next.couponOffer) return { error: "Coupon offer can't be empty." };

  await saveSettings(next);
  revalidatePath("/", "layout");
  return { ok: true, message: "Settings saved." };
}

const LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

export async function uploadLogo(formData: FormData): Promise<{ url?: string; error?: string }> {
  await requireAdmin();
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an image to upload." };
  if (!LOGO_TYPES.has(file.type)) return { error: "Logo must be a PNG, JPG, WebP or GIF image." };
  if (file.size > LOGO_MAX_BYTES) return { error: "Logo must be under 2 MB." };

  const data = Buffer.from(await file.arrayBuffer());
  const url = `/logo?v=${Date.now().toString(36)}`;
  const sql = await db();
  await sql.begin(async (tx) => {
    await tx`
      insert into assets (name, content_type, data) values ('logo', ${file.type}, ${data})
      on conflict (name) do update set content_type = excluded.content_type, data = excluded.data, updated_at = now()
    `;
    await tx`
      insert into settings (key, value) values ('logo_url', ${url})
      on conflict (key) do update set value = excluded.value
    `;
  });
  revalidatePath("/", "layout");
  return { url };
}

export async function removeLogo() {
  await requireAdmin();
  const sql = await db();
  await sql.begin(async (tx) => {
    await tx`delete from assets where name = 'logo'`;
    await tx`
      insert into settings (key, value) values ('logo_url', '')
      on conflict (key) do update set value = excluded.value
    `;
  });
  revalidatePath("/", "layout");
}

export async function sendTestSms(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  if (!twilioConfigured()) return { error: "Twilio is not configured. Add the TWILIO_* environment variables." };

  const phone = normalizePhone(String(formData.get("phone") ?? ""), process.env.DEFAULT_COUNTRY_CODE || "1");
  if (!phone) return { error: "Enter a valid phone number." };

  const settings = await getSettings();
  const body = await buildLeadMessage(settings.autoSmsTemplate, { id: null, name: "Test Customer" }, settings);
  const res = await sendAndLog({ leadId: null, to: phone, body, kind: "test" });
  return res.ok ? { ok: true, message: `Test SMS sent to ${phone}.` } : { error: res.error };
}

export async function markCouponRedeemed(couponId: number) {
  await requireAdmin();
  const sql = await db();
  await sql`update coupons set redeemed_at = now() where id = ${Number(couponId)} and redeemed_at is null`;
  revalidatePath("/admin/coupons");
}

export async function requestCouponUndo(couponId: number, reason: string): Promise<{ error?: string }> {
  await requireAdmin();
  const sql = await db();
  const [coupon] = await sql<{ redeemed_at: Date | null }[]>`select redeemed_at from coupons where id = ${Number(couponId)}`;
  if (!coupon) return { error: "That coupon no longer exists." };
  if (!coupon.redeemed_at) return { error: "That coupon isn't redeemed." };

  await sql`
    insert into undo_requests (coupon_id, reason) values (${Number(couponId)}, ${reason.trim().slice(0, 300)})
    on conflict (coupon_id) where status = 'pending' do nothing
  `;
  revalidatePath("/admin", "layout");
  return {};
}

export async function unlockOwner(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  if (!ownerConfigured()) return { error: "OWNER_PASSWORD is not set in Vercel yet." };
  if (!(await checkPassword(String(formData.get("password") ?? ""), process.env.OWNER_PASSWORD))) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    return { error: "Incorrect owner password." };
  }

  (await cookies()).set(OWNER_COOKIE, await createSessionToken("owner"), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/admin",
    maxAge: OWNER_MAX_AGE,
  });
  redirect("/admin/owner");
}

export async function lockOwner() {
  (await cookies()).delete({ name: OWNER_COOKIE, path: "/admin" });
  redirect("/admin/owner");
}

export async function decideUndoRequest(requestId: number, approve: boolean): Promise<{ error?: string }> {
  await requireAdmin();
  if (!(await ownerUnlocked())) return { error: "Unlock the Owner section first." };

  const sql = await db();
  await sql.begin(async (tx) => {
    const [request] = await tx<{ coupon_id: number }[]>`
      update undo_requests set status = ${approve ? "approved" : "declined"}, decided_at = now()
      where id = ${Number(requestId)} and status = 'pending'
      returning coupon_id
    `;
    if (request && approve) await tx`update coupons set redeemed_at = null where id = ${request.coupon_id}`;
  });
  revalidatePath("/admin", "layout");
  return {};
}

export type ScannedCoupon = {
  code: string;
  name: string;
  phone: string | null;
  offer: string;
  status: "valid" | "redeemed" | "expired";
  expiresAt: string;
  redeemedAt: string;
};

export async function lookupCoupon(input: string): Promise<{ coupon?: ScannedCoupon; error?: string }> {
  await requireAdmin();
  const code = normalizeCode(input);
  if (!code) return { error: "That isn't a coupon code." };

  const sql = await db();
  const [row] = await sql<
    { code: string; name: string; phone: string | null; offer: string; expires_at: Date | null; redeemed_at: Date | null }[]
  >`
    select c.code, c.name, l.phone, c.offer, c.expires_at, c.redeemed_at
    from coupons c left join leads l on l.id = c.lead_id
    where c.code = ${code}
  `;
  if (!row) return { error: `No coupon found with code ${code}.` };

  const expired = row.expires_at !== null && row.expires_at < new Date();
  return {
    coupon: {
      code: row.code,
      name: row.name,
      phone: row.phone ? formatPhone(row.phone) : null,
      offer: row.offer,
      status: row.redeemed_at ? "redeemed" : expired ? "expired" : "valid",
      expiresAt: formatDateTime(row.expires_at),
      redeemedAt: formatDateTime(row.redeemed_at),
    },
  };
}

/** Redeems a coupon only if nobody else has, so two staff scanning at once can't both use it. */
export async function redeemCouponByCode(input: string): Promise<{ redeemedAt?: string; error?: string }> {
  await requireAdmin();
  const sql = await db();
  const [row] = await sql<{ redeemed_at: Date }[]>`
    update coupons set redeemed_at = now()
    where code = ${normalizeCode(input)} and redeemed_at is null
    returning redeemed_at
  `;
  if (!row) return { error: "This coupon was already redeemed." };
  revalidatePath("/admin/coupons");
  revalidatePath(`/c/${normalizeCode(input)}`);
  return { redeemedAt: formatDateTime(row.redeemed_at) };
}

export async function deleteCoupon(couponId: number) {
  await requireAdmin();
  const sql = await db();
  await sql`delete from coupons where id = ${Number(couponId)}`;
  revalidatePath("/admin/coupons");
}
