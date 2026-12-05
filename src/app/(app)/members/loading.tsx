import { Search } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Shimmer, SkeletonButton, SkeletonLine, SkeletonPage, widthAt } from "@/components/skeleton";
import { PRIVILEGE_LABELS, PRIVILEGES } from "@/lib/members/limits";
import { cn } from "@/lib/utils";

const COLUMNS = "lg:grid-cols-[minmax(14rem,1.6fr)_minmax(8rem,0.9fr)_minmax(9rem,0.9fr)_minmax(8rem,0.8fr)_minmax(10rem,1.4fr)_minmax(8rem,0.8fr)]";
const FILTERS = ["Everyone", "Brothers", "Sisters", "Title unconfirmed", "Paused or inactive"];

/** The members list on its way: the limits strip, search and filters, and the table. */
export default function MembersLoading() {
  return (
    <SkeletonPage label="members">
      <PageHeader title="Members" description={<SkeletonLine className="mt-1 w-64" />} action={<SkeletonButton className="w-32" />} />

      <div className="grid grid-cols-1 gap-4">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3 shadow-card sm:px-4">
          <span className="mr-1 text-[0.8125rem] font-medium text-muted-foreground">Monthly limits</span>
          {PRIVILEGES.map((privilege) => (
            <span key={privilege} className="flex h-6 items-center gap-1.5 rounded-full border border-border px-2.5 text-xs font-medium">
              {PRIVILEGE_LABELS[privilege]} ·
              <Shimmer className="h-3 w-3" />
            </span>
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center" aria-hidden>
          <span className="relative flex h-9 items-center rounded-xl border border-border bg-card pl-9 text-[0.875rem] text-muted-foreground shadow-card pointer-coarse:h-11 sm:w-72">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            Search by name or number
          </span>
          <div className="no-scrollbar -mx-4 flex min-w-0 gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {FILTERS.map((label, i) => (
              <span
                key={label}
                className={cn(
                  "flex h-9 shrink-0 items-center rounded-full border px-3.5 text-[0.8125rem] font-medium pointer-coarse:h-11",
                  i === 0 ? "border-inverted bg-inverted text-inverted-foreground" : "border-border bg-card text-muted-foreground"
                )}
              >
                {label}
              </span>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
          <div className={cn("hidden gap-4 border-b border-border px-4 py-2.5 text-[0.75rem] font-medium text-muted-foreground lg:grid", COLUMNS)}>
            <span>Name</span>
            <span>Privilege</span>
            <span>Locations</span>
            <span>This month</span>
            <span>Partners this month</span>
            <span>Availability</span>
          </div>
          <ul className="divide-y divide-border">
            {Array.from({ length: 10 }, (_, i) => (
              <li key={i} className={cn("grid grid-cols-1 gap-x-4 gap-y-2 px-4 py-3.5 lg:items-center", COLUMNS)}>
                <span className="flex items-center gap-2">
                  <Shimmer className="h-5 w-8 rounded-md" />
                  <SkeletonLine className={widthAt(i)} />
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 lg:contents">
                  <SkeletonLine className="w-20" />
                  <Shimmer className="h-5 w-16 rounded-full" />
                  <span className="flex items-center gap-2">
                    <SkeletonLine className="w-10" />
                    <Shimmer className="h-1.5 w-16 rounded-full" />
                  </span>
                </span>
                <SkeletonLine className={widthAt(i + 3, ["w-40", "w-52", "w-32", "w-44"])} />
                <SkeletonLine className="hidden w-20 lg:block" />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </SkeletonPage>
  );
}
