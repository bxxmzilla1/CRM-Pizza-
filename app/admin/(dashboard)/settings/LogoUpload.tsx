"use client";

import { useRef, useState, useTransition } from "react";
import { removeLogo, uploadLogo } from "../../actions";

const MAX_SIDE = 800;

async function shrinkImage(file: File): Promise<Blob> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.92));
    if (!blob) throw new Error("Could not read that image.");
    const keepOriginal = file.type !== "image/svg+xml" && scale === 1 && file.size <= blob.size;
    return keepOriginal ? file : blob;
  } finally {
    URL.revokeObjectURL(src);
  }
}

export function LogoUpload({ name, initialUrl }: { name: string; initialUrl: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function onFile(file: File | undefined) {
    if (!file) return;
    setError("");
    startTransition(async () => {
      try {
        const image = await shrinkImage(file);
        const fd = new FormData();
        fd.set("logo", image, file.name);
        const res = await uploadLogo(fd);
        if (res.error) setError(res.error);
        else if (res.url) setUrl(res.url);
      } catch {
        setError("Couldn't upload that image. Try a PNG or JPG.");
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  }

  function onRemove() {
    setError("");
    startTransition(async () => {
      await removeLogo();
      setUrl("");
    });
  }

  return (
    <div>
      <span className="label">
        Logo <span className="font-normal text-muted">(optional)</span>
      </span>
      <input type="hidden" name={name} value={url} />
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      <div
        className="flex items-center gap-3 rounded-xl border border-line bg-white p-2"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          onFile(e.dataTransfer.files[0]);
        }}
      >
        <div className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url || "/logo.png"} alt="Current logo" className="max-h-12 max-w-20 object-contain" />
        </div>
        {!url && <span className="text-xs text-muted">Using the built-in logo</span>}
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          {url && (
            <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={onRemove} disabled={pending}>
              Remove
            </button>
          )}
          <button
            type="button"
            className="btn-outline px-4 py-1.5 text-sm"
            onClick={() => input.current?.click()}
            disabled={pending}
          >
            {pending ? "Saving..." : url ? "Replace" : "Upload image"}
          </button>
        </div>
      </div>
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-brand-dark">{error}</p>
      ) : (
        <p className="mt-1.5 text-xs text-muted">PNG with a transparent background looks best. Saved instantly.</p>
      )}
    </div>
  );
}
