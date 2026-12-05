"use client";

import { useParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Shimmer, SkeletonButton, SkeletonIconButton, SkeletonLine, SkeletonPage, widthAt } from "@/components/skeleton";
import { isMonth, monthLabel } from "@/lib/dates/calendar";

/**
 * The schedule month on its way: header, the month pills, the action row, the
 * three summary cards, a grid per location and the two cards under them.
 *
 * It sits at `schedule/` so `/schedule` (which redirects to this month) and
 * every `/schedule/[month]` show it. The month comes from the URL, so the
 * title is real even before the data is.
 */
export default function ScheduleLoading() {
  const params = useParams<{ month?: string }>();
  const month = params.month && isMonth(params.month) ? params.month : null;

  return (
    <SkeletonPage label={month ? `the schedule for ${monthLabel(month)}` : "the schedule"}>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {month ? monthLabel(month) : <Shimmer className="h-8 w-52" />}
            <Shimmer className="h-6 w-20 rounded-full" />
          </span>
        }
        description={<SkeletonLine className="mt-1 w-60" />}
        action={
          <div className="flex items-center gap-1" aria-hidden>
            <SkeletonIconButton>
              <ChevronLeft />
            </SkeletonIconButton>
            <SkeletonIconButton>
              <ChevronRight />
            </SkeletonIconButton>
          </div>
        }
      />

      {/* Months with a schedule */}
      <div className="-mt-2 mb-5 flex flex-wrap gap-1.5">
        {["w-18", "w-20", "w-18", "w-24", "w-20"].map((w, i) => (
          <Shimmer key={i} className={`h-8 rounded-full pointer-coarse:h-11 ${w}`} />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4">
        {/* Generate / Publish / Upload a schedule / Sheet & print / Messages */}
        <div className="flex flex-wrap items-center gap-2">
          <SkeletonButton className="w-36" />
          <SkeletonButton className="w-28" />
          <SkeletonButton className="w-40" />
          <SkeletonButton className="w-32" />
          <SkeletonButton className="w-28" />
        </div>

        {/* Rules in use */}
        <div className="-mt-1 flex flex-wrap gap-1.5">
          {["w-28", "w-32", "w-52", "w-44", "w-28"].map((w, i) => (
            <Shimmer key={i} className={`h-6 rounded-full ${w}`} />
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {["Repeated pairs", "Clashes", "Load spread"].map((label) => (
            <div key={label} className="rounded-2xl border border-border bg-card p-4 shadow-card">
              <p className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
                <Shimmer className="size-7 rounded-lg" />
                {label}
              </p>
              <Shimmer className="mt-2 h-8 w-16" />
              <SkeletonLine className="mt-1 h-3 w-40" />
            </div>
          ))}
        </div>

        {[0, 1].map((g) => (
          <GridSkeleton key={g} columns={g === 0 ? 3 : 2} />
        ))}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
            <h2 className="font-display text-base font-semibold tracking-tight">Warnings</h2>
            <ul className="mt-3 grid gap-2.5">
              {["w-4/5", "w-3/5", "w-2/3"].map((w, i) => (
                <li key={i} className="flex items-center gap-2">
                  <Shimmer className="size-3.5 rounded-full" />
                  <SkeletonLine className={w} />
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
            <h2 className="font-display text-base font-semibold tracking-tight">Sessions per person</h2>
            <ul className="mt-3 grid gap-2.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <li key={i} className="flex items-center gap-3">
                  <SkeletonLine className={`shrink-0 ${widthAt(i)}`} />
                  <Shimmer className="h-1.5 grow rounded-full" />
                  <SkeletonLine className="w-8" />
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </SkeletonPage>
  );
}

/** One location's month: the sheet's table from a tablet up, a week list on a phone. */
function GridSkeleton({ columns }: { columns: number }) {
  const weeks = [1, 2, 3, 4];
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <header className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
        <Shimmer className="h-6 w-1.5 rounded-full" />
        <Shimmer className="h-4.5 w-44" />
        <SkeletonLine className="ml-auto h-3 w-20" />
      </header>

      {/* Tablet and up */}
      <div className="hidden md:block">
        <div className="grid gap-x-3 px-4 py-2.5" style={{ gridTemplateColumns: `7rem repeat(${columns}, minmax(0, 1fr))` }}>
          <span className="text-[0.75rem] font-medium text-muted-foreground">Week</span>
          {Array.from({ length: columns }, (_, c) => (
            <span key={c} className="grid gap-1">
              <SkeletonLine className="h-3 w-16" />
              <SkeletonLine className="h-3 w-24" />
            </span>
          ))}
        </div>
        {weeks.map((w) => (
          <div key={w} className="grid gap-x-3 border-t border-border/70 px-4 py-2" style={{ gridTemplateColumns: `7rem repeat(${columns}, minmax(0, 1fr))` }}>
            <span className="py-1 text-[0.8125rem] font-medium">
              Week {w}
              <SkeletonLine className="mt-1 h-3 w-16" />
            </span>
            {Array.from({ length: columns }, (_, c) => (
              <span key={c} className="grid content-start gap-1.5 rounded-lg bg-muted/50 px-2.5 py-2">
                <SkeletonLine className="h-2.5 w-12" />
                <SkeletonLine className={widthAt(w + c, ["w-4/5", "w-3/5", "w-2/3", "w-3/4"])} />
                <SkeletonLine className={widthAt(w + c + 1, ["w-3/5", "w-4/5", "w-1/2", "w-2/3"])} />
              </span>
            ))}
          </div>
        ))}
      </div>

      {/* Phone */}
      <ol className="grid md:hidden">
        {weeks.map((w) => (
          <li key={w} className="border-t border-border/70 px-3 py-3 first:border-t-0">
            <p className="mb-2 flex items-baseline justify-between px-1 text-[0.8125rem] font-semibold">
              Week {w}
              <SkeletonLine className="h-3 w-20" />
            </p>
            <ul className="grid gap-1">
              {Array.from({ length: columns }, (_, c) => (
                <li key={c} className="flex items-start gap-2">
                  <SkeletonLine className="mt-2.5 ml-1 h-3 w-12 shrink-0" />
                  <span className="grid grow gap-1.5 rounded-lg bg-muted/50 px-2.5 py-2">
                    <SkeletonLine className="h-3 w-24" />
                    <SkeletonLine className={widthAt(w + c, ["w-3/4", "w-3/5", "w-2/3"])} />
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
