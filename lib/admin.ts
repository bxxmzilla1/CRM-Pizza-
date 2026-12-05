import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { OWNER_COOKIE, SESSION_COOKIE, verifySessionToken } from "./auth";

/** Redirects to the login page unless the request carries a valid admin session. */
export async function requireAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token))) redirect("/admin/login");
}

/** True when the owner has unlocked the Owner section with OWNER_PASSWORD. */
export async function ownerUnlocked() {
  return verifySessionToken((await cookies()).get(OWNER_COOKIE)?.value, "owner");
}

export function appTimezone() {
  return process.env.APP_TIMEZONE || "America/Edmonton";
}

export function formatDateTime(date: Date | string | null) {
  if (!date) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: appTimezone(),
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(date));
}
