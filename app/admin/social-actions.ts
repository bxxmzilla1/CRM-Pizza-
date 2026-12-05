"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import {
  createConnectLink,
  disconnectAccount,
  saveZernioKey,
  zernio,
  ZernioError,
  type ConnectLink,
} from "@/lib/zernio";
import type { FormState } from "./actions";

function message(err: unknown) {
  if (err instanceof ZernioError) return err.message;
  console.error("Zernio request failed", err);
  return "Couldn't reach Zernio. Try again in a moment.";
}

function refresh() {
  revalidatePath("/admin/settings");
  revalidatePath("/admin/social");
}

export async function saveZernioApiKey(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const apiKey = String(formData.get("apiKey") ?? "").trim();
  if (!apiKey) return { error: "Paste your Zernio API key." };

  try {
    await zernio("/profiles", { apiKey });
  } catch (err) {
    return { error: err instanceof ZernioError && /rejected/.test(err.message) ? "That API key isn't valid." : message(err) };
  }
  await saveZernioKey(apiKey);
  refresh();
  return { ok: true, message: "API key saved." };
}

export async function removeZernioApiKey() {
  await requireAdmin();
  await saveZernioKey("");
  refresh();
}

export async function createInstagramConnectLink(): Promise<{ link?: ConnectLink; error?: string }> {
  await requireAdmin();
  try {
    return { link: await createConnectLink() };
  } catch (err) {
    return { error: message(err) };
  }
}

export async function disconnectInstagram(accountId: string): Promise<{ error?: string }> {
  await requireAdmin();
  try {
    await disconnectAccount(accountId);
  } catch (err) {
    return { error: message(err) };
  }
  refresh();
  return {};
}

const MEDIA_TYPES: Record<string, "image" | "video"> = {
  "image/jpeg": "image",
  "image/png": "image",
  "video/mp4": "video",
  "video/quicktime": "video",
};

export async function presignSocialMedia(file: { name: string; type: string; size: number }) {
  await requireAdmin();
  if (!MEDIA_TYPES[file.type]) return { error: "Use JPG or PNG photos and MP4 or MOV videos." };
  if (file.size > 300 * 1024 * 1024) return { error: "Videos must be under 300 MB for Instagram." };
  try {
    const res = await zernio<{ uploadUrl: string; publicUrl: string }>("/media/presign", {
      method: "POST",
      body: { filename: file.name.slice(-100) || "upload", contentType: file.type, size: file.size },
    });
    return { uploadUrl: res.uploadUrl, publicUrl: res.publicUrl };
  } catch (err) {
    return { error: message(err) };
  }
}

/** Fallback for browsers that can't upload straight to Zernio's storage. Small files only. */
export async function uploadSocialMediaViaServer(formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();
  const file = formData.get("file");
  const uploadUrl = String(formData.get("uploadUrl") ?? "");
  if (!(file instanceof File) || !uploadUrl.startsWith("https://")) return { error: "Upload failed." };

  const res = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: Buffer.from(await file.arrayBuffer()),
  });
  return res.ok ? {} : { error: `Upload failed (${res.status}).` };
}

export type NewSocialPost = {
  accountId: string;
  kind: "post" | "reel" | "story";
  caption: string;
  media: { url: string; type: "image" | "video" }[];
  scheduledFor: string | null;
  timezone: string;
  shareToFeed: boolean;
};

export async function createSocialPost(input: NewSocialPost): Promise<{ ok?: true; message?: string; error?: string }> {
  await requireAdmin();
  const { accountId, kind, media } = input;
  const caption = input.caption.trim();

  if (!accountId) return { error: "Choose an Instagram account." };
  if (!media.length || media.some((m) => !m.url.startsWith("https://"))) return { error: "Add a photo or video." };
  if (caption.length > 2200) return { error: "Captions can be at most 2,200 characters." };
  if (kind === "reel" && (media.length !== 1 || media[0].type !== "video")) {
    return { error: "A reel needs exactly one video." };
  }
  if (kind === "story" && media.length !== 1) return { error: "A story takes one photo or video." };
  if (kind === "post" && media.length > 10) return { error: "A post can have at most 10 photos or videos." };

  let when: Record<string, unknown> = { publishNow: true };
  if (input.scheduledFor) {
    const at = new Date(input.scheduledFor);
    if (Number.isNaN(at.getTime())) return { error: "Pick a valid date and time." };
    if (at.getTime() < Date.now() + 60_000) return { error: "Pick a time at least a minute from now." };
    when = { scheduledFor: at.toISOString(), timezone: input.timezone || "UTC" };
  }

  const platformSpecificData =
    kind === "story" ? { contentType: "story" } : kind === "reel" ? { shareToFeed: input.shareToFeed } : undefined;

  try {
    await zernio("/posts", {
      method: "POST",
      body: {
        content: kind === "story" ? "" : caption,
        mediaItems: media,
        platforms: [{ platform: "instagram", accountId, ...(platformSpecificData && { platformSpecificData }) }],
        ...when,
      },
    });
  } catch (err) {
    return { error: message(err) };
  }

  revalidatePath("/admin/social");
  const label = kind === "story" ? "Story" : kind === "reel" ? "Reel" : "Post";
  return { ok: true, message: input.scheduledFor ? `${label} scheduled.` : `${label} sent to Instagram.` };
}

export async function deleteSocialPost(postId: string): Promise<{ error?: string }> {
  await requireAdmin();
  try {
    await zernio(`/posts/${encodeURIComponent(postId)}`, { method: "DELETE" });
  } catch (err) {
    return { error: message(err) };
  }
  revalidatePath("/admin/social");
  return {};
}
