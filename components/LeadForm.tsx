"use client";

import { useState, type FormEvent } from "react";
import { formatPhoneInput, normalizePhone } from "@/lib/phone";

export function LeadForm({ businessName, buttonText }: { businessName: string; buttonText: string }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "redirecting">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (name.trim().length < 2) return setError("Please enter your name.");
    if (!normalizePhone(phone)) return setError("Please enter a valid mobile number.");

    setStatus("submitting");
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Submitting the form is the SMS agreement; the disclosure is shown under the button.
        body: JSON.stringify({ name, phone, consent: true, company }),
      });
      const data = (await res.json().catch(() => ({}))) as { redirectUrl?: string; error?: string };
      if (!res.ok || !data.redirectUrl) throw new Error(data.error || "Something went wrong. Please try again.");
      setStatus("redirecting");
      window.location.assign(data.redirectUrl);
    } catch (err) {
      setStatus("idle");
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  const busy = status !== "idle";

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="name" className="label">
          Your name
        </label>
        <input
          id="name"
          className="input"
          autoComplete="name"
          placeholder="First and last name"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          required
        />
      </div>

      <div>
        <label htmlFor="phone" className="label">
          Mobile number
        </label>
        <input
          id="phone"
          className="input"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="(780) 555-1234"
          value={phone}
          onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
          disabled={busy}
          required
        />
      </div>

      {/* Honeypot: hidden from people, filled in by bots */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Company
          <input tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} />
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-brand-soft px-3 py-2 text-sm font-medium text-brand-dark">
          {error}
        </p>
      )}

      <button type="submit" className="btn-primary w-full py-3.5 text-base shadow-lg shadow-brand/20" disabled={busy}>
        {status === "idle" && (
          <>
            <GoogleIcon />
            {buttonText}
          </>
        )}
        {status === "submitting" && "Saving..."}
        {status === "redirecting" && "Taking you to Google..."}
      </button>

      <p className="text-center text-[11px] leading-relaxed text-muted">
        By tapping &ldquo;{buttonText}&rdquo;, you agree to receive text messages from {businessName}. Msg &amp; data
        rates may apply. Reply STOP to opt out at any time.
      </p>
    </form>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 rounded-full bg-white p-0.5" aria-hidden="true">
      <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z" />
      <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8l3.7-2.8z" />
      <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z" />
    </svg>
  );
}
