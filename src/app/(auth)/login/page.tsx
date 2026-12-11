import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Sign in",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const resolved = await searchParams;

  return (
    <LoginForm
      nextPath={typeof resolved.next === "string" ? resolved.next : undefined}
      initialError={
        resolved.error === "auth_callback"
          ? "Your sign-in link expired or is invalid. Please request a new one."
          : undefined
      }
    />
  );
}
