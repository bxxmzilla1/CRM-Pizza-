import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySessionToken } from "./auth";

/** Redirects to the login page unless the request carries a valid admin session. */
export async function requireAdmin() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await verifySessionToken(token))) redirect("/admin/login");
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
