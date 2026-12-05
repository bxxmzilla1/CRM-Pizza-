import "server-only";
import { db } from "./db";
import { OPTED_OUT_ERROR, sendSms } from "./twilio";

export type SmsKind = "auto" | "manual" | "test";

/** Sends an SMS through Twilio and records the attempt in sms_messages. */
export async function sendAndLog(params: {
  leadId: number | null;
  to: string;
  body: string;
  kind: SmsKind;
}) {
  const sql = await db();
  const result = await sendSms(params.to, params.body);

  await sql`
    insert into sms_messages (lead_id, to_phone, body, kind, status, twilio_sid, error)
    values (
      ${params.leadId}, ${params.to}, ${params.body}, ${params.kind},
      ${result.ok ? result.status : "failed"},
      ${result.ok ? result.sid : null},
      ${result.ok ? null : result.error}
    )
  `;

  if (!result.ok && result.code === OPTED_OUT_ERROR) {
    await sql`update leads set opted_out = true where phone = ${params.to}`;
  }
  return result;
}
