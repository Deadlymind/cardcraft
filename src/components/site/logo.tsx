import Link from "next/link";
import { cn } from "@/lib/utils";

/** Two stacked cards with crop marks at the corner. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="32" height="32" rx="8" className="fill-brand" />
      <rect x="10.5" y="8" width="15" height="10" rx="1.6" className="fill-brand-foreground" opacity="0.45" />
      <rect x="6.5" y="13" width="17" height="11" rx="1.8" className="fill-brand-foreground" />
      <path d="M9.5 17h6M9.5 20.2h9" className="stroke-brand" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link translate="no" href="/" className={cn("flex items-center gap-2 font-heading text-[18px] font-semibold tracking-tight", className)}>
      <LogoMark />
      <span>
        Card<span className="text-brand">Craft</span>
      </span>
    </Link>
  );
}
