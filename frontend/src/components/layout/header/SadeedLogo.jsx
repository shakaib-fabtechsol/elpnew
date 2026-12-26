import { cn } from "@/lib/utils";

/**
 * SADEED's mark (Global Header 2.1): the architectural arch - drawn from the
 * doorway of the Supreme Court - with the four-point star inside it, and the
 * English wordmark, in ivory on the navy header. Drawn, not an image, so it
 * stays sharp at any size.
 */
export const IVORY = "#F7F0E1";

export function SadeedMark({ className, color = IVORY }) {
  return (
    <svg viewBox="0 0 256 236" className={cn("shrink-0", className)} aria-hidden="true" focusable="false">
      <path d="M10 236V128C10 92 32 70 64 52L128 14L192 52C224 70 246 92 246 128V236" fill="none" stroke={color} strokeWidth="20" strokeLinejoin="miter" />
      <path d="M130 82Q137 121 176 128Q137 135 130 174Q123 135 84 128Q123 121 130 82Z" fill={color} />
    </svg>
  );
}

export default function SadeedLogo({ className, color = IVORY }) {
  return (
    <span className={cn("flex items-center gap-2", className)} style={{ color }}>
      <SadeedMark className="h-[30px] w-auto" color={color} />
      <span className="text-[22px] font-extrabold leading-none tracking-[0.02em]">SADEED</span>
    </span>
  );
}
