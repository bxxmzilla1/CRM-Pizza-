"use client";

import { useActionState, useState } from "react";
import type { Settings } from "@/lib/settings";
import { renderTemplate, smsSegments, TEMPLATE_VARIABLES, templateVars } from "@/lib/template";
import { sendTestSms, updateSettings, type FormState } from "../../actions";

export function SettingsForm({ settings, couponPreview }: { settings: Settings; couponPreview: string }) {
  const [state, action, pending] = useActionState(updateSettings, undefined);
  const [template, setTemplate] = useState(settings.autoSmsTemplate);
  const [reviewUrl, setReviewUrl] = useState(settings.reviewUrl);
  const [businessName, setBusinessName] = useState(settings.businessName);

  const preview = renderTemplate(
    template,
    templateVars({ name: "Jamie Smith" }, { businessName, reviewUrl }, couponPreview),
  );
  const { segments } = smsSegments(preview);

  return (
    <form action={action} className="space-y-6">
      <section className="card space-y-4 p-5">
        <h2 className="font-semibold text-brand-ink">Google review link</h2>
        <div>
          <label htmlFor="reviewUrl" className="label">
            Where customers go after submitting
          </label>
          <input
            id="reviewUrl"
            name="reviewUrl"
            type="url"
            className="input"
            placeholder="https://g.page/r/XXXXXXXX/review"
            value={reviewUrl}
            onChange={(e) => setReviewUrl(e.target.value)}
          />
          <p className="mt-1.5 text-xs text-muted">
            In Google Business Profile, click <b>Ask for reviews</b> (or &quot;Get more reviews&quot;) and copy the link.
          </p>
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-semibold text-brand-ink">Landing page</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="businessName" className="label">
              Business name
            </label>
            <input
              id="businessName"
              name="businessName"
              className="input"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="logoUrl" className="label">
              Logo image URL <span className="font-normal text-muted">(optional)</span>
            </label>
            <input id="logoUrl" name="logoUrl" className="input" placeholder="https://..." defaultValue={settings.logoUrl} />
          </div>
        </div>
        <div>
          <label htmlFor="headline" className="label">
            Headline
          </label>
          <input id="headline" name="headline" className="input" defaultValue={settings.headline} required />
        </div>
        <div>
          <label htmlFor="subheadline" className="label">
            Description
          </label>
          <textarea id="subheadline" name="subheadline" rows={3} className="input" defaultValue={settings.subheadline} />
        </div>
        <div>
          <label htmlFor="buttonText" className="label">
            Button text
          </label>
          <input id="buttonText" name="buttonText" className="input" defaultValue={settings.buttonText} required />
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-semibold text-brand-ink">Automatic SMS</h2>
            <p className="text-sm text-muted">Text each person right after they fill out the form (max once per 24h).</p>
          </div>
          <label className="relative inline-flex cursor-pointer items-center">
            <input type="checkbox" name="autoSmsEnabled" defaultChecked={settings.autoSmsEnabled} className="peer sr-only" />
            <span className="h-7 w-12 rounded-full bg-neutral-300 transition peer-checked:bg-brand after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
            <span className="sr-only">Enable automatic SMS</span>
          </label>
        </div>
        <div>
          <label htmlFor="autoSmsTemplate" className="label">
            Message
          </label>
          <textarea
            id="autoSmsTemplate"
            name="autoSmsTemplate"
            rows={4}
            maxLength={1600}
            className="input"
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
          />
          <p className="mt-1.5 text-xs text-muted">
            Variables: {TEMPLATE_VARIABLES.map((v) => `{${v}}`).join(", ")}
          </p>
        </div>
        <div className="rounded-xl bg-surface p-3">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Preview</p>
          <p className="whitespace-pre-wrap break-words text-sm">{preview}</p>
          <p className="mt-2 text-xs text-muted">
            {preview.length} characters · {segments} segment{segments === 1 ? "" : "s"}
          </p>
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <div>
          <h2 className="font-semibold text-brand-ink">Coupons</h2>
          <p className="text-sm text-muted">
            Put <code className="rounded bg-brand-soft px-1.5 py-0.5 text-brand">{"{coupon}"}</code> in any text to
            send a one-time coupon link. Changes apply to newly issued coupons.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
          <div>
            <label htmlFor="couponOffer" className="label">
              Offer
            </label>
            <input
              id="couponOffer"
              name="couponOffer"
              className="input"
              maxLength={80}
              placeholder="10% OFF your next order"
              defaultValue={settings.couponOffer}
              required
            />
          </div>
          <div>
            <label htmlFor="couponValidDays" className="label">
              Valid for (days)
            </label>
            <input
              id="couponValidDays"
              name="couponValidDays"
              type="number"
              min={0}
              max={365}
              className="input"
              defaultValue={settings.couponValidDays}
            />
            <p className="mt-1 text-xs text-muted">0 = never expires</p>
          </div>
        </div>
        <div>
          <label htmlFor="couponTerms" className="label">
            Fine print
          </label>
          <textarea
            id="couponTerms"
            name="couponTerms"
            rows={2}
            maxLength={300}
            className="input"
            defaultValue={settings.couponTerms}
          />
        </div>
      </section>

      <div className="sticky bottom-0 -mx-4 flex items-center justify-end gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <FormMessage state={state} />
        <button className="btn-primary px-8" disabled={pending}>
          {pending ? "Saving..." : "Save settings"}
        </button>
      </div>
    </form>
  );
}

export function TestSmsForm({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState(sendTestSms, undefined);
  return (
    <form action={action} className="space-y-2">
      <input name="phone" type="tel" inputMode="tel" placeholder="Your mobile number" className="input py-2" disabled={disabled} required />
      <button className="btn-outline w-full" disabled={disabled || pending}>
        {pending ? "Sending..." : "Send test"}
      </button>
      <FormMessage state={state} />
      <p className="text-xs text-muted">Uses the saved message. Save changes first.</p>
    </form>
  );
}

function FormMessage({ state }: { state: FormState }) {
  if (state?.error) return <p className="text-sm font-medium text-brand">{state.error}</p>;
  if (state?.message) return <p className="text-sm font-medium text-green-700">{state.message}</p>;
  return null;
}
