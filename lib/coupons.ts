import "server-only";
import { randomInt } from "node:crypto";
import { db } from "./db";
import type { Settings } from "./settings";
import { renderTemplate, templateUsesCoupon, templateVars } from "./template";
import { couponLink } from "./url";

// No 0/O, 1/I/L so codes are easy to read out loud at the counter.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;

export function normalizeCode(input: string) {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function generateCode() {
  return Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

/** Returns the lead's current unused coupon, or issues a new one. */
export async function issueCoupon(lead: { id: number | null; name: string }, settings: Settings) {
  const sql = await db();

  if (lead.id !== null) {
    const [existing] = await sql<{ code: string }[]>`
      select code from coupons
      where lead_id = ${lead.id} and redeemed_at is null and (expires_at is null or expires_at > now())
      order by created_at desc limit 1
    `;
    if (existing) return existing.code;
  }

  const days = settings.couponValidDays;
  for (let attempt = 0; attempt < 5; attempt++) {
    const [row] = await sql<{ code: string }[]>`
      insert into coupons (code, lead_id, name, offer, terms, expires_at)
      values (
        ${generateCode()}, ${lead.id}, ${lead.name}, ${settings.couponOffer}, ${settings.couponTerms},
        ${days > 0 ? sql`now() + ${`${days} days`}::interval` : null}
      )
      on conflict (code) do nothing
      returning code
    `;
    if (row) return row.code;
  }
  throw new Error("Could not generate a unique coupon code");
}

/** Renders an SMS template for a lead, issuing a coupon only if the template uses {coupon}. */
export async function buildLeadMessage(
  template: string,
  lead: { id: number | null; name: string },
  settings: Settings,
) {
  const link = templateUsesCoupon(template) ? couponLink(await issueCoupon(lead, settings)) : "";
  return renderTemplate(template, templateVars(lead, settings, link));
}
