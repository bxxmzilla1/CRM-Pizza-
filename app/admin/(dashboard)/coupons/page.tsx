import Link from "next/link";
import { formatDateTime, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { formatPhone } from "@/lib/phone";
import { couponLink } from "@/lib/url";
import { deleteCoupon, markCouponRedeemed } from "../../actions";
import { CouponScanner } from "./CouponScanner";
import { RequestUndoButton } from "./RequestUndoButton";

export const metadata = { title: "Coupons" };

type Row = {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  offer: string;
  created_at: Date;
  expires_at: Date | null;
  redeemed_at: Date | null;
  undo_pending: boolean;
};

const FILTERS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "redeemed", label: "Redeemed" },
  { id: "expired", label: "Expired" },
] as const;

export default async function CouponsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 80);
  const status = FILTERS.some((f) => f.id === params.status) ? params.status! : "all";
  const sql = await db();

  const code = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const digits = q.replace(/\D/g, "");
  const search = q
    ? sql`and (c.code = ${code} or c.name ilike ${like} ${digits.length >= 3 ? sql`or l.phone like ${`%${digits}%`}` : sql``})`
    : sql``;
  const statusFilter =
    status === "active"
      ? sql`and c.redeemed_at is null and (c.expires_at is null or c.expires_at > now())`
      : status === "redeemed"
        ? sql`and c.redeemed_at is not null`
        : status === "expired"
          ? sql`and c.redeemed_at is null and c.expires_at <= now()`
          : sql``;

  const [rows, [stats]] = await Promise.all([
    sql<Row[]>`
      select c.id, c.code, c.name, l.phone, c.offer, c.created_at, c.expires_at, c.redeemed_at,
             exists (select 1 from undo_requests u where u.coupon_id = c.id and u.status = 'pending') as undo_pending
      from coupons c left join leads l on l.id = c.lead_id
      where true ${search} ${statusFilter}
      order by c.created_at desc
      limit 500
    `,
    sql<{ issued: number; redeemed: number; active: number }[]>`
      select count(*)::int as issued,
             count(redeemed_at)::int as redeemed,
             count(*) filter (where redeemed_at is null and (expires_at is null or expires_at > now()))::int as active
      from coupons
    `,
  ]);

  const now = new Date();
  const hrefFor = (next: { q?: string; status?: string }) => {
    const sp = new URLSearchParams();
    const nq = next.q ?? q;
    const ns = next.status ?? status;
    if (nq) sp.set("q", nq);
    if (ns !== "all") sp.set("status", ns);
    const s = sp.toString();
    return `/admin/coupons${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-brand-ink">Coupons</h1>
          <p className="text-sm text-muted">
            Add <code className="rounded bg-brand-soft px-1.5 py-0.5 text-brand">{"{coupon}"}</code> to any text
            message to send each customer their own one-time coupon link.
          </p>
        </div>
        <CouponScanner />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Issued" value={stats.issued} />
        <Stat label="Active" value={stats.active} />
        <Stat label="Redeemed" value={stats.redeemed} />
      </div>

      <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <form className="flex flex-1 gap-2" action="/admin/coupons">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="Enter coupon code, name or phone"
            className="input py-2 uppercase placeholder:normal-case"
            autoComplete="off"
          />
          <button className="btn-primary shrink-0">Find</button>
          {q && (
            <Link href={hrefFor({ q: "" })} className="btn-ghost shrink-0">
              Clear
            </Link>
          )}
        </form>
        <div className="flex gap-1 overflow-x-auto">
          {FILTERS.map((f) => (
            <Link
              key={f.id}
              href={hrefFor({ status: f.id })}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                status === f.id ? "bg-brand text-white" : "text-muted hover:bg-neutral-100"
              }`}
            >
              {f.label}
            </Link>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="card p-10 text-center text-muted">
          {q || status !== "all" ? "No coupons match." : "No coupons yet. Send a text containing {coupon} to issue some."}
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((c) => {
            const expired = !c.redeemed_at && c.expires_at !== null && c.expires_at <= now;
            return (
              <li key={c.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-4 sm:w-48">
                  <a
                    href={couponLink(c.code)}
                    target="_blank"
                    className={`font-mono text-xl font-bold tracking-widest ${
                      c.redeemed_at || expired ? "text-neutral-400 line-through" : "text-brand"
                    }`}
                  >
                    {c.code}
                  </a>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {c.name}
                    {c.phone && <span className="ml-2 text-sm font-normal text-muted">{formatPhone(c.phone)}</span>}
                  </p>
                  <p className="truncate text-sm text-muted">{c.offer}</p>
                  <p className="text-xs text-muted">
                    Issued {formatDateTime(c.created_at)}
                    {c.expires_at && ` · ${expired ? "Expired" : "Expires"} ${formatDateTime(c.expires_at)}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {c.redeemed_at ? (
                    <>
                      <span className="rounded-full bg-neutral-200 px-3 py-1 text-xs font-semibold text-neutral-700">
                        Redeemed {formatDateTime(c.redeemed_at)}
                      </span>
                      {c.undo_pending ? (
                        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                          Undo requested
                        </span>
                      ) : (
                        <RequestUndoButton couponId={c.id} code={c.code} />
                      )}
                    </>
                  ) : (
                    <>
                      {expired && (
                        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                          Expired
                        </span>
                      )}
                      <form action={markCouponRedeemed.bind(null, c.id)}>
                        <button className="btn-primary px-4 py-2">Mark redeemed</button>
                      </form>
                    </>
                  )}
                  <form action={deleteCoupon.bind(null, c.id)}>
                    <button className="btn-ghost px-2 py-1.5 text-xs" title="Delete coupon">
                      Delete
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-brand-ink">{value.toLocaleString()}</p>
    </div>
  );
}
