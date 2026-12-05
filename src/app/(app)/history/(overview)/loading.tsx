import { Search } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Shimmer, SkeletonButton, SkeletonLine, SkeletonPage, SkeletonTabs, widthAt } from "@/components/skeleton";

const PEOPLE = 18;

/** History on its way: the Pairs tab it opens on, with the pair matrix (a list on a phone). */
export default function HistoryLoading() {
  return (
    <SkeletonPage label="history">
      <PageHeader title="History" description="Who has served with whom, and when. Imported and published months count." />

      <div className="grid grid-cols-1 gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SkeletonTabs labels={["Pairs", "People", "Months"]} />
          <SkeletonButton className="w-44" />
        </div>

        <span className="relative flex h-9 max-w-sm items-center rounded-xl border border-border bg-card pl-9 text-[0.875rem] text-muted-foreground shadow-card pointer-coarse:h-11" aria-hidden>
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          Search a name
        </span>

        {/* Desktop: the matrix */}
        <div className="hidden max-h-[70vh] overflow-hidden rounded-2xl border border-border bg-card shadow-card md:block">
          <div className="flex">
            <span className="w-44 shrink-0 border-r border-b border-border" />
            <div className="flex h-32 items-end gap-0.5 border-b border-border px-0.5 pb-1">
              {Array.from({ length: PEOPLE }, (_, c) => (
                <Shimmer key={c} className={`w-3 ${widthAt(c, ["h-20", "h-16", "h-24", "h-14", "h-[4.5rem]"])} mx-1.5`} />
              ))}
            </div>
          </div>
          {Array.from({ length: 12 }, (_, r) => (
            <div key={r} className="flex">
              <span className="flex w-44 shrink-0 items-center border-r border-border px-3 py-0.5">
                <SkeletonLine className={`h-3 ${widthAt(r, ["w-28", "w-24", "w-32", "w-20"])}`} />
              </span>
              <span className="flex gap-0.5 px-0.5 py-px">
                {Array.from({ length: PEOPLE }, (_, c) => (
                  <span key={c} className={`size-6 rounded-[4px] ${(r * 7 + c * 3) % 5 === 0 ? "shimmer" : "bg-muted/40"}`} />
                ))}
              </span>
            </div>
          ))}
        </div>

        {/* Phone: each person's partners */}
        <ul className="grid gap-2 md:hidden">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="rounded-2xl border border-border bg-card p-3 shadow-card">
              <SkeletonLine className={widthAt(i)} />
              <SkeletonLine className="mt-2 h-3 w-4/5" />
            </li>
          ))}
        </ul>
      </div>
    </SkeletonPage>
  );
}
