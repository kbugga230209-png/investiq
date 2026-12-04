import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import { PortfolioProvider } from "@/components/providers/portfolio-provider";

export const metadata: Metadata = {
  title: {
    default: "Dashboard",
    template: "%s · InvestIQ",
  },
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <PortfolioProvider>
      <AppShell>{children}</AppShell>
    </PortfolioProvider>
  );
}
