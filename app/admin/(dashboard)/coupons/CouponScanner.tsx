"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { lookupCoupon, redeemCouponByCode, type ScannedCoupon } from "../../actions";

const SCAN_EVERY_MS = 150;
const SCAN_WIDTH = 640;

/** Accepts a scanned coupon link (…/c/CODE) or a bare code. */
function codeFromScan(text: string) {
  const fromLink = text.match(/\/c\/([A-Za-z0-9]{4,12})(?:[/?#]|$)/);
  if (fromLink) return fromLink[1];
  const bare = text.trim();
  return /^[A-Za-z0-9-]{4,14}$/.test(bare) ? bare : null;
}

type View =
  | { kind: "scanning" }
  | { kind: "result"; coupon: ScannedCoupon; redeemedNow?: string; error?: string }
  | { kind: "error"; message: string };

export function CouponScanner() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn-primary gap-2" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
          <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10" />
        </svg>
        Scan QR code
      </button>
      {open && <ScannerModal onClose={() => setOpen(false)} />}
    </>
  );
}

function ScannerModal({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [view, setView] = useState<View>({ kind: "scanning" });
  const [cameraError, setCameraError] = useState("");
  const [manual, setManual] = useState("");
  const [pending, startTransition] = useTransition();

  const stopCamera = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  const lookUp = useCallback(
    (code: string) => {
      stopCamera();
      startTransition(async () => {
        const res = await lookupCoupon(code);
        if (res.coupon) setView({ kind: "result", coupon: res.coupon });
        else setView({ kind: "error", message: res.error ?? "Couldn't find that coupon." });
      });
    },
    [stopCamera],
  );

  useEffect(() => {
    if (view.kind !== "scanning") return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    (async () => {
      setCameraError("");
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("This browser can't use the camera. Type the code below instead.");
        return;
      }
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) return media.getTracks().forEach((t) => t.stop());
        stream.current = media;
        const el = video.current!;
        el.srcObject = media;
        await el.play();
      } catch {
        setCameraError("Camera access was blocked. Allow it in your browser settings, or type the code below.");
        return;
      }

      const { default: jsQR } = await import("jsqr");
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

      const tick = () => {
        if (cancelled) return;
        const el = video.current;
        if (el && el.readyState >= el.HAVE_ENOUGH_DATA && el.videoWidth) {
          const scale = Math.min(1, SCAN_WIDTH / el.videoWidth);
          canvas.width = Math.round(el.videoWidth * scale);
          canvas.height = Math.round(el.videoHeight * scale);
          ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
          const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const found = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" });
          const code = found && codeFromScan(found.data);
          if (code) {
            navigator.vibrate?.(60);
            lookUp(code);
            return;
          }
        }
        timer = setTimeout(tick, SCAN_EVERY_MS);
      };
      tick();
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopCamera();
    };
  }, [view.kind, lookUp, stopCamera]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function redeem(coupon: ScannedCoupon) {
    startTransition(async () => {
      const res = await redeemCouponByCode(coupon.code);
      if (res.redeemedAt) {
        navigator.vibrate?.([60, 40, 60]);
        setView({ kind: "result", coupon: { ...coupon, status: "redeemed", redeemedAt: res.redeemedAt }, redeemedNow: res.redeemedAt });
      } else {
        const fresh = await lookupCoupon(coupon.code);
        setView({ kind: "result", coupon: fresh.coupon ?? coupon, error: res.error });
      }
    });
  }

  const scanAgain = () => {
    setManual("");
    setView({ kind: "scanning" });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="w-full max-w-md overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Scan coupon"
      >
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-lg font-bold text-brand-ink">Redeem a coupon</h2>
          <button type="button" onClick={onClose} className="text-2xl leading-none text-muted" aria-label="Close">
            ×
          </button>
        </div>

        {view.kind === "scanning" && (
          <div className="px-5 pb-5">
            <div className="relative aspect-square overflow-hidden rounded-2xl bg-neutral-900">
              <video ref={video} className="h-full w-full object-cover" muted playsInline />
              {cameraError ? (
                <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white">
                  {cameraError}
                </p>
              ) : (
                <>
                  <div className="pointer-events-none absolute inset-[18%] rounded-2xl border-4 border-white/90 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
                  <p className="absolute inset-x-0 bottom-3 text-center text-sm font-medium text-white drop-shadow">
                    {pending ? "Looking up..." : "Point at the QR code on the customer's phone"}
                  </p>
                </>
              )}
            </div>
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (manual.trim()) lookUp(manual);
              }}
            >
              <input
                value={manual}
                onChange={(e) => setManual(e.target.value)}
                placeholder="Or type the code"
                aria-label="Coupon code"
                className="input py-2 font-mono uppercase tracking-widest placeholder:font-sans placeholder:normal-case placeholder:tracking-normal"
                autoCapitalize="characters"
                autoComplete="off"
              />
              <button className="btn-outline shrink-0" disabled={pending || !manual.trim()}>
                Look up
              </button>
            </form>
          </div>
        )}

        {view.kind === "error" && (
          <div className="px-5 pb-5 text-center">
            <p className="rounded-2xl bg-brand-soft px-4 py-6 font-semibold text-brand-dark">{view.message}</p>
            <button type="button" className="btn-primary mt-4 w-full" onClick={scanAgain}>
              Scan again
            </button>
          </div>
        )}

        {view.kind === "result" && (
          <ResultCard
            view={view}
            pending={pending}
            onRedeem={() => redeem(view.coupon)}
            onScanAgain={scanAgain}
            onClose={onClose}
          />
        )}
      </div>
    </div>
  );
}

function ResultCard({
  view,
  pending,
  onRedeem,
  onScanAgain,
  onClose,
}: {
  view: Extract<View, { kind: "result" }>;
  pending: boolean;
  onRedeem: () => void;
  onScanAgain: () => void;
  onClose: () => void;
}) {
  const { coupon, redeemedNow, error } = view;
  const banner = redeemedNow
    ? { className: "bg-green-600 text-white", title: "Redeemed!", detail: `Give the customer: ${coupon.offer}` }
    : coupon.status === "redeemed"
      ? { className: "bg-brand text-white", title: "Already used", detail: `Redeemed ${coupon.redeemedAt}` }
      : coupon.status === "expired"
        ? { className: "bg-amber-500 text-white", title: "Expired", detail: `Expired ${coupon.expiresAt}` }
        : { className: "bg-green-50 text-green-800", title: "Valid coupon", detail: coupon.expiresAt ? `Expires ${coupon.expiresAt}` : "No expiry" };

  return (
    <div className="px-5 pb-5">
      <div className={`rounded-2xl px-4 py-4 text-center ${banner.className}`}>
        <p className="text-2xl font-extrabold">{banner.title}</p>
        <p className="mt-0.5 text-sm opacity-90">{banner.detail}</p>
      </div>

      <dl className="mt-4 space-y-2 text-sm">
        <Row label="Customer" value={coupon.name} />
        {coupon.phone && <Row label="Phone" value={coupon.phone} />}
        <Row label="Offer" value={coupon.offer} />
        <Row label="Code" value={<span className="font-mono font-bold tracking-widest">{coupon.code}</span>} />
      </dl>

      {error && <p className="mt-3 text-sm font-medium text-brand">{error}</p>}

      <div className="mt-5 space-y-2">
        {!redeemedNow && coupon.status !== "redeemed" && (
          <button type="button" className="btn-primary w-full py-3 text-base" onClick={onRedeem} disabled={pending}>
            {pending ? "Redeeming..." : coupon.status === "expired" ? "Redeem anyway" : "Mark as redeemed"}
          </button>
        )}
        <div className="flex gap-2">
          <button type="button" className="btn-outline flex-1" onClick={onScanAgain} disabled={pending}>
            Scan another
          </button>
          <button type="button" className="btn-ghost flex-1" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-line pb-2 last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
