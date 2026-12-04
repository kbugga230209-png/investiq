import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { CopyrightYear } from "./copyright-year";

const footerColumns = [
  {
    title: "Product",
    links: [
      { href: "/#features", label: "Features" },
      { href: "/academy", label: "Academy" },
      { href: "/simulator", label: "Virtual Market" },
      { href: "/portfolio", label: "Portfolio" },
      { href: "/pricing", label: "Pricing" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/contact", label: "Contact & Support" },
      { href: "/features", label: "All Features" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/terms", label: "Terms & Conditions" },
      { href: "/refund-policy", label: "Refund & Cancellation" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="relative mt-auto border-t border-border bg-[#0c100e]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-5">
          {/* Brand column */}
          <div className="lg:col-span-2">
            <Link href="/" aria-label="InvestIQ home">
              <Logo />
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Learn investing, understand markets, and practise with virtual
              money — before risking real money. An educational platform, not a
              brokerage.
            </p>
            <p className="mt-5 text-xs text-muted-foreground/80">
              All trading on InvestIQ uses virtual currency. No real securities
              are bought or sold.
            </p>
          </div>

          {/* Link columns */}
          {footerColumns.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h3 className="text-sm font-medium text-foreground">
                {col.title}
              </h3>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="separator-fade mt-12" />

        <div className="mt-6 flex flex-col gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            © <CopyrightYear /> InvestIQ. Educational purposes only.
          </p>
          <p className="max-w-xl sm:text-right">
            Simulated results do not guarantee real-world returns. InvestIQ is
            not a SEBI-registered advisor or broker.
          </p>
        </div>
      </div>
    </footer>
  );
}
