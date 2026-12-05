"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LocalTime } from "@/components/LocalTime";
import type { ConnectLink, InstagramAccount } from "@/lib/zernio";
import {
  createInstagramConnectLink,
  disconnectInstagram,
  removeZernioApiKey,
  saveZernioApiKey,
} from "../../social-actions";

type Props = {
  maskedKey: string | null;
  accounts: InstagramAccount[];
  accountsError: string | null;
  savedLink: ConnectLink | null;
};

export function InstagramSettings({ maskedKey, accounts, accountsError, savedLink }: Props) {
  const router = useRouter();
  const [editingKey, setEditingKey] = useState(false);
  const [keyError, setKeyError] = useState("");
  const [saving, startSaving] = useTransition();
  const [link, setLink] = useState(savedLink);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  const showKeyForm = editingKey || !maskedKey;

  function saveKey(fd: FormData) {
    setKeyError("");
    startSaving(async () => {
      const res = await saveZernioApiKey(undefined, fd);
      if (res?.error) return setKeyError(res.error);
      setEditingKey(false);
      setLink(null);
    });
  }

  function newLink() {
    setError("");
    startTransition(async () => {
      const res = await createInstagramConnectLink();
      if (res.error) setError(res.error);
      else if (res.link) setLink(res.link);
    });
  }

  async function copyLink() {
    if (!link) return;
    await navigator.clipboard.writeText(link.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function disconnect(account: InstagramAccount) {
    if (!confirm(`Disconnect @${account.username ?? account.displayName}? Scheduled posts for it won't publish.`)) return;
    startTransition(async () => {
      const res = await disconnectInstagram(account._id);
      if (res.error) setError(res.error);
    });
  }

  return (
    <section className="card p-5">
      <h2 className="font-semibold text-brand-ink">Instagram</h2>
      <p className="mt-1 text-sm text-muted">Powered by Zernio. Used by the Social Media section.</p>

      <div className="mt-4">
        <span className="label">Zernio API key</span>
        {showKeyForm ? (
          <form action={saveKey} className="space-y-2">
            <input
              name="apiKey"
              type="password"
              aria-label="Zernio API key"
              autoComplete="off"
              placeholder="sk_..."
              className="input py-2 font-mono text-sm"
              required
            />
            <div className="flex gap-2">
              <button className="btn-primary flex-1" disabled={saving}>
                {saving ? "Checking..." : "Save key"}
              </button>
              {maskedKey && (
                <button type="button" className="btn-ghost" onClick={() => setEditingKey(false)}>
                  Cancel
                </button>
              )}
            </div>
            {keyError && <p className="text-sm font-medium text-brand">{keyError}</p>}
            <p className="text-xs text-muted">
              Find it in Zernio under <b>Settings → API keys</b>.
            </p>
          </form>
        ) : (
          <div className="flex items-center gap-2 rounded-lg bg-surface px-3 py-2">
            <code className="flex-1 truncate text-sm">{maskedKey}</code>
            <button type="button" className="text-xs font-semibold text-brand" onClick={() => setEditingKey(true)}>
              Change
            </button>
            <button
              type="button"
              className="text-xs font-semibold text-muted"
              onClick={() => {
                if (confirm("Remove the Zernio API key?")) startTransition(() => removeZernioApiKey());
              }}
            >
              Remove
            </button>
          </div>
        )}
      </div>

      {maskedKey && !showKeyForm && (
        <div className="mt-5 space-y-4 border-t border-line pt-4">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Connected accounts</h3>
              <button type="button" className="text-xs font-semibold text-brand" onClick={() => router.refresh()}>
                Refresh
              </button>
            </div>
            {accountsError ? (
              <p className="mt-2 text-sm text-brand">{accountsError}</p>
            ) : accounts.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No Instagram account connected yet.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {accounts.map((a) => (
                  <li key={a._id} className="flex items-center gap-2.5">
                    {a.profilePicture ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={a.profilePicture} alt="" className="h-8 w-8 rounded-full object-cover" />
                    ) : (
                      <span className="h-8 w-8 rounded-full bg-gradient-to-br from-amber-400 via-pink-500 to-purple-600" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">@{a.username ?? a.displayName}</p>
                      {a.needsReconnection || !a.isActive ? (
                        <p className="text-xs font-medium text-brand">Needs reconnecting</p>
                      ) : (
                        <p className="text-xs text-green-700">Connected</p>
                      )}
                    </div>
                    <button
                      type="button"
                      className="text-xs text-muted hover:text-brand"
                      onClick={() => disconnect(a)}
                      disabled={pending}
                    >
                      Disconnect
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold">Connect link</h3>
            <p className="mt-1 text-xs text-muted">
              Open this link inside the Instagram app (send it to yourself in a DM and tap it). Instagram&apos;s
              built-in browser is already signed in, so connecting takes one tap. Business or Creator accounts only.
            </p>
            {link ? (
              <div className="mt-2 space-y-2">
                <p className="break-all rounded-lg bg-surface px-3 py-2 font-mono text-xs">{link.url}</p>
                <div className="flex gap-2">
                  <button type="button" className="btn-primary flex-1 py-2" onClick={copyLink}>
                    {copied ? "Copied!" : "Copy link"}
                  </button>
                  <button type="button" className="btn-ghost py-2" onClick={newLink} disabled={pending}>
                    New link
                  </button>
                </div>
                {link.expiresAt && (
                  <p className="text-xs text-muted">
                    Single use · expires <LocalTime iso={link.expiresAt} options={{ month: "short", day: "numeric" }} />
                  </p>
                )}
              </div>
            ) : (
              <button type="button" className="btn-outline mt-2 w-full" onClick={newLink} disabled={pending}>
                {pending ? "Creating..." : "Create connect link"}
              </button>
            )}
          </div>
          {error && <p className="text-sm font-medium text-brand">{error}</p>}
        </div>
      )}
    </section>
  );
}
