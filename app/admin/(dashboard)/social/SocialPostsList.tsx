"use client";

import { useState, useTransition } from "react";
import { LocalTime } from "@/components/LocalTime";
import type { SocialPost } from "@/lib/zernio";
import { deleteSocialPost } from "../../social-actions";

const STATUS: Record<string, { label: string; className: string }> = {
  scheduled: { label: "Scheduled", className: "bg-blue-100 text-blue-800" },
  publishing: { label: "Publishing", className: "bg-amber-100 text-amber-800" },
  published: { label: "Published", className: "bg-green-100 text-green-800" },
  partial: { label: "Partly published", className: "bg-amber-100 text-amber-800" },
  failed: { label: "Failed", className: "bg-brand-soft text-brand-dark" },
  draft: { label: "Draft", className: "bg-neutral-200 text-neutral-700" },
  cancelled: { label: "Cancelled", className: "bg-neutral-200 text-neutral-700" },
};

function kindOf(post: SocialPost) {
  const ig = post.platforms?.find((p) => p.platform === "instagram");
  if (ig?.platformSpecificData?.contentType === "story") return "Story";
  const media = post.mediaItems ?? [];
  if (media.length > 1) return "Carousel";
  if (media[0]?.type === "video") return "Reel";
  return "Post";
}

const WHEN: Intl.DateTimeFormatOptions = {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
};

export function SocialPostsList({ posts }: { posts: SocialPost[] }) {
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const upcoming = posts
    .filter((p) => p.status === "scheduled")
    .sort((a, b) => (a.scheduledFor ?? "").localeCompare(b.scheduledFor ?? ""));
  const recent = posts.filter((p) => p.status !== "scheduled");

  function remove(post: SocialPost) {
    if (!confirm("Cancel this scheduled post?")) return;
    setError("");
    setBusyId(post._id);
    startTransition(async () => {
      const res = await deleteSocialPost(post._id);
      if (res.error) setError(res.error);
      setBusyId(null);
    });
  }

  return (
    <div className="space-y-6">
      {error && <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm font-medium text-brand-dark">{error}</p>}
      <PostGroup title="Scheduled" empty="Nothing scheduled yet." posts={upcoming} onRemove={remove} busyId={pending ? busyId : null} />
      <PostGroup title="Recent" empty="No posts yet." posts={recent} />
    </div>
  );
}

function PostGroup({
  title,
  empty,
  posts,
  onRemove,
  busyId,
}: {
  title: string;
  empty: string;
  posts: SocialPost[];
  onRemove?: (post: SocialPost) => void;
  busyId?: string | null;
}) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
        {title} {posts.length > 0 && <span className="font-normal">({posts.length})</span>}
      </h2>
      {posts.length === 0 ? (
        <p className="card p-4 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {posts.map((post) => {
            const ig = post.platforms?.find((p) => p.platform === "instagram");
            const media = post.mediaItems?.[0];
            const status = STATUS[post.status] ?? { label: post.status, className: "bg-neutral-200 text-neutral-700" };
            const when = post.status === "scheduled" ? post.scheduledFor : ig?.publishedAt ?? post.scheduledFor ?? post.createdAt;
            return (
              <li key={post._id} className="card flex gap-3 p-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-neutral-900">
                  {media &&
                    (media.type === "video" ? (
                      media.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={media.thumbnail} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <video src={`${media.url}#t=0.5`} className="h-full w-full object-cover" muted preload="metadata" />
                      )
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={media.url} alt="" className="h-full w-full object-cover" />
                    ))}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-brand-ink">{kindOf(post)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${status.className}`}>
                      {status.label}
                    </span>
                  </div>
                  <p className="truncate text-sm">{post.content || <span className="text-muted">No caption</span>}</p>
                  <p className="min-h-4 text-xs text-muted">
                    <LocalTime iso={when} options={WHEN} />
                  </p>
                  {ig?.errorMessage && <p className="mt-1 text-xs text-brand">{ig.errorMessage}</p>}
                </div>
                <div className="flex flex-col items-end justify-center gap-1">
                  {ig?.platformPostUrl && (
                    <a href={ig.platformPostUrl} target="_blank" className="text-xs font-semibold text-brand">
                      View
                    </a>
                  )}
                  {onRemove && (
                    <button
                      type="button"
                      className="text-xs text-muted hover:text-brand"
                      onClick={() => onRemove(post)}
                      disabled={busyId === post._id}
                    >
                      {busyId === post._id ? "Cancelling..." : "Cancel"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
