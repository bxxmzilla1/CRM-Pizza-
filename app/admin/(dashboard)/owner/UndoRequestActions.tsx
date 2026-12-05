"use client";

import { useState, useTransition } from "react";
import { decideUndoRequest } from "../../actions";

export function UndoRequestActions({ requestId }: { requestId: number }) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const decide = (approve: boolean) =>
    startTransition(async () => {
      const res = await decideUndoRequest(requestId, approve);
      if (res.error) setError(res.error);
    });

  return (
    <div className="flex flex-col items-stretch gap-1 sm:items-end">
      <div className="flex gap-2">
        <button type="button" className="btn-ghost px-3 py-2" onClick={() => decide(false)} disabled={pending}>
          Decline
        </button>
        <button type="button" className="btn-primary px-4 py-2" onClick={() => decide(true)} disabled={pending}>
          {pending ? "Saving..." : "Approve undo"}
        </button>
      </div>
      {error && <p className="text-xs font-medium text-brand">{error}</p>}
    </div>
  );
}
