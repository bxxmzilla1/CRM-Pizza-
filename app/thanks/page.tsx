import Link from "next/link";

export const metadata = { title: "Thank you" };

export default function ThanksPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="card max-w-sm p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand text-2xl text-white">
          ✓
        </div>
        <h1 className="mt-4 text-2xl font-bold text-brand-ink">Thank you!</h1>
        <p className="mt-2 text-muted">We got your info. We really appreciate you supporting a local shop.</p>
        <Link href="/" className="btn-outline mt-6">
          Back
        </Link>
      </div>
    </main>
  );
}
