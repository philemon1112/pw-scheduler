import { cn } from "@/lib/utils";

/**
 * Loading placeholders for *values*, not for layouts — Budgeteer's rule.
 *
 * A page's frame, headings and labels are known before any query runs, so a
 * loading screen renders the real frame and puts one of these where each
 * unknown value goes. The layout is final from the first paint, and nothing
 * shifts when the data lands. Widths vary the way real text does, so a column
 * of bars reads as text on its way rather than as a loading graphic.
 *
 * Each route has its own `loading.tsx` built from these. There is deliberately
 * no `loading.tsx` at the `(app)` level: a dynamic route is prefetched only
 * down to its *first* loading boundary, so a shared one there would be the
 * skeleton every navigation showed, whatever page it was heading to.
 */
export function Shimmer({ className }: { className?: string }) {
  return <span className={cn("shimmer block rounded-md", className)} aria-hidden />;
}

export function SkeletonLine({ className }: { className?: string }) {
  return <Shimmer className={cn("h-3.5", className)} />;
}

/** The wrapper every loading screen uses, so a screen reader hears what is on its way. */
export function SkeletonPage({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        Loading {label}…
      </p>
      {children}
    </div>
  );
}

/**
 * A button whose presence depends on the user's role or the data (Add member,
 * Generate, Publish…), so only its footprint is known.
 */
export function SkeletonButton({ className }: { className?: string }) {
  return <Shimmer className={cn("h-9 w-28 rounded-full pointer-coarse:h-11", className)} />;
}

/** The outline of an input: the frame is known, the value isn't. */
export function SkeletonInput({ className, value = "w-2/5" }: { className?: string; value?: string | null }) {
  return (
    <span className={cn("flex h-9 w-full items-center rounded-xl border border-border bg-card px-3 shadow-card pointer-coarse:h-11", className)} aria-hidden>
      {value ? <SkeletonLine className={value} /> : null}
    </span>
  );
}

/** A labelled field: a real label over an input whose value is on its way. */
export function SkeletonField({ label, value, className }: { label: string; value?: string | null; className?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <span className="text-[0.8125rem] font-medium">{label}</span>
      <SkeletonInput value={value} />
    </div>
  );
}

/** A segmented control (tabs) with its real labels, the first or `active` one selected. */
export function SkeletonTabs({ labels, active = 0, className }: { labels: string[]; active?: number; className?: string }) {
  return (
    <div className={cn("flex gap-1 rounded-xl bg-muted p-1", className)} aria-hidden>
      {labels.map((label, i) => (
        <span
          key={label}
          className={cn(
            "flex min-h-9 grow items-center justify-center rounded-lg px-4 text-[0.8125rem] font-medium pointer-coarse:min-h-11",
            i === active ? "bg-card shadow-card" : "text-muted-foreground"
          )}
        >
          {label}
        </span>
      ))}
    </div>
  );
}

/** An outline icon button (month arrows and the like), shown but not yet live. */
export function SkeletonIconButton({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-card pointer-coarse:size-11 [&_svg]:size-4" aria-hidden>
      {children}
    </span>
  );
}

/** Lines whose widths vary like real text, so a list reads as names on their way. */
export const TEXT_WIDTHS = ["w-36", "w-28", "w-44", "w-32", "w-40", "w-24", "w-48", "w-30"];
export const widthAt = (i: number, widths: string[] = TEXT_WIDTHS) => widths[i % widths.length];
