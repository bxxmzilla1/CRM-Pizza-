import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { db } from "@/lib/db";

function csvCell(value: unknown) {
  let text = value instanceof Date ? value.toISOString() : String(value ?? "");
  // Stop spreadsheet apps from executing customer-entered text as a formula.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export async function GET() {
  if (!(await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value))) {
    return new Response("Unauthorized", { status: 401 });
  }

  const sql = await db();
  const rows = await sql`
    select l.name, l.phone, l.submissions, l.opted_out, l.created_at, l.updated_at,
           (select count(*)::int from sms_messages m where m.lead_id = l.id and m.status <> 'failed') as sms_sent
    from leads l
    order by l.created_at desc
  `;

  const header = ["Name", "Phone", "Submissions", "Opted out", "First seen", "Last seen", "SMS sent"];
  const lines = rows.map((r) =>
    [r.name, r.phone, r.submissions, r.opted_out ? "yes" : "no", r.created_at, r.updated_at, r.sms_sent]
      .map(csvCell)
      .join(","),
  );

  const date = new Date().toISOString().slice(0, 10);
  return new Response([header.join(","), ...lines].join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leads-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
