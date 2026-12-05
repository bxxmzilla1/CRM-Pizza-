import type { Metadata } from "next";
import QRCode from "qrcode";
import { BrandLogo } from "@/components/BrandLogo";
import { formatDateTime } from "@/lib/admin";
import { normalizeCode } from "@/lib/coupons";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { couponLink } from "@/lib/url";

export const metadata: Metadata = {
  title: "Your coupon",
  robots: { index: false, follow: false },
};

type Coupon = {
  code: string;
  name: string;
  offer: string;
  terms: string;
  expires_at: Date | null;
  redeemed_at: Date | null;
};

export default async function CouponPage({ params }: { params: Promise<{ code: string }> }) {
  const code = normalizeCode((await params).code);
  const sql = await db();
  const [[coupon], settings] = await Promise.all([
    sql<Coupon[]>`select code, name, offer, terms, expires_at, redeemed_at from coupons where code = ${code}`,
    getSettings(),
  ]);

  const expired = Boolean(coupon?.expires_at && coupon.expires_at < new Date());
  const status = !coupon ? "missing" : coupon.redeemed_at ? "redeemed" : expired ? "expired" : "valid";
  const qrSvg =
    coupon && status === "valid"
      ? await QRCode.toString(couponLink(coupon.code), {
          type: "svg",
          margin: 0,
          errorCorrectionLevel: "M",
          color: { dark: "#1a0505", light: "#ffffff" },
        })
      : null;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="relative overflow-hidden rounded-3xl bg-white shadow-xl shadow-brand/10">
          <div className="bg-brand px-6 pb-14 pt-6 text-center text-white">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/80">
              {status === "missing" ? "Coupon" : "Exclusive coupon"}
            </p>
            {coupon && <h1 className="mt-2 text-3xl font-extrabold leading-tight">{coupon.offer}</h1>}
          </div>

          <div className="-mt-10 flex justify-center">
            <div className="rounded-2xl bg-white px-4 py-2 shadow-md">
              <BrandLogo name={settings.businessName} logoUrl={settings.logoUrl} />
            </div>
          </div>

          {coupon ? (
            <div className="px-6 pb-6 pt-5 text-center">
              <p className="text-sm text-muted">Reserved for</p>
              <p className="text-xl font-bold text-brand-ink">{coupon.name}</p>

              <div className="relative mt-5">
                <div className="rounded-2xl border-2 border-dashed border-brand/40 bg-brand-soft/60 px-4 py-4">
                  {qrSvg && (
                    <div className="mb-3 flex flex-col items-center">
                      <div
                        className="h-44 w-44 rounded-xl bg-white p-2 [&>svg]:h-full [&>svg]:w-full"
                        role="img"
                        aria-label={`QR code for coupon ${coupon.code}`}
                        dangerouslySetInnerHTML={{ __html: qrSvg }}
                      />
                      <p className="mt-2 text-[11px] text-muted">Staff: scan to redeem</p>
                    </div>
                  )}
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">Coupon code</p>
                  <p
                    className={`mt-1 font-mono text-4xl font-bold tracking-[0.25em] ${
                      status === "valid" ? "text-brand" : "text-neutral-400 line-through"
                    }`}
                  >
                    {coupon.code}
                  </p>
                </div>
                {status !== "valid" && (
                  <span className="absolute -right-2 -top-3 rotate-6 rounded-lg border-2 border-neutral-700 bg-white px-3 py-1 text-sm font-extrabold uppercase tracking-wider text-neutral-700">
                    {status === "redeemed" ? "Redeemed" : "Expired"}
                  </span>
                )}
              </div>

              <StatusLine status={status} coupon={coupon} />

              {coupon.terms && <p className="mt-4 text-xs leading-relaxed text-muted">{coupon.terms}</p>}
            </div>
          ) : (
            <div className="px-6 pb-8 pt-5 text-center">
              <p className="text-lg font-bold text-brand-ink">Coupon not found</p>
              <p className="mt-1 text-sm text-muted">Please check the link in your text message.</p>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-muted">{settings.businessName}</p>
      </div>
    </main>
  );
}

function StatusLine({ status, coupon }: { status: string; coupon: Coupon }) {
  if (status === "redeemed") {
    return <p className="mt-4 text-sm font-medium text-muted">Used on {formatDateTime(coupon.redeemed_at)}</p>;
  }
  if (status === "expired") {
    return <p className="mt-4 text-sm font-medium text-muted">Expired {formatDateTime(coupon.expires_at)}</p>;
  }
  return (
    <div className="mt-4 space-y-1">
      <p className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-800">
        <span className="h-2 w-2 rounded-full bg-green-600" /> Valid – show this screen to staff
      </p>
      {coupon.expires_at && <p className="text-xs text-muted">Expires {formatDateTime(coupon.expires_at)}</p>}
    </div>
  );
}
