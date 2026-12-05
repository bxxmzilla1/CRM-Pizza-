import "server-only";
import { db } from "./db";

const API = "https://zernio.com/api/v1";

const KEY = "zernio_api_key";
const PROFILE = "zernio_profile_id";
const INVITE_URL = "zernio_invite_url";
const INVITE_EXPIRES = "zernio_invite_expires";

export class ZernioError extends Error {}

async function readSettings(keys: string[]) {
  const sql = await db();
  const rows = await sql<{ key: string; value: string }[]>`select key, value from settings where key in ${sql(keys)}`;
  return new Map(rows.map((r) => [r.key, r.value]));
}

async function writeSettings(values: Record<string, string>) {
  const sql = await db();
  const rows = Object.entries(values).map(([key, value]) => ({ key, value }));
  await sql`
    insert into settings ${sql(rows, "key", "value")}
    on conflict (key) do update set value = excluded.value
  `;
}

export async function getZernioKey() {
  return (await readSettings([KEY])).get(KEY) || process.env.ZERNIO_API_KEY || "";
}

export async function saveZernioKey(apiKey: string) {
  // A new key may belong to a different Zernio account, so forget anything tied to the old one.
  await writeSettings({ [KEY]: apiKey, [PROFILE]: "", [INVITE_URL]: "", [INVITE_EXPIRES]: "" });
}

export function maskKey(key: string) {
  return key.length > 8 ? `${key.slice(0, 4)}••••••••${key.slice(-4)}` : "••••••••";
}

export async function zernio<T>(path: string, init: { method?: string; body?: unknown; apiKey?: string } = {}) {
  const apiKey = init.apiKey ?? (await getZernioKey());
  if (!apiKey) throw new ZernioError("Add your Zernio API key in Settings first.");

  const res = await fetch(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new ZernioError("Zernio rejected the API key. Double-check it in Settings.");
    throw new ZernioError(data?.error || data?.message || `Zernio request failed (${res.status}).`);
  }
  return data as T;
}

type Profile = { _id: string; name: string };

/** The Zernio profile that holds this shop's accounts, created on first use. */
export async function getProfileId() {
  const stored = (await readSettings([PROFILE])).get(PROFILE);
  if (stored) return stored;

  const { profiles } = await zernio<{ profiles: Profile[] }>("/profiles");
  let id = profiles[0]?._id;
  if (!id) {
    const created = await zernio<{ profile: Profile }>("/profiles", {
      method: "POST",
      body: { name: process.env.BUSINESS_NAME || "Buster's Pizza & Donair" },
    });
    id = created.profile._id;
  }
  await writeSettings({ [PROFILE]: id });
  return id;
}

export type InstagramAccount = {
  _id: string;
  username?: string;
  displayName?: string;
  profilePicture?: string | null;
  profileUrl?: string;
  isActive: boolean;
  needsReconnection?: boolean;
};

export async function listInstagramAccounts() {
  const profileId = await getProfileId();
  const { accounts } = await zernio<{ accounts: (InstagramAccount & { platform: string })[] }>(
    `/accounts?profileId=${encodeURIComponent(profileId)}`,
  );
  return accounts.filter((a) => a.platform === "instagram");
}

export type ConnectLink = { url: string; expiresAt: string };

export async function getSavedConnectLink(): Promise<ConnectLink | null> {
  const s = await readSettings([INVITE_URL, INVITE_EXPIRES]);
  const url = s.get(INVITE_URL);
  const expiresAt = s.get(INVITE_EXPIRES) ?? "";
  if (!url || (expiresAt && new Date(expiresAt) < new Date())) return null;
  return { url, expiresAt };
}

export async function createConnectLink(): Promise<ConnectLink> {
  const profileId = await getProfileId();
  const { invite } = await zernio<{ invite: { inviteUrl: string; expiresAt: string } }>("/platform-invites", {
    method: "POST",
    body: { profileId, platform: "instagram", expiresInDays: 7 },
  });
  await writeSettings({ [INVITE_URL]: invite.inviteUrl, [INVITE_EXPIRES]: invite.expiresAt ?? "" });
  return { url: invite.inviteUrl, expiresAt: invite.expiresAt };
}

export async function disconnectAccount(accountId: string) {
  await zernio(`/accounts/${encodeURIComponent(accountId)}`, { method: "DELETE" });
}

export type SocialPost = {
  _id: string;
  content?: string | null;
  status: string;
  scheduledFor?: string;
  createdAt?: string;
  mediaItems?: { type: string; url: string; thumbnail?: string }[];
  platforms?: {
    platform: string;
    status?: string;
    publishedAt?: string;
    platformPostUrl?: string;
    errorMessage?: string;
    platformSpecificData?: { contentType?: string };
  }[];
};

export async function listInstagramPosts() {
  const profileId = await getProfileId();
  const { posts } = await zernio<{ posts: SocialPost[] }>(
    `/posts?profileId=${encodeURIComponent(profileId)}&platform=instagram&limit=30`,
  );
  return posts;
}
