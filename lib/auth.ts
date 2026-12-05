export const SESSION_COOKIE = "admin_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7;
export const OWNER_COOKIE = "owner_session";
export const OWNER_MAX_AGE = 60 * 60 * 12;

type Scope = "admin" | "owner";

const encoder = new TextEncoder();

function secret(scope: Scope) {
  const base = process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || "";
  // Staff may know ADMIN_PASSWORD, so owner sessions are also keyed on OWNER_PASSWORD.
  return scope === "owner" ? `${base}|owner|${process.env.OWNER_PASSWORD ?? ""}` : base;
}

async function hmacKey(scope: Scope) {
  return crypto.subtle.importKey("raw", encoder.encode(secret(scope)), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

function toHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string) {
  if (!/^[0-9a-f]+$/.test(hex) || hex.length % 2) return null;
  return Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16));
}

export function adminConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD);
}

export function ownerConfigured() {
  return Boolean(process.env.OWNER_PASSWORD);
}

export async function createSessionToken(scope: Scope = "admin") {
  const expires = Math.floor(Date.now() / 1000) + (scope === "owner" ? OWNER_MAX_AGE : SESSION_MAX_AGE);
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(scope), encoder.encode(`${scope}.${expires}`));
  return `${expires}.${toHex(signature)}`;
}

export async function verifySessionToken(token: string | undefined, scope: Scope = "admin") {
  if (!token || !adminConfigured() || (scope === "owner" && !ownerConfigured())) return false;
  const [expires, signature] = token.split(".");
  const bytes = signature ? fromHex(signature) : null;
  if (!bytes || !/^\d+$/.test(expires) || Number(expires) < Date.now() / 1000) return false;
  return crypto.subtle.verify("HMAC", await hmacKey(scope), bytes, encoder.encode(`${scope}.${expires}`));
}

export async function checkPassword(input: string, expected = process.env.ADMIN_PASSWORD) {
  if (!expected) return false;
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(input)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
