import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { SoundProvider } from "@/components/providers/sound-provider";
import { EntitlementProvider } from "@/components/providers/entitlement-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "InvestIQ — Learn Investing. Practise Risk-Free.",
    template: "%s · InvestIQ",
  },
  description:
    "InvestIQ is a financial education and virtual stock market platform. Learn investing fundamentals, test your knowledge, and practise strategies with virtual money — no real funds at risk.",
  keywords: [
    "investing education",
    "virtual stock market",
    "stock market simulator",
    "learn to invest",
    "paper trading India",
    "investment courses",
    "financial literacy",
  ],
  openGraph: {
    title: "InvestIQ — Learn Investing. Practise Risk-Free.",
    description:
      "Structured investing lessons, quizzes, and a realistic virtual stock market. Educational only — no real-money trading.",
    siteName: "InvestIQ",
    type: "website",
    locale: "en_IN",
  },
  twitter: {
    card: "summary_large_image",
    title: "InvestIQ — Learn Investing. Practise Risk-Free.",
    description:
      "Structured investing lessons, quizzes, and a realistic virtual stock market. Educational only.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#0a0c0b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} dark h-full`}
    >
      <body className="flex min-h-full flex-col">
        <EntitlementProvider>
          <SoundProvider>{children}</SoundProvider>
        </EntitlementProvider>
      </body>
    </html>
  );
}
