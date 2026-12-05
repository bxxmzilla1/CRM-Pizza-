"use client";

import { useState, useTransition } from "react";
import { undoCouponRedemption } from "../../actions";

export function UndoRedeemButton({ couponId, code }: { couponId: number; code: string }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const close = () => {
    setOpen(false);
    setPassword("");
    setError("");
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await undoCouponRedemption(couponId, password);
      if (res.error) {
        setError(res.error);
        setPassword("");
      } else {
        close();
      }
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
            className="w-full max-w-xs rounded-3xl bg-white p-5 shadow-2xl"
            role="dialog"
            aria-label="Undo redemption"
          >
            <h2 className="text-lg font-bold text-brand-ink">Undo redemption?</h2>
            <p className="mt-1 text-sm text-muted">
              Coupon <span className="font-mono font-bold tracking-widest text-brand-ink">{code}</span> will become usable
              again. Enter the undo password to continue.
            </p>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Undo password"
              aria-label="Undo password"
              className="input mt-4"
              autoComplete="off"
              autoFocus
            />
            {error && <p className="mt-2 text-sm font-medium text-brand">{error}</p>}
            <div className="mt-4 flex gap-2">
              <button type="button" className="btn-ghost flex-1" onClick={close}>
                Cancel
              </button>
              <button className="btn-primary flex-1" disabled={pending || !password}>
                {pending ? "Checking..." : "Undo"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
