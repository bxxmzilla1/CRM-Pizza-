"use client";

import { useActionState } from "react";
import { unlockOwner } from "../../actions";

export function OwnerUnlockForm() {
  const [state, action, pending] = useActionState(unlockOwner, undefined);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="owner-password" className="label">
          Owner password
        </label>
        <input id="owner-password" name="password" type="password" autoComplete="off" className="input" required autoFocus />
      </div>
      {state?.error && <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm font-medium text-brand-dark">{state.error}</p>}
      <button className="btn-primary w-full py-3" disabled={pending}>
        {pending ? "Checking..." : "Unlock"}
      </button>
    </form>
  );
}
