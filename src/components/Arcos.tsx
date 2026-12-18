import { cn } from "@/lib/utils";

/** Arcos finos com pontos, inspirados no logo. Apenas decorativo. */
export function Arcos({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" fill="none" aria-hidden="true" className={cn("pointer-events-none select-none", className)}>
      <path d="M22 118a80 80 0 0 1 128-82" className="stroke-leaf" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="156" cy="42" r="7" className="stroke-leaf" strokeWidth="2.5" />
      <path d="M176 70a80 80 0 0 1-22 98" className="stroke-leaf" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="147" cy="173" r="7" className="stroke-leaf" strokeWidth="2.5" />
      <path d="M46 108a56 56 0 0 1 108-10" className="stroke-primary" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
