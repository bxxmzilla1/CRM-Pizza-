import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { getZernioKey, listInstagramAccounts, listInstagramPosts, ZernioError } from "@/lib/zernio";
import { SocialComposer } from "./SocialComposer";
import { SocialPostsList } from "./SocialPostsList";

export const metadata = { title: "Social Media" };

export default async function SocialPage() {
  await requireAdmin();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-brand-ink">Social Media</h1>
        <p className="text-sm text-muted">Publish or schedule Instagram posts, reels and stories.</p>
      </div>
      <Content />
    </div>
  );
}

async function Content() {
  if (!(await getZernioKey())) {
    return (
      <Notice title="Connect Instagram first">
        Add your Zernio API key and connect your Instagram account in{" "}
        <Link href="/admin/settings" className="font-semibold text-brand underline">
          Settings
        </Link>
        .
      </Notice>
    );
  }

  let accounts, posts;
  try {
    [accounts, posts] = await Promise.all([listInstagramAccounts(), listInstagramPosts()]);
  } catch (err) {
    return (
      <Notice title="Couldn't load Instagram">
        {err instanceof ZernioError ? err.message : "Zernio didn't respond. Refresh to try again."}
      </Notice>
    );
  }

  const active = accounts.filter((a) => a.isActive && !a.needsReconnection);
  if (active.length === 0) {
    return (
      <Notice title={accounts.length ? "Instagram needs reconnecting" : "No Instagram account connected"}>
        Create a connect link in{" "}
        <Link href="/admin/settings" className="font-semibold text-brand underline">
          Settings
        </Link>{" "}
        and open it in the Instagram app.
      </Notice>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div>
        <p className="mb-2 text-sm text-muted">
          Posting to{" "}
          <span className="font-semibold text-brand-ink">
            {active.map((a) => `@${a.username ?? a.displayName}`).join(", ")}
          </span>
        </p>
        <SocialComposer accounts={active} />
      </div>
      <SocialPostsList posts={posts} />
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card p-8 text-center">
      <p className="text-lg font-bold text-brand-ink">{title}</p>
      <p className="mt-1 text-sm text-muted">{children}</p>
    </div>
  );
}
