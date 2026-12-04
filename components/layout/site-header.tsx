"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Menu, X, ChevronDown } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { playSound } from "@/lib/sfx";
import { cn } from "@/lib/utils";

/* Scroll position as an external store — avoids setState-in-effect. */
function subscribeScroll(cb: () => void): () => void {
  window.addEventListener("scroll", cb, { passive: true });
  return () => window.removeEventListener("scroll", cb);
}
function getScrolledSnapshot(): boolean {
  return window.scrollY > 8;
}
function getScrolledServerSnapshot(): boolean {
  return false;
}

const navLinks = [
  { href: "/#features", label: "Features" },
  { href: "/#academy", label: "Academy" },
  { href: "/#simulator", label: "Simulator" },
  { href: "/pricing", label: "Pricing" },
];

const productLinks = [
  { href: "/dashboard", label: "Dashboard", desc: "Your portfolio at a glance" },
  { href: "/academy", label: "Academy", desc: "Lessons, quizzes, progress" },
  { href: "/simulator", label: "Virtual Market", desc: "Practise with virtual money" },
  { href: "/portfolio", label: "Portfolio", desc: "Holdings & performance" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const scrolled = useSyncExternalStore(
    subscribeScroll,
    getScrolledSnapshot,
    getScrolledServerSnapshot,
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [productOpen, setProductOpen] = useState(false);
  const [prevPath, setPrevPath] = useState(pathname);

  // Close menus on route change (render-time adjustment, no effect)
  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setMobileOpen(false);
    setProductOpen(false);
  }

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const isActive = (href: string) =>
    href.startsWith("/#") ? false : pathname === href;

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all duration-300",
        scrolled
          ? "border-b border-border/80 bg-background/85 backdrop-blur-xl"
          : "border-b border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="shrink-0"
          aria-label="InvestIQ home"
          onClick={() => playSound("click")}
        >
          <Logo />
        </Link>

        {/* Desktop nav */}
        <nav
          className="hidden items-center gap-1 md:flex"
          aria-label="Primary"
        >
          {/* Product dropdown */}
          <div
            className="relative"
            onMouseEnter={() => setProductOpen(true)}
            onMouseLeave={() => setProductOpen(false)}
          >
            <button
              type="button"
              className={cn(
                "flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground",
                productOpen && "text-foreground",
              )}
              aria-expanded={productOpen}
              aria-haspopup="true"
              onClick={() => setProductOpen((v) => !v)}
            >
              Product
              <ChevronDown
                className={cn(
                  "size-3.5 transition-transform duration-200",
                  productOpen && "rotate-180",
                )}
              />
            </button>
            <AnimatePresence>
              {productOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="absolute left-0 top-full w-72 pt-2"
                >
                  <div className="glass overflow-hidden rounded-xl border border-border p-1.5 shadow-2xl shadow-black/40">
                    {productLinks.map((link) => (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => {
                          playSound("click");
                          setProductOpen(false);
                        }}
                        className={cn(
                          "block rounded-lg px-3 py-2.5 transition-colors hover:bg-accent",
                          isActive(link.href) && "bg-accent",
                        )}
                      >
                        <span className="block text-sm font-medium text-foreground">
                          {link.label}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {link.desc}
                        </span>
                      </Link>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => playSound("click")}
              className={cn(
                "rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground",
                isActive(link.href) && "text-foreground",
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="text-muted-foreground hover:text-foreground"
          >
            <Link href="/sign-in">Sign in</Link>
          </Button>
          <Button size="sm" asChild className="font-medium">
            <Link href="/sign-up">Get Started</Link>
          </Button>
        </div>

        {/* Mobile toggle */}
        <button
          type="button"
          className="flex size-10 items-center justify-center rounded-lg text-foreground md:hidden"
          onClick={() => {
            playSound("click");
            setMobileOpen((v) => !v);
          }}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: [0.21, 0.6, 0.35, 1] }}
            className="overflow-hidden border-t border-border bg-background/97 backdrop-blur-xl md:hidden"
          >
            <nav
              className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 sm:px-6"
              aria-label="Mobile"
            >
              <span className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-wider text-muted-foreground/70">
                Product
              </span>
              {productLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => {
                    playSound("click");
                    setMobileOpen(false);
                  }}
                  className="rounded-lg px-3 py-2.5 text-[15px] text-foreground transition-colors hover:bg-accent"
                >
                  {link.label}
                </Link>
              ))}
              <span className="mx-3 my-2 h-px bg-border" />
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => {
                    playSound("click");
                    setMobileOpen(false);
                  }}
                  className="rounded-lg px-3 py-2.5 text-[15px] text-foreground transition-colors hover:bg-accent"
                >
                  {link.label}
                </Link>
              ))}
              <div className="mt-4 flex flex-col gap-2 px-1 pb-2">
                <Button variant="outline" asChild>
                  <Link href="/sign-in">Sign in</Link>
                </Button>
                <Button asChild>
                  <Link href="/sign-up">Get Started</Link>
                </Button>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
