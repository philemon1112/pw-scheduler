"use client";

import { useParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Shimmer, SkeletonButton, SkeletonIconButton, SkeletonLine, SkeletonPage, widthAt } from "@/components/skeleton";
import { isMonth, monthLabel } from "@/lib/dates/calendar";

const COLUMNS = 7;
const ROWS = 14;

/**
 * The printed sheet on its way: the formula bar, the spreadsheet grid and the
 * print preview. At `sheet/` so `/sheet` (which redirects) shows it too.
 */
export default function SheetLoading() {
  const params = useParams<{ month?: string }>();
  const month = params.month && isMonth(params.month) ? params.month : null;

  return (
    <SkeletonPage label={month ? `the sheet for ${monthLabel(month)}` : "the sheet"}>
      <PageHeader
        title={month ? `Sheet · ${monthLabel(month)}` : <Shimmer className="h-8 w-64" />}
        description="The printed schedule. Edits here change the printout only, never the pairs."
        action={
          <>
            <div className="flex items-center gap-1" aria-hidden>
              <SkeletonIconButton>
                <ChevronLeft />
              </SkeletonIconButton>
              <SkeletonIconButton>
                <ChevronRight />
              </SkeletonIconButton>
            </div>
            {/* Schedule / Excel / Word / Download PDF */}
            <SkeletonButton className="w-28" />
            <SkeletonButton className="w-24" />
            <SkeletonButton className="w-24" />
            <SkeletonButton className="w-36" />
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4">
        {/* Name box and the active cell's text */}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="rounded-lg border border-border bg-card px-2.5 py-2">
            <SkeletonLine className="h-3 w-8" />
          </span>
          <span className="flex min-w-0 grow items-center rounded-lg border border-border bg-card px-3 py-2">
            <SkeletonLine className="h-3 w-48" />
          </span>
          <SkeletonButton className="h-8 w-28" />
        </div>

        {/* The spreadsheet */}
        <div className="max-h-[70vh] min-w-0 overflow-hidden rounded-2xl border border-border bg-white shadow-card">
          <div className="grid" style={{ gridTemplateColumns: `2.5rem repeat(${COLUMNS}, minmax(5rem, 1fr))` }}>
            <span className="h-7 border-r border-b border-border bg-muted" />
            {Array.from({ length: COLUMNS }, (_, c) => (
              <span key={c} className="flex h-7 items-center justify-center border-r border-b border-border bg-muted text-[0.6875rem] font-medium text-muted-foreground">
                {String.fromCharCode(65 + c)}
              </span>
            ))}
            {Array.from({ length: ROWS }, (_, r) => (
              <Row key={r} r={r} />
            ))}
          </div>
        </div>

        <SkeletonLine className="h-3 w-3/5" />

        <section className="grid gap-4 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-base font-semibold tracking-tight">Print preview</h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2" aria-hidden>
              <span className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
                Orientation
                <Shimmer className="h-9 w-40 rounded-lg" />
              </span>
              <span className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
                Margins
                <Shimmer className="h-9 w-32 rounded-lg" />
              </span>
              <span className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
                Text
                <Shimmer className="h-9 w-24 rounded-xl" />
              </span>
            </div>
          </div>
          <Shimmer className="mx-auto aspect-[297/210] w-full max-w-3xl rounded-lg" />
        </section>
      </div>
    </SkeletonPage>
  );
}

/** One sheet row: a title band, a day/time header, or a week of names, like the printout. */
function Row({ r }: { r: number }) {
  const band = r === 0 || r === 7;
  return (
    <>
      <span className="flex h-9 items-center justify-center border-r border-b border-border bg-muted text-[0.6875rem] font-medium text-muted-foreground">{r + 1}</span>
      {band ? (
        <span className="flex h-9 items-center justify-center border-b border-[#EEF0ED] px-2" style={{ gridColumn: `span ${COLUMNS}` }}>
          <SkeletonLine className="w-64" />
        </span>
      ) : (
        Array.from({ length: COLUMNS }, (_, c) => (
          <span key={c} className="flex h-9 items-center border-r border-b border-[#EEF0ED] px-2">
            <SkeletonLine className={`h-3 ${c === 0 ? "w-12" : widthAt(r + c, ["w-4/5", "w-3/5", "w-2/3", "w-1/2"])}`} />
          </span>
        ))
      )}
    </>
  );
}
