import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";

export const metadata: Metadata = {
  title: "Create account",
  description: "Create a free InvestIQ account and start learning.",
  robots: { index: false, follow: false },
};

export default function SignUpPage() {
  return <AuthCard mode="sign-up" />;
}
