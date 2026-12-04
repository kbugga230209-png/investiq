import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { Hero } from "@/components/landing/hero";
import { MarketTicker } from "@/components/landing/market-ticker";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Features } from "@/components/landing/features";
import { AcademyPreview } from "@/components/landing/academy-preview";
import { SimulatorPreview } from "@/components/landing/simulator-preview";
import { Pricing } from "@/components/landing/pricing";
import { Trust } from "@/components/landing/trust";
import { CTA } from "@/components/landing/cta";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <Hero />
        <div className="mt-16 sm:mt-20">
          <MarketTicker />
        </div>
        <HowItWorks />
        <Features />
        <AcademyPreview />
        <SimulatorPreview />
        <Pricing />
        <Trust />
        <CTA />
      </main>
      <SiteFooter />
    </>
  );
}
