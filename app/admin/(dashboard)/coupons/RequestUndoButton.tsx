"use client";

import { useState, useTransition } from "react";
import { requestCouponUndo } from "../../actions";

export function RequestUndoButton({ couponId, code }: { couponId: number; code: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const close = () => {
    setOpen(false);
    setReason("");
    setError("");
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await requestCouponUndo(couponId, reason);
      if (res.error) setError(res.error);
      else close();
    });
  }

  return (
    <>
      <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setOpen(true)}>
        Undo
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={close}>
          <form
            onSubmit={submit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl"
            role="dialog"
            aria-label="Request undo"
          >
            <h2 className="text-lg font-bold text-brand-ink">Ask the owner to undo?</h2>
            <p className="mt-1 text-sm text-muted">
              Coupon <span className="font-mono font-bold tracking-widest text-brand-ink">{code}</span> stays redeemed
              until the owner approves the request in the Owner section.
            </p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (optional), e.g. scanned by mistake"
              aria-label="Reason"
              className="input mt-4 min-h-20 resize-none"
              maxLength={300}
              autoFocus
            />
            {error && <p className="mt-2 text-sm font-medium text-brand">{error}</p>}
            <div className="mt-4 flex gap-2">
              <button type="button" className="btn-ghost flex-1" onClick={close}>
                Cancel
              </button>
              <button className="btn-primary flex-1" disabled={pending}>
                {pending ? "Sending..." : "Send request"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
