import { PageHeader } from "@/components/page-header";
import { Shimmer, SkeletonButton, SkeletonField, SkeletonInput, SkeletonLine, SkeletonPage } from "@/components/skeleton";

const SLOT_COLUMNS = "lg:grid-cols-[8.5rem_6.5rem_6.5rem_1fr_1fr_3rem_2.5rem]";

/** Locations on its way: a card per place with its fields and weekly slots, then special days. */
export default function LocationsLoading() {
  return (
    <SkeletonPage label="locations and slots">
      <PageHeader
        title="Locations & slots"
        description="Where witnessing happens, and the weekly times at each place. Every slot needs two people."
        action={<SkeletonButton className="w-32" />}
      />

      <div className="grid grid-cols-1 gap-4">
        {[3, 2].map((slots, i) => (
          <section key={i} className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
            <Shimmer className="h-1.5 rounded-none" />
            <div className="grid gap-5 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Shimmer className="size-2.5 rounded-full" />
                  <Shimmer className="h-5.5 w-52" />
                </div>
                <span className="flex items-center gap-2 text-[0.8125rem]">
                  In use
                  <Shimmer className="h-5 w-9 rounded-full" />
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <SkeletonField label="Name" value="w-1/2" />
                <SkeletonField label="Name in messages" value="w-2/5" />
                <SkeletonField label="Title on the sheet" value="w-3/5" />
                <div className="grid gap-1.5">
                  <span className="text-[0.8125rem] font-medium">Sheet colour</span>
                  <span className="flex gap-2">
                    <Shimmer className="h-9 w-12 shrink-0 rounded-lg pointer-coarse:h-11" />
                    <SkeletonInput value="w-16" />
                  </span>
                </div>
              </div>

              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[0.875rem] font-semibold">Weekly slots</h3>
                  <SkeletonLine className="h-3 w-14" />
                </div>
                <div className={`hidden gap-2 px-1 text-[0.6875rem] font-medium text-muted-foreground lg:grid ${SLOT_COLUMNS}`}>
                  <span>Day</span>
                  <span>Starts</span>
                  <span>Ends</span>
                  <span>Day on the sheet</span>
                  <span>Time on the sheet</span>
                  <span>In use</span>
                  <span className="sr-only">Remove</span>
                </div>
                <ul className="grid gap-2">
                  {Array.from({ length: slots }, (_, s) => (
                    <li key={s} className={`grid grid-cols-2 gap-2 rounded-xl border border-border/70 p-2 lg:items-center lg:rounded-none lg:border-0 lg:p-0 ${SLOT_COLUMNS}`}>
                      <SkeletonInput value="w-16" />
                      <SkeletonInput value="w-12" />
                      <SkeletonInput value="w-12" />
                      <SkeletonInput value="w-20" />
                      <SkeletonInput value="w-28" className="col-span-2 lg:col-span-1" />
                      <Shimmer className="h-5 w-9 rounded-full" />
                      <Shimmer className="hidden size-8 rounded-full lg:block" />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        ))}

        <section className="grid gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight">Special days</h2>
              <p className="text-[0.8125rem] text-muted-foreground">Days that turn slots off or move their times. The schedule, the sheet and the messages all follow them.</p>
            </div>
            <SkeletonButton className="w-36" />
          </div>
          <ul className="grid gap-3 md:grid-cols-2">
            {[0, 1].map((i) => (
              <li key={i} className="grid gap-2 rounded-2xl border border-border bg-card p-4 shadow-card">
                <Shimmer className="h-4.5 w-48" />
                <SkeletonLine className="w-4/5" />
                <SkeletonLine className="h-3 w-2/5" />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </SkeletonPage>
  );
}
