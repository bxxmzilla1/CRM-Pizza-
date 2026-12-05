import { after, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { getSettings } from "@/lib/settings";
import { sendAndLog } from "@/lib/sms";
import { renderTemplate, templateVars } from "@/lib/template";
import { twilioConfigured } from "@/lib/twilio";

export const maxDuration = 30;

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const name = String(body.name ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  const phone = normalizePhone(String(body.phone ?? ""), process.env.DEFAULT_COUNTRY_CODE || "1");

  if (name.length < 2) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (!phone) return NextResponse.json({ error: "Please enter a valid mobile number." }, { status: 400 });
  if (body.consent !== true) {
    return NextResponse.json({ error: "Please agree to receive text messages to continue." }, { status: 400 });
  }

  try {
    const settings = await getSettings();
    const redirectUrl = settings.reviewUrl || "/thanks";

    // Bots that fill the hidden field get a normal-looking response but nothing is stored.
    if (body.company) return NextResponse.json({ redirectUrl });

    const sql = await db();
    const [lead] = await sql<{ id: number; name: string; phone: string; opted_out: boolean }[]>`
      insert into leads (name, phone, sms_consent)
      values (${name}, ${phone}, true)
      on conflict (phone) do update
        set name = excluded.name,
            sms_consent = true,
            submissions = leads.submissions + 1,
            updated_at = now()
      returning id, name, phone, opted_out
    `;

    if (settings.autoSmsEnabled && twilioConfigured() && !lead.opted_out) {
      after(async () => {
        const [recent] = await sql`
          select 1 from sms_messages
          where lead_id = ${lead.id} and kind = 'auto' and status <> 'failed'
            and created_at > now() - interval '24 hours'
          limit 1
        `;
        if (recent) return;
        const message = renderTemplate(settings.autoSmsTemplate, templateVars(lead, settings));
        await sendAndLog({ leadId: lead.id, to: lead.phone, body: message, kind: "auto" });
      });
    }

    return NextResponse.json({ redirectUrl });
  } catch (err) {
    console.error("Failed to save lead", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
