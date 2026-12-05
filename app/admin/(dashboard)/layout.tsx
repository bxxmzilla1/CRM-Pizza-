import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { logout } from "../actions";
import { AdminNav } from "./AdminNav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const sql = await db();
  const [settings, [{ pending }]] = await Promise.all([
    getSettings(),
    sql<{ pending: number }[]>`select count(*)::int as pending from undo_requests where status = 'pending'`,
  ]);

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-4">
          <Link href="/admin" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt={settings.businessName} className="h-10 w-auto sm:hidden" />
            <span className="hidden sm:block">
              <BrandLogo name={settings.businessName} logoUrl={settings.logoUrl} compact />
            </span>
          </Link>
          <AdminNav pendingUndos={pending} />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Link href="/" target="_blank" className="btn-ghost hidden lg:inline-flex">
              View landing page
            </Link>
            <form action={logout}>
              <button className="btn-outline px-3 sm:px-4">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
