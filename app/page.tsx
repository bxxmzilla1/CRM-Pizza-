import { connection } from "next/server";
import { BrandLogo } from "@/components/BrandLogo";
import { LeadForm } from "@/components/LeadForm";
import { databaseConfigured } from "@/lib/db";
import { defaultSettings, getSettings } from "@/lib/settings";

export default async function LandingPage() {
  await connection();
  const settings = databaseConfigured() ? await getSettings().catch(() => defaultSettings()) : defaultSettings();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-20 max-w-xl items-center justify-center px-4">
          <BrandLogo name={settings.businessName} logoUrl={settings.logoUrl} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-10 pt-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white">
          <Star className="h-3.5 w-3.5" /> Loved by Locals
        </span>

        <h1 className="mt-3 text-3xl font-bold leading-tight text-brand-ink sm:text-4xl">{settings.headline}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">{settings.subheadline}</p>

        <div className="mt-4 flex items-center gap-1 text-brand" aria-label="5 stars">
          {Array.from({ length: 5 }, (_, i) => (
            <Star key={i} className="h-6 w-6" />
          ))}
        </div>

        <section className="card mt-5 p-5 shadow-sm sm:p-6">
          <LeadForm businessName={settings.businessName} buttonText={settings.buttonText} />
        </section>

        <ol className="mt-6 grid grid-cols-3 gap-3 text-center text-xs text-muted">
          {["Enter your info", "Tap the button", "Rate us on Google"].map((step, i) => (
            <li key={step} className="card px-2 py-3">
              <span className="mx-auto mb-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-brand-soft text-sm font-bold text-brand">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </main>

      <footer className="pb-6 text-center text-xs text-muted">
        &copy; {new Date().getFullYear()} {settings.businessName}. Your info is never sold or shared.
      </footer>
    </div>
  );
}

function Star({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
    </svg>
  );
}
