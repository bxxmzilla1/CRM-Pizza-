import { BrandLogo } from "@/components/BrandLogo";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Admin login" };

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="card w-full max-w-sm p-7 shadow-sm">
        <div className="mb-6 flex justify-center">
          <BrandLogo name={process.env.BUSINESS_NAME || "Buster's Pizza & Donair"} />
        </div>
        <h1 className="text-center text-xl font-bold text-brand-ink">Admin sign in</h1>
        <p className="mb-5 mt-1 text-center text-sm text-muted">Manage leads and text messages</p>
        <LoginForm />
      </div>
    </main>
  );
}
