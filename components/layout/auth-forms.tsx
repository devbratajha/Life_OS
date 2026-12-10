"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

const loginSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

const signupSchema = z.object({
  fullName: z.string().trim().min(1, "Tell us your name").max(120),
  email: z.email("Enter a valid email address"),
  password: z.string().min(8, "Use at least 8 characters").max(72),
});

function nextPath() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

function friendlyAuthError(message: string) {
  if (/invalid login credentials/i.test(message)) return "That email and password don't match.";
  if (/email not confirmed/i.test(message)) return "Confirm your email first. Check your inbox for the link.";
  if (/already registered|already exists/i.test(message)) return "An account with this email already exists. Sign in instead.";
  if (/rate limit/i.test(message)) return "Too many attempts. Please wait a minute and try again.";
  if (/fetch|network/i.test(message)) return "Can't reach the server. Check your connection.";
  return message;
}

const noopSubscribe = () => () => {};

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  // Client-only read of ?error=confirm (set by /auth/confirm when a link can't be verified).
  const confirmFailed = useSyncExternalStore(
    noopSubscribe,
    () => new URLSearchParams(window.location.search).get("error") === "confirm",
    () => false,
  );
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async ({ email, password }) => {
        setError(null);
        const { error } = await createClient().auth.signInWithPassword({ email, password });
        if (error) return setError(friendlyAuthError(error.message));
        router.replace(nextPath());
        router.refresh();
      })}
    >
      {confirmFailed && !error && (
        <p role="status" className="bg-warn-soft text-warn rounded-lg px-3 py-2 text-[13px]">
          That confirmation link couldn&apos;t be completed here (it may be expired, or opened on a different device). If you
          already clicked it once, your email is confirmed: just sign in.
        </p>
      )}
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" autoFocus aria-invalid={!!errors.email} {...register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password?.message}>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={!!errors.password}
          {...register("password")}
        />
      </Field>
      {error && (
        <p role="alert" className="bg-danger-soft text-danger rounded-lg px-3 py-2 text-[13px]">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full justify-center" loading={isSubmitting}>
        Sign in
      </Button>
      <p className="text-muted text-center text-[13px]">
        New to LifeOS?{" "}
        <Link href="/signup" className="text-accent font-medium hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function SignupForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof signupSchema>>({ resolver: zodResolver(signupSchema) });

  if (sentTo) {
    return (
      <div className="text-center" role="status">
        <h2 className="text-base font-semibold">Check your email</h2>
        <p className="text-muted mt-2 text-sm">
          We sent a confirmation link to <span className="text-fg font-medium">{sentTo}</span>. Open it to finish setting up your
          account.
        </p>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async ({ fullName, email, password }) => {
        setError(null);
        const { data, error } = await createClient().auth.signUp({
          email,
          password,
          options: {
            // Stored on the profile by a database trigger.
            data: { full_name: fullName, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
            emailRedirectTo: `${window.location.origin}/auth/confirm`,
          },
        });
        if (error) return setError(friendlyAuthError(error.message));
        if (!data.session) return setSentTo(email); // email confirmation required
        router.replace("/dashboard");
        router.refresh();
      })}
    >
      <Field label="Name" htmlFor="fullName" error={errors.fullName?.message}>
        <Input id="fullName" autoComplete="name" autoFocus aria-invalid={!!errors.fullName} {...register("fullName")} />
      </Field>
      <Field label="Email" htmlFor="email" error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" error={errors.password?.message} hint="At least 8 characters">
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          aria-invalid={!!errors.password}
          {...register("password")}
        />
      </Field>
      {error && (
        <p role="alert" className="bg-danger-soft text-danger rounded-lg px-3 py-2 text-[13px]">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full justify-center" loading={isSubmitting}>
        Create account
      </Button>
      <p className="text-muted text-center text-[13px]">
        Already have an account?{" "}
        <Link href="/login" className="text-accent font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
