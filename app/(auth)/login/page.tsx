import type { Metadata } from "next";
import { LoginForm } from "@/components/layout/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-lg font-semibold">Welcome back</h1>
      <p className="text-muted mt-1 mb-6 text-sm">Sign in to your LifeOS workspace.</p>
      <LoginForm />
    </>
  );
}
