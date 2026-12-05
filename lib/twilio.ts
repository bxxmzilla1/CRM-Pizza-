import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export type SendResult =
  | { ok: true; sid: string; status: string }
  | { ok: false; error: string; code?: number };

/** Twilio error code returned when the recipient has replied STOP. */
export const OPTED_OUT_ERROR = 21610;

export function twilioConfigured() {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      (process.env.TWILIO_PHONE_NUMBER || process.env.TWILIO_MESSAGING_SERVICE_SID),
  );
}

export function twilioSender() {
  return process.env.TWILIO_MESSAGING_SERVICE_SID
    ? `Messaging Service ${process.env.TWILIO_MESSAGING_SERVICE_SID}`
    : process.env.TWILIO_PHONE_NUMBER || null;
}

export function statusCallbackUrl() {
  const base =
    process.env.PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return base ? `${base.replace(/\/+$/, "")}/api/twilio/status` : null;
}

export async function sendSms(to: string, body: string): Promise<SendResult> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token || !twilioConfigured()) {
    return { ok: false, error: "Twilio is not configured" };
  }

  const params = new URLSearchParams({ To: to, Body: body });
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) {
    params.set("MessagingServiceSid", process.env.TWILIO_MESSAGING_SERVICE_SID);
  } else {
    params.set("From", process.env.TWILIO_PHONE_NUMBER!);
  }
  const callback = statusCallbackUrl();
  if (callback) params.set("StatusCallback", callback);

  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params,
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as {
      sid?: string;
      status?: string;
      message?: string;
      code?: number;
    };
    if (!res.ok || !data.sid) {
      return { ok: false, error: data.message || `Twilio returned HTTP ${res.status}`, code: data.code };
    }
    return { ok: true, sid: data.sid, status: data.status || "queued" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Network error contacting Twilio" };
  }
}

/** Verifies the X-Twilio-Signature header of a webhook request. */
export function validateTwilioSignature(signature: string, url: string, params: Record<string, string>) {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token) return false;
  const payload =
    url +
    Object.keys(params)
      .sort()
      .map((key) => key + params[key])
      .join("");
  const expected = createHmac("sha1", token).update(payload, "utf8").digest();
  const given = Buffer.from(signature, "base64");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
