import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your InvestIQ account.",
  robots: { index: false, follow: false },
};

export default function SignInPage() {
  return <AuthCard mode="sign-in" />;
}
