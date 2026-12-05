"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { InstagramAccount } from "@/lib/zernio";
import { createSocialPost, presignSocialMedia, uploadSocialMediaViaServer } from "../../social-actions";

type Kind = "post" | "reel" | "story";

type Item = {
  id: string;
  file: File;
  preview: string;
  type: "image" | "video";
  progress: number;
  url?: string;
  error?: string;
};

const KINDS: { id: Kind; label: string; hint: string }[] = [
  { id: "post", label: "Post", hint: "Photos or videos in the feed. Add up to 10 for a carousel." },
  { id: "reel", label: "Reel", hint: "One vertical video (9:16), up to 15 minutes." },
  { id: "story", label: "Story", hint: "One photo or video (up to 60s). Disappears after 24 hours." },
];

const ACCEPT: Record<Kind, string> = {
  post: "image/jpeg,image/png,video/mp4,video/quicktime",
  reel: "video/mp4,video/quicktime",
  story: "image/jpeg,image/png,video/mp4,video/quicktime",
};

const SERVER_FALLBACK_MAX = 3.5 * 1024 * 1024;

function putWithProgress(url: string, file: File, onProgress: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status}).`)));
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(file);
  });
}

async function uploadFile(file: File, onProgress: (pct: number) => void) {
  const presigned = await presignSocialMedia({ name: file.name, type: file.type, size: file.size });
  if ("error" in presigned && presigned.error) throw new Error(presigned.error);
  const { uploadUrl, publicUrl } = presigned as { uploadUrl: string; publicUrl: string };

  try {
    await putWithProgress(uploadUrl, file, onProgress);
  } catch (err) {
    if ((err as Error).message !== "network" || file.size > SERVER_FALLBACK_MAX) {
      throw new Error(
        (err as Error).message === "network" ? "Upload blocked by the browser. Try a smaller file." : (err as Error).message,
      );
    }
    const fd = new FormData();
    fd.set("file", file);
    fd.set("uploadUrl", uploadUrl);
    const res = await uploadSocialMediaViaServer(fd);
    if (res.error) throw new Error(res.error);
  }
  onProgress(100);
  return publicUrl;
}

function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function SocialComposer({ accounts }: { accounts: InstagramAccount[] }) {
  const [kind, setKind] = useState<Kind>("post");
  const [accountId, setAccountId] = useState(accounts[0]?._id ?? "");
  const [items, setItems] = useState<Item[]>([]);
  const [caption, setCaption] = useState("");
  const [shareToFeed, setShareToFeed] = useState(true);
  const [mode, setMode] = useState<"now" | "schedule">("now");
  const [when, setWhen] = useState("");
  const [result, setResult] = useState<{ ok?: boolean; text: string } | null>(null);
  const [submitting, startSubmit] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.preview)), []);

  const update = (id: string, patch: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setResult(null);
    const max = kind === "post" ? 10 : 1;
    const incoming = [...files].slice(0, max).map<Item>((file) => ({
      id: crypto.randomUUID(),
      file,
      preview: URL.createObjectURL(file),
      type: file.type.startsWith("video/") ? "video" : "image",
      progress: 0,
    }));
    setItems((list) => {
      const next = max === 1 ? incoming : [...list, ...incoming].slice(0, max);
      list.filter((i) => !next.includes(i)).forEach((i) => URL.revokeObjectURL(i.preview));
      return next;
    });
    for (const item of incoming) {
      uploadFile(item.file, (progress) => update(item.id, { progress }))
        .then((url) => update(item.id, { url }))
        .catch((err: Error) => update(item.id, { error: err.message }));
    }
    if (input.current) input.current.value = "";
  }

  function remove(id: string) {
    setItems((list) => {
      const gone = list.find((i) => i.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return list.filter((i) => i.id !== id);
    });
  }

  function chooseKind(next: Kind) {
    setKind(next);
    setResult(null);
    if (next !== "post" && items.length > 1) setItems((list) => list.slice(0, 1));
  }

  const uploading = items.some((i) => !i.url && !i.error);
  const problem = (() => {
    if (!items.length) return "Add a photo or video.";
    if (items.some((i) => i.error)) return "Remove the files that failed to upload.";
    if (kind === "reel" && items[0].type !== "video") return "A reel needs a video.";
    if (mode === "schedule" && !when) return "Pick a date and time.";
    if (caption.length > 2200) return "Caption is too long.";
    return null;
  })();

  function submit() {
    if (problem || uploading) return;
    setResult(null);
    startSubmit(async () => {
      const res = await createSocialPost({
        accountId,
        kind,
        caption,
        media: items.map((i) => ({ url: i.url!, type: i.type })),
        scheduledFor: mode === "schedule" ? new Date(when).toISOString() : null,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        shareToFeed,
      });
      if (res.error) return setResult({ text: res.error });
      setResult({ ok: true, text: res.message ?? "Done." });
      items.forEach((i) => URL.revokeObjectURL(i.preview));
      setItems([]);
      setCaption("");
      setWhen("");
      setMode("now");
    });
  }

  const single = items[0];

  return (
    <section className="card space-y-5 p-5">
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface p-1">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => chooseKind(k.id)}
            className={`rounded-lg py-2 text-sm font-semibold transition ${
              kind === k.id ? "bg-white text-brand shadow-sm" : "text-muted hover:text-brand-ink"
            }`}
          >
            {k.label}
          </button>
        ))}
      </div>
      <p className="-mt-2 text-xs text-muted">{KINDS.find((k) => k.id === kind)!.hint}</p>

      {accounts.length > 1 && (
        <div>
          <label htmlFor="account" className="label">
            Account
          </label>
          <select id="account" className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a._id} value={a._id}>
                @{a.username ?? a.displayName}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <span className="label">{kind === "post" ? "Photos & videos" : kind === "reel" ? "Video" : "Photo or video"}</span>
        <input
          ref={input}
          type="file"
          accept={ACCEPT[kind]}
          multiple={kind === "post"}
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />
        <div
          className="grid grid-cols-3 gap-2 sm:grid-cols-4"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            addFiles(e.dataTransfer.files);
          }}
        >
          {items.map((item, index) => (
            <div
              key={item.id}
              className={`relative overflow-hidden rounded-xl bg-neutral-900 ${
                kind === "post" ? "aspect-square" : "aspect-[9/16]"
              }`}
            >
              {item.type === "video" ? (
                <video src={item.preview} className="h-full w-full object-cover" muted playsInline preload="metadata" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.preview} alt="" className="h-full w-full object-cover" />
              )}
              {kind === "post" && items.length > 1 && (
                <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-1.5 text-[11px] font-bold text-white">
                  {index + 1}
                </span>
              )}
              <button
                type="button"
                onClick={() => remove(item.id)}
                className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-sm text-white"
                aria-label="Remove"
              >
                ×
              </button>
              {item.error ? (
                <p className="absolute inset-x-0 bottom-0 bg-brand-dark/90 p-1.5 text-[11px] leading-tight text-white">
                  {item.error}
                </p>
              ) : (
                !item.url && (
                  <div className="absolute inset-x-2 bottom-2 h-1.5 overflow-hidden rounded-full bg-white/30">
                    <div className="h-full bg-white transition-all" style={{ width: `${item.progress}%` }} />
                  </div>
                )
              )}
            </div>
          ))}
          {(kind === "post" ? items.length < 10 : !single) && (
            <button
              type="button"
              onClick={() => input.current?.click()}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line text-muted transition hover:border-brand hover:text-brand ${
                kind === "post" ? "aspect-square" : "aspect-[9/16]"
              }`}
            >
              <span className="text-2xl leading-none">+</span>
              <span className="text-xs font-medium">{items.length ? "Add more" : "Add"}</span>
            </button>
          )}
        </div>
        {kind === "post" && items.length === 1 && single.type === "video" && (
          <p className="mt-2 text-xs text-muted">Instagram publishes a single video as a Reel.</p>
        )}
      </div>

      {kind === "story" ? (
        <p className="rounded-lg bg-surface px-3 py-2 text-xs text-muted">
          Instagram doesn&apos;t show captions on stories, so there&apos;s no caption here.
        </p>
      ) : (
        <div>
          <label htmlFor="caption" className="label">
            Caption
          </label>
          <textarea
            id="caption"
            rows={5}
            className="input resize-y"
            placeholder={kind === "reel" ? "Fresh out of the oven 🍕 #pizza" : "Write a caption... #pizza #donair"}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />
          <p className={`mt-1 text-right text-xs ${caption.length > 2200 ? "font-semibold text-brand" : "text-muted"}`}>
            {caption.length.toLocaleString()} / 2,200
          </p>
          {kind === "reel" && (
            <label className="mt-1 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-brand"
                checked={shareToFeed}
                onChange={(e) => setShareToFeed(e.target.checked)}
              />
              Also show in the main feed
            </label>
          )}
        </div>
      )}

      <div className="space-y-3 border-t border-line pt-4">
        <div className="flex gap-4 text-sm font-medium">
          {(["now", "schedule"] as const).map((m) => (
            <label key={m} className="flex items-center gap-2">
              <input
                type="radio"
                name="when"
                className="h-4 w-4 accent-brand"
                checked={mode === m}
                onChange={() => {
                  setMode(m);
                  if (m === "schedule" && !when) setWhen(toLocalInput(new Date(Date.now() + 60 * 60 * 1000)));
                }}
              />
              {m === "now" ? "Post now" : "Schedule"}
            </label>
          ))}
        </div>
        {mode === "schedule" && (
          <input
            type="datetime-local"
            className="input"
            value={when}
            min={toLocalInput(new Date(Date.now() + 2 * 60 * 1000))}
            onChange={(e) => setWhen(e.target.value)}
          />
        )}

        {result && (
          <p
            className={`rounded-lg px-3 py-2 text-sm font-medium ${
              result.ok ? "bg-green-50 text-green-800" : "bg-brand-soft text-brand-dark"
            }`}
          >
            {result.text}
          </p>
        )}

        <button
          type="button"
          className="btn-primary w-full"
          onClick={submit}
          disabled={Boolean(problem) || uploading || submitting}
          title={problem ?? undefined}
        >
          {submitting
            ? "Sending..."
            : uploading
              ? "Uploading..."
              : mode === "schedule"
                ? `Schedule ${KINDS.find((k) => k.id === kind)!.label.toLowerCase()}`
                : `Publish ${KINDS.find((k) => k.id === kind)!.label.toLowerCase()} now`}
        </button>
        {problem && items.length > 0 && <p className="text-center text-xs text-muted">{problem}</p>}
      </div>
    </section>
  );
}
