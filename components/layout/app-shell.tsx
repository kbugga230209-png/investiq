"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  GraduationCap,
  CandlestickChart,
  PieChart,
  NotebookPen,
  Trophy,
  Settings,
  CreditCard,
  Coins,
  LogOut,
  Menu,
  X,
  Volume2,
  VolumeX,
  TriangleAlert,
} from "lucide-react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { useSound } from "@/components/providers/sound-provider";
import { performanceStats, SIMULATION_DISCLAIMER } from "@/lib/sample-data";
import {
  usePortfolio,
  useStorageStatus,
} from "@/components/providers/portfolio-provider";
import { formatNumber } from "@/lib/format";
import { playSound } from "@/lib/sfx";
import { cn } from "@/lib/utils";

const navSections = [
  {
    label: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/portfolio", label: "Portfolio", icon: PieChart },
    ],
  },
  {
    label: "Learn",
    items: [
      { href: "/academy", label: "Academy", icon: GraduationCap },
      { href: "/journal", label: "Journal", icon: NotebookPen },
      { href: "/challenges", label: "Challenges", icon: Trophy },
    ],
  },
  {
    label: "Practise",
    items: [
      { href: "/simulator", label: "Virtual Market", icon: CandlestickChart },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/subscription", label: "Subscription", icon: CreditCard },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

/**
 * App shell for the logged-in product areas: fixed sidebar on desktop,
 * slide-over drawer on mobile. Everything here navigates to real pages.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { cash } = usePortfolio();
  const storage = useStorageStatus();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { enabled: soundOn, toggle: toggleSound } = useSound();
  const [prevPath, setPrevPath] = useState(pathname);

  // Close drawer on route change (render-time adjustment, no effect)
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setDrawerOpen(false);
  }

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  const sidebar = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-5">
        <Link href="/" aria-label="InvestIQ home">
          <Logo />
        </Link>
        <button
          type="button"
          className="flex size-8 items-center justify-center rounded-lg text-muted-foreground md:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation"
        >
          <X className="size-4.5" />
        </button>
      </div>

      {/* Virtual balance card */}
      <div className="mx-4 mt-4 rounded-xl border border-primary/25 bg-primary/6 p-4">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <Coins className="size-3.5 text-warning" />
            Virtual balance
          </span>
        </div>
        <p className="mt-2 font-mono text-xl font-semibold text-foreground tnum">
          ₹{formatNumber(cash)}
        </p>
        <p className="mt-1 font-mono text-[11px] text-warning tnum">
          {formatNumber(performanceStats.coins)} IQ Coins
        </p>
      </div>

      {/* Navigation */}
      <nav className="mt-4 flex-1 overflow-y-auto px-3 pb-4" aria-label="App">
        {navSections.map((section) => (
          <div key={section.label} className="mb-4">
            <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              {section.label}
            </p>
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const active =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => playSound("click")}
                      className={cn(
                        "group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors",
                        active
                          ? "bg-primary/10 font-medium text-primary"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground",
                      )}
                      aria-current={active ? "page" : undefined}
                    >
                      <item.icon
                        className={cn(
                          "size-4.5 shrink-0",
                          active
                            ? "text-primary"
                            : "text-muted-foreground group-hover:text-foreground",
                        )}
                        strokeWidth={1.8}
                      />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer: sound + demo notice */}
      <div className="shrink-0 border-t border-border p-4">
        <button
          type="button"
          onClick={() => {
            toggleSound();
            if (!soundOn) playSound("click");
          }}
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          aria-pressed={soundOn}
        >
          <span className="flex items-center gap-3">
            {soundOn ? (
              <Volume2 className="size-4.5" strokeWidth={1.8} />
            ) : (
              <VolumeX className="size-4.5" strokeWidth={1.8} />
            )}
            Sound {soundOn ? "on" : "off"}
          </span>
          <span
            className={cn(
              "relative h-4.5 w-8 rounded-full transition-colors",
              soundOn ? "bg-primary/80" : "bg-muted",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 size-3.5 rounded-full bg-foreground transition-transform",
                soundOn ? "translate-x-4" : "translate-x-0.5",
              )}
            />
          </span>
        </button>

        <p className="mt-3 px-2 text-[10px] leading-relaxed text-muted-foreground">
          Demo environment · {SIMULATION_DISCLAIMER}
        </p>

        <Link
          href="/"
          className="mt-2 flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <LogOut className="size-4.5" strokeWidth={1.8} />
          Back to website
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-border bg-sidebar lg:block">
        {sidebar}
      </aside>

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur-xl lg:hidden">
        <Link href="/" aria-label="InvestIQ home">
          <span className="flex items-center gap-2">
            <LogoMark size={26} />
            <span className="text-sm font-semibold text-foreground">
              Invest<span className="text-primary">IQ</span>
            </span>
          </span>
        </Link>
        <button
          type="button"
          className="flex size-9 items-center justify-center rounded-lg text-foreground"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open navigation"
          aria-expanded={drawerOpen}
        >
          <Menu className="size-5" />
        </button>
      </div>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-border bg-sidebar shadow-2xl">
            {sidebar}
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex min-h-screen w-full flex-col pt-14 lg:pt-0 lg:pl-64">
        <main id="main" className="flex-1">
          {storage === "degraded" && (
            <div
              role="alert"
              className="mx-4 mt-4 flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3.5 sm:mx-6"
            >
              <TriangleAlert
                className="mt-0.5 size-4.5 shrink-0 text-warning"
                strokeWidth={1.8}
                aria-hidden
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  Storage unavailable — saving is paused
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  The local database can&apos;t be reached, so trades and edits are
                  disabled. Nothing has been modified or lost. Reload the page once
                  browser storage recovers, or export a backup from Settings →
                  Your data.
                </p>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
