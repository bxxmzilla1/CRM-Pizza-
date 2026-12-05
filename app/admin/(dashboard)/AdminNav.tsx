"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin", label: "Leads" },
  { href: "/admin/coupons", label: "Coupons" },
  { href: "/admin/social", label: "Social Media" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/owner", label: "Owner" },
];

export function AdminNav({ pendingUndos }: { pendingUndos: number }) {
  const pathname = usePathname();
  return (
    <nav className="flex min-w-0 items-center gap-1 overflow-x-auto text-sm font-medium [scrollbar-width:none]">
      {LINKS.map((link) => {
        const active = pathname === link.href;
        const badge = link.href === "/admin/owner" ? pendingUndos : 0;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2 py-5 transition sm:px-3 ${
              active ? "border-brand text-brand" : "border-transparent text-brand-ink/70 hover:text-brand"
            }`}
          >
            {link.label}
            {badge > 0 && (
              <span className="rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                {badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
