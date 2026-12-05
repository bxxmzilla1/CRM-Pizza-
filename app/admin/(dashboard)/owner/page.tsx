import { formatDateTime, ownerUnlocked, requireAdmin } from "@/lib/admin";
import { ownerConfigured } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatPhone } from "@/lib/phone";
import { lockOwner } from "../../actions";
import { OwnerUnlockForm } from "./OwnerUnlockForm";
import { UndoRequestActions } from "./UndoRequestActions";

export const metadata = { title: "Owner" };

type Request = {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  offer: string;
  redeemed_at: Date | null;
  reason: string;
  status: "pending" | "approved" | "declined";
  requested_at: Date;
  decided_at: Date | null;
};

export default async function OwnerPage() {
  await requireAdmin();

  if (!(await ownerUnlocked())) {
    return (
      <div className="mx-auto max-w-sm pt-6">
        <div className="card p-6">
          <h1 className="text-2xl font-bold text-brand-ink">Owner</h1>
          <p className="mb-5 mt-1 text-sm text-muted">
            Approve or decline staff requests to undo redeemed coupons.
          </p>
          {ownerConfigured() ? (
            <OwnerUnlockForm />
          ) : (
            <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm font-medium text-brand-dark">
              Add <code>OWNER_PASSWORD</code> in Vercel (Settings → Environment Variables) and redeploy to use this
              section.
            </p>
          )}
        </div>
      </div>
    );
  }

  const sql = await db();
  const rows = await sql<Request[]>`
    select r.id, c.code, c.name, l.phone, c.offer, c.redeemed_at, r.reason, r.status, r.requested_at, r.decided_at
    from undo_requests r
    join coupons c on c.id = r.coupon_id
    left join leads l on l.id = c.lead_id
    where r.status = 'pending' or r.decided_at > now() - interval '30 days'
    order by r.status = 'pending' desc, coalesce(r.decided_at, r.requested_at) desc
    limit 200
  `;
  const pending = rows.filter((r) => r.status === "pending");
  const decided = rows.filter((r) => r.status !== "pending");

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-ink">Owner</h1>
          <p className="text-sm text-muted">
            Approving an undo makes the coupon usable again for the customer.
          </p>
        </div>
        <form action={lockOwner}>
          <button className="btn-outline shrink-0">Lock</button>
        </form>
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
          Undo requests {pending.length > 0 && `(${pending.length})`}
        </h2>
        {pending.length === 0 ? (
          <div className="card p-8 text-center text-muted">No requests waiting.</div>
        ) : (
          <ul className="space-y-2">
            {pending.map((r) => (
              <li key={r.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <CouponSummary r={r} />
                <UndoRequestActions requestId={r.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {decided.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Last 30 days</h2>
          <ul className="space-y-2">
            {decided.map((r) => (
              <li key={r.id} className="card flex flex-col gap-3 p-4 opacity-80 sm:flex-row sm:items-center">
                <CouponSummary r={r} />
                <span
                  className={`self-start rounded-full px-3 py-1 text-xs font-semibold sm:self-center ${
                    r.status === "approved" ? "bg-green-100 text-green-800" : "bg-neutral-200 text-neutral-700"
                  }`}
                >
                  {r.status === "approved" ? "Approved" : "Declined"} {formatDateTime(r.decided_at)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function CouponSummary({ r }: { r: Request }) {
  return (
    <div className="flex min-w-0 flex-1 gap-4">
      <span className="w-28 shrink-0 font-mono text-lg font-bold tracking-widest text-brand">{r.code}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">
          {r.name}
          {r.phone && <span className="ml-2 text-sm font-normal text-muted">{formatPhone(r.phone)}</span>}
        </p>
        <p className="truncate text-sm text-muted">{r.offer}</p>
        <p className="text-xs text-muted">
          Requested {formatDateTime(r.requested_at)}
          {r.status === "pending" && r.redeemed_at && ` · Redeemed ${formatDateTime(r.redeemed_at)}`}
        </p>
        {r.reason && <p className="mt-1 text-sm italic text-brand-ink">&ldquo;{r.reason}&rdquo;</p>}
      </div>
    </div>
  );
}
