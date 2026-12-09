import type { Metadata } from "next";
import { SignupForm } from "@/components/layout/auth-forms";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <>
      <h1 className="text-lg font-semibold">Create your account</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Capture anything. LifeOS turns it into tasks you approve.</p>
      <SignupForm />
    </>
  );
}
