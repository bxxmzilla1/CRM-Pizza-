import { db } from "@/lib/db";
import { OPTED_OUT_ERROR, statusCallbackUrl, validateTwilioSignature } from "@/lib/twilio";

const FINAL_STATUSES = ["delivered", "undelivered", "failed", "read"];

export async function POST(request: Request) {
  const form = await request.formData();
  const params: Record<string, string> = {};
  form.forEach((value, key) => {
    params[key] = String(value);
  });

  const url = statusCallbackUrl();
  const signature = request.headers.get("x-twilio-signature");
  if (!url || !signature || !validateTwilioSignature(signature, url, params)) {
    return new Response("Forbidden", { status: 403 });
  }

  const sid = params.MessageSid;
  const status = params.MessageStatus;
  if (!sid || !status) return new Response(null, { status: 204 });

  const error = params.ErrorCode ? `Twilio error ${params.ErrorCode}` : null;
  const sql = await db();
  // Callbacks can arrive out of order, so never downgrade a final status.
  await sql`
    update sms_messages
    set status = ${status}, error = coalesce(${error}, error), updated_at = now()
    where twilio_sid = ${sid}
      ${FINAL_STATUSES.includes(status) ? sql`` : sql`and status not in ${sql(FINAL_STATUSES)}`}
  `;
  if (params.ErrorCode === String(OPTED_OUT_ERROR) && params.To) {
    await sql`update leads set opted_out = true where phone = ${params.To}`;
  }
  return new Response(null, { status: 204 });
}
