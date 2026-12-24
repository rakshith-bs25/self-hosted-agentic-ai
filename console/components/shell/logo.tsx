import { cn } from "@/lib/utils";

/** Purple Lab mark: a red (attack) and a blue (defence) cell overlap;
    their intersection – the purple team – carries the brand colour.
    Uses theme tokens so it adapts to light and dark. Static SVG assets
    for documents and slides live in /public/brand. */
export function LogoMark({ size = 24, className }: { size?: number; className?: string }) {
  const id = "pl-mark";
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={cn("shrink-0", className)} aria-hidden>
      <defs>
        <clipPath id={`${id}-r`}><rect x="3" y="6" width="17" height="17" rx="5" /></clipPath>
      </defs>
      <rect x="3" y="6" width="17" height="17" rx="5" fill="var(--attack)" />
      <rect x="12" y="9" width="17" height="17" rx="5" fill="var(--defence)" />
      <rect x="12" y="9" width="17" height="17" rx="5" fill="var(--brand)" clipPath={`url(#${id}-r)`} />
      <rect x="12" y="9" width="17" height="17" rx="5" fill="none" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="1" clipPath={`url(#${id}-r)`} />
    </svg>
  );
}

/** Wordmark: "Purple" in the text colour, "Lab" in brand purple. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-[0.28em] text-[15px] font-semibold leading-none tracking-[-0.03em]", className)}>
      <span>Purple</span>
      <span className="text-accent-text">Lab</span>
    </span>
  );
}

export function Logo({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark size={size} />
      <Wordmark />
    </span>
  );
}
