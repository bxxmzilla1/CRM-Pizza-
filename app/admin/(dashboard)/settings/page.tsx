import { headers } from "next/headers";
import { requireAdmin } from "@/lib/admin";
import { getSettings } from "@/lib/settings";
import { statusCallbackUrl, twilioConfigured, twilioSender } from "@/lib/twilio";
import { couponLink } from "@/lib/url";
import { getSavedConnectLink, getZernioKey, listInstagramAccounts, maskKey, ZernioError } from "@/lib/zernio";
import { InstagramSettings } from "./InstagramSettings";
import { SettingsForm, TestSmsForm } from "./SettingsForm";

export const metadata = { title: "Settings" };

async function loadInstagram() {
  const apiKey = await getZernioKey();
  if (!apiKey) return { maskedKey: null, accounts: [], accountsError: null, savedLink: null };
  const savedLink = await getSavedConnectLink();
  try {
    return { maskedKey: maskKey(apiKey), accounts: await listInstagramAccounts(), accountsError: null, savedLink };
  } catch (err) {
    const accountsError = err instanceof ZernioError ? err.message : "Couldn't reach Zernio.";
    return { maskedKey: maskKey(apiKey), accounts: [], accountsError, savedLink };
  }
}

export default async function SettingsPage() {
  await requireAdmin();
  const [settings, instagram] = await Promise.all([getSettings(), loadInstagram()]);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const landingUrl = `${h.get("x-forwarded-proto") ?? "https"}://${host}/`;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-brand-ink">Settings</h1>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <SettingsForm settings={settings} couponPreview={couponLink("K7M2QX")} />

        <aside className="space-y-4">
          <InstagramSettings {...instagram} />

          <section className="card p-5">
            <h2 className="font-semibold text-brand-ink">Your landing page</h2>
            <p className="mt-1 text-sm text-muted">Share this link or put it in a QR code on receipts and pizza boxes.</p>
            <a href={landingUrl} target="_blank" className="mt-3 block break-all rounded-lg bg-surface px-3 py-2 text-sm font-medium text-brand">
              {landingUrl}
            </a>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold text-brand-ink">Twilio</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Status</dt>
                <dd className={twilioConfigured() ? "font-semibold text-green-700" : "font-semibold text-brand"}>
                  {twilioConfigured() ? "Connected" : "Not configured"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Sender</dt>
                <dd className="truncate">{twilioSender() ?? "None"}</dd>
              </div>
              <div>
                <dt className="text-muted">Delivery updates</dt>
                <dd className="break-all text-xs">{statusCallbackUrl() ?? "Off (set PUBLIC_APP_URL)"}</dd>
              </div>
            </dl>
            <div className="mt-4 border-t border-line pt-4">
              <h3 className="mb-2 text-sm font-semibold">Send a test of the auto SMS</h3>
              <TestSmsForm disabled={!twilioConfigured()} />
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
