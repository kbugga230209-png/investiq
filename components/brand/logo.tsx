import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  /** Size of the mark in px */
  size?: number;
}

/**
 * InvestIQ brand mark — a stylised "IQ" bar-chart glyph in an emerald ring.
 * Pure SVG, no image assets required.
 */
export function LogoMark({ className, size = 32 }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="11"
        fill="#0f1513"
        stroke="url(#iq-grad)"
        strokeWidth="1.6"
      />
      {/* ascending bars — market growth */}
      <rect x="9" y="22" width="4.4" height="9" rx="1.6" fill="#2a3531" />
      <rect x="16" y="16.5" width="4.4" height="14.5" rx="1.6" fill="#4fd1c5" />
      <rect x="23" y="11" width="4.4" height="20" rx="1.6" fill="#10df8e" />
      {/* trend line accent */}
      <path
        d="M9.5 18.5 17.8 13.2 25.6 7.5 31 9.8"
        stroke="#10df8e"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.9"
      />
      <circle cx="31" cy="9.8" r="2.2" fill="#10df8e" />
      <defs>
        <linearGradient id="iq-grad" x1="0" y1="0" x2="40" y2="40">
          <stop stopColor="#10df8e" stopOpacity="0.85" />
          <stop offset="1" stopColor="#4fd1c5" stopOpacity="0.35" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={30} />
      <span className="text-[17px] font-semibold tracking-tight text-foreground">
        Invest<span className="text-primary">IQ</span>
      </span>
    </span>
  );
}
