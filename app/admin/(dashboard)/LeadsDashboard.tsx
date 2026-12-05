"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { renderTemplate, smsSegments, TEMPLATE_VARIABLES, templateUsesCoupon, templateVars } from "@/lib/template";
import { deleteLeads, getLeadHistory, sendSmsToLeads, setLeadOptOut, type HistoryItem } from "../actions";

export type LeadRow = {
  id: number;
  name: string;
  phone: string;
  phoneDisplay: string;
  submissions: number;
  optedOut: boolean;
  created: string;
  updated: string;
  smsCount: number;
  lastSms: { status: string; kind: string; error: string | null; at: string } | null;
};

type TemplateContext = { businessName: string; reviewUrl: string; couponPreview: string };

type Props = {
  leads: LeadRow[];
  query: string;
  stats: { total: number; today: number; week: number; sms_sent: number; sms_failed: number };
  twilioReady: boolean;
  autoSmsEnabled: boolean;
  reviewConfigured: boolean;
  templateContext: TemplateContext;
  defaultMessage: string;
};

export function LeadsDashboard(props: Props) {
  const { leads, stats } = props;
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [composeFor, setComposeFor] = useState<LeadRow[] | null>(null);
  const [historyFor, setHistoryFor] = useState<LeadRow | null>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const [deleting, startDelete] = useTransition();

  useEffect(() => {
    setSelected((prev) => new Set([...prev].filter((id) => leads.some((l) => l.id === id))));
  }, [leads]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const allSelected = leads.length > 0 && selected.size === leads.length;
  const selectedLeads = leads.filter((l) => selected.has(l.id));

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function onDelete() {
    if (!confirm(`Delete ${selected.size} lead(s) and their message history? This can't be undone.`)) return;
    startDelete(async () => {
      await deleteLeads([...selected]);
      setSelected(new Set());
      setToast({ text: "Leads deleted." });
    });
  }

  return (
    <div className="space-y-5">
      {!props.twilioReady && (
        <Banner>
          Twilio isn&apos;t configured yet, so SMS sending is disabled. Add the <code>TWILIO_*</code> environment
          variables in Vercel and redeploy.
        </Banner>
      )}
      {!props.reviewConfigured && (
        <Banner>
          No Google review link is set. Customers will see a thank-you page instead.{" "}
          <Link href="/admin/settings" className="font-semibold underline">
            Add it in Settings
          </Link>
          .
        </Banner>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-brand-ink">Leads</h1>
          <p className="text-sm text-muted">
            Auto SMS is{" "}
            <Link href="/admin/settings" className={`font-semibold ${props.autoSmsEnabled ? "text-green-700" : "text-brand"}`}>
              {props.autoSmsEnabled ? "ON" : "OFF"}
            </Link>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total leads" value={stats.total} />
        <Stat label="New today" value={stats.today} />
        <Stat label="Last 7 days" value={stats.week} />
        <Stat label="SMS sent" value={stats.sms_sent} hint={stats.sms_failed ? `${stats.sms_failed} failed` : undefined} />
      </div>

      <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <form className="flex flex-1 gap-2" action="/admin">
          <input name="q" defaultValue={props.query} placeholder="Search name or phone" className="input py-2" />
          <button className="btn-outline shrink-0">Search</button>
          {props.query && (
            <Link href="/admin" className="btn-ghost shrink-0">
              Clear
            </Link>
          )}
        </form>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-primary"
            disabled={!selected.size || !props.twilioReady}
            onClick={() => setComposeFor(selectedLeads)}
          >
            Text selected ({selected.size})
          </button>
          {selected.size > 0 && (
            <button className="btn-ghost text-brand" onClick={onDelete} disabled={deleting}>
              {deleting ? "Deleting..." : "Delete"}
            </button>
          )}
          <a href="/api/admin/leads/export" className="btn-outline">
            Export CSV
          </a>
        </div>
      </div>

      {leads.length === 0 ? (
        <div className="card p-10 text-center text-muted">
          {props.query ? "No leads match your search." : "No leads yet. Share your landing page to start collecting them!"}
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="card hidden overflow-hidden md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-surface text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand"
                      checked={allSelected}
                      onChange={() => setSelected(allSelected ? new Set() : new Set(leads.map((l) => l.id)))}
                      aria-label="Select all"
                    />
                  </th>
                  <th className="px-3 py-3">Name</th>
                  <th className="px-3 py-3">Phone</th>
                  <th className="px-3 py-3">Submitted</th>
                  <th className="px-3 py-3">Last SMS</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {leads.map((lead) => (
                  <tr key={lead.id} className={selected.has(lead.id) ? "bg-brand-soft/50" : "hover:bg-surface/60"}>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-brand"
                        checked={selected.has(lead.id)}
                        onChange={() => toggle(lead.id)}
                        aria-label={`Select ${lead.name}`}
                      />
                    </td>
                    <td className="px-3 py-3 font-medium">
                      {lead.name}
                      {lead.submissions > 1 && (
                        <span className="ml-2 rounded-full bg-surface px-2 py-0.5 text-xs text-muted">
                          {lead.submissions}x
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <a href={`tel:${lead.phone}`} className="hover:text-brand">
                        {lead.phoneDisplay}
                      </a>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">{lead.updated}</td>
                    <td className="px-3 py-3">
                      <SmsStatus lead={lead} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <button className="btn-ghost px-3 py-1.5" onClick={() => setHistoryFor(lead)}>
                          History
                        </button>
                        <button
                          className="btn-outline px-3 py-1.5"
                          disabled={!props.twilioReady || lead.optedOut}
                          onClick={() => setComposeFor([lead])}
                        >
                          Text
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="space-y-2 md:hidden">
            <label className="flex items-center gap-2 px-1 text-sm text-muted">
              <input
                type="checkbox"
                className="h-4 w-4 accent-brand"
                checked={allSelected}
                onChange={() => setSelected(allSelected ? new Set() : new Set(leads.map((l) => l.id)))}
              />
              Select all ({leads.length})
            </label>
            {leads.map((lead) => (
              <div key={lead.id} className={`card p-4 ${selected.has(lead.id) ? "border-brand" : ""}`}>
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-brand"
                    checked={selected.has(lead.id)}
                    onChange={() => toggle(lead.id)}
                    aria-label={`Select ${lead.name}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-semibold">{lead.name}</p>
                      <span className="shrink-0 text-xs text-muted">{lead.updated}</span>
                    </div>
                    <a href={`tel:${lead.phone}`} className="text-sm text-muted">
                      {lead.phoneDisplay}
                    </a>
                    <div className="mt-2">
                      <SmsStatus lead={lead} />
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button className="btn-ghost flex-1 border border-line" onClick={() => setHistoryFor(lead)}>
                    History
                  </button>
                  <button
                    className="btn-primary flex-1"
                    disabled={!props.twilioReady || lead.optedOut}
                    onClick={() => setComposeFor([lead])}
                  >
                    Text
                  </button>
                </div>
              </div>
            ))}
          </div>
          {leads.length >= 500 && <p className="text-center text-xs text-muted">Showing the 500 most recent leads. Use search or export CSV for more.</p>}
        </>
      )}

      {composeFor && (
        <ComposeModal
          recipients={composeFor}
          defaultMessage={props.defaultMessage}
          context={props.templateContext}
          onClose={() => setComposeFor(null)}
          onSent={(text, error) => {
            setComposeFor(null);
            setSelected(new Set());
            setToast({ text, error });
          }}
        />
      )}

      {historyFor && (
        <HistoryModal
          lead={historyFor}
          onClose={() => setHistoryFor(null)}
          onToast={(text) => setToast({ text })}
        />
      )}

      {toast && (
        <div
          role="status"
          className={`fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${
            toast.error ? "bg-brand-dark" : "bg-neutral-900"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

function Banner({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{children}</div>;
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-brand-ink">{value.toLocaleString()}</p>
      {hint && <p className="text-xs text-brand">{hint}</p>}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  delivered: "bg-green-100 text-green-800",
  read: "bg-green-100 text-green-800",
  failed: "bg-red-100 text-red-800",
  undelivered: "bg-red-100 text-red-800",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLES[status] ?? "bg-blue-50 text-blue-800"}`}>
      {status}
    </span>
  );
}

function SmsStatus({ lead }: { lead: LeadRow }) {
  if (lead.optedOut) return <span className="rounded-full bg-neutral-200 px-2 py-0.5 text-xs font-medium text-neutral-700">Opted out</span>;
  if (!lead.lastSms) return <span className="text-xs text-muted">No messages</span>;
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted" title={lead.lastSms.error ?? undefined}>
      <StatusBadge status={lead.lastSms.status} />
      <span className="capitalize">{lead.lastSms.kind}</span>· {lead.lastSms.at}
    </span>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-brand-ink">{title}</h2>
          <button className="btn-ghost h-9 w-9 p-0 text-xl" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ComposeModal({
  recipients,
  defaultMessage,
  context,
  onClose,
  onSent,
}: {
  recipients: LeadRow[];
  defaultMessage: string;
  context: TemplateContext;
  onClose: () => void;
  onSent: (text: string, error?: boolean) => void;
}) {
  const [message, setMessage] = useState(defaultMessage);
  const [error, setError] = useState<string | null>(null);
  const [sending, startSending] = useTransition();
  const textarea = useRef<HTMLTextAreaElement>(null);

  const eligible = recipients.filter((r) => !r.optedOut);
  const preview = eligible[0]
    ? renderTemplate(message, templateVars(eligible[0], context, context.couponPreview))
    : message;
  const { segments, unicode } = smsSegments(preview);

  function insertVariable(name: string) {
    const el = textarea.current;
    const token = `{${name}}`;
    if (!el) return setMessage((m) => m + token);
    const start = el.selectionStart;
    const next = message.slice(0, start) + token + message.slice(el.selectionEnd);
    setMessage(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function send() {
    setError(null);
    startSending(async () => {
      const res = await sendSmsToLeads(
        eligible.map((r) => r.id),
        message,
      );
      if (res.error && res.sent === 0) {
        setError(res.error);
        return;
      }
      const parts = [`${res.sent} sent`];
      if (res.failed) parts.push(`${res.failed} failed${res.error ? ` (${res.error})` : ""}`);
      if (res.skipped) parts.push(`${res.skipped} skipped (opted out)`);
      onSent(parts.join(", "), res.failed > 0);
    });
  }

  const title = recipients.length === 1 ? `Text ${recipients[0].name}` : `Text ${recipients.length} leads`;

  return (
    <Modal title={title} onClose={onClose}>
      {recipients.length !== eligible.length && (
        <p className="mb-3 text-sm text-muted">{recipients.length - eligible.length} opted-out lead(s) will be skipped.</p>
      )}
      <textarea
        ref={textarea}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        rows={5}
        maxLength={1600}
        className="input resize-y"
        disabled={sending}
      />
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted">Insert:</span>
        {TEMPLATE_VARIABLES.map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => insertVariable(v)}
            className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand hover:bg-brand hover:text-white"
          >
            {`{${v}}`}
          </button>
        ))}
      </div>
      {templateUsesCoupon(message) && (
        <p className="mt-2 text-xs text-muted">
          🎟️ Each customer gets their own one-time coupon link (an unused one is reused if they already have it).
        </p>
      )}

      <div className="mt-4 rounded-xl bg-surface p-3">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
          Preview{eligible[0] ? ` for ${eligible[0].name}` : ""}
        </p>
        <p className="whitespace-pre-wrap break-words text-sm">{preview || <span className="text-muted">Empty message</span>}</p>
        <p className="mt-2 text-xs text-muted">
          {preview.length} characters · {segments} segment{segments === 1 ? "" : "s"}
          {unicode && " (contains emoji/special characters)"}
          {eligible.length > 1 && ` · ~${segments * eligible.length} total`}
        </p>
      </div>

      {error && <p className="mt-3 rounded-lg bg-brand-soft px-3 py-2 text-sm font-medium text-brand-dark">{error}</p>}

      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose} disabled={sending}>
          Cancel
        </button>
        <button className="btn-primary" onClick={send} disabled={sending || !message.trim() || !eligible.length}>
          {sending ? "Sending..." : `Send to ${eligible.length}`}
        </button>
      </div>
    </Modal>
  );
}

function HistoryModal({ lead, onClose, onToast }: { lead: LeadRow; onClose: () => void; onToast: (text: string) => void }) {
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    getLeadHistory(lead.id).then((rows) => !cancelled && setItems(rows));
    return () => {
      cancelled = true;
    };
  }, [lead.id]);

  function toggleOptOut() {
    startTransition(async () => {
      await setLeadOptOut(lead.id, !lead.optedOut);
      onToast(lead.optedOut ? `${lead.name} can receive texts again.` : `${lead.name} marked as opted out.`);
      onClose();
    });
  }

  return (
    <Modal title={lead.name} onClose={onClose}>
      <div className="mb-4 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-surface p-3">
          <p className="text-xs text-muted">Phone</p>
          <a href={`tel:${lead.phone}`} className="font-medium">
            {lead.phoneDisplay}
          </a>
        </div>
        <div className="rounded-xl bg-surface p-3">
          <p className="text-xs text-muted">First seen</p>
          <p className="font-medium">{lead.created}</p>
        </div>
      </div>

      <h3 className="mb-2 text-sm font-semibold">Messages</h3>
      {items === null ? (
        <p className="text-sm text-muted">Loading...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted">No messages sent yet.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((m) => (
            <li key={m.id} className="rounded-xl border border-line p-3">
              <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted">
                <span className="capitalize">
                  {m.kind} · {m.at}
                </span>
                <StatusBadge status={m.status} />
              </div>
              <p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>
              {m.error && <p className="mt-1 text-xs text-brand">{m.error}</p>}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 flex justify-between gap-2 border-t border-line pt-4">
        <button className="btn-ghost text-xs" onClick={toggleOptOut} disabled={pending}>
          {lead.optedOut ? "Allow texts again" : "Mark as opted out"}
        </button>
        <button className="btn-outline" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
