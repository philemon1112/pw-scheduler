import { PageHeader } from "@/components/page-header";
import { SkeletonLine, SkeletonPage, widthAt } from "@/components/skeleton";

/** The activity log on its way: a timestamp and a line per change. */
export default function ActivityLoading() {
  return (
    <SkeletonPage label="activity">
      <PageHeader title="Activity" description="The last 300 changes: publishing, swaps, imports, member edits and sign-ins set up." />
      <ol className="grid gap-1 rounded-2xl border border-border bg-card p-2 shadow-card">
        {Array.from({ length: 14 }, (_, i) => (
          <li key={i} className="grid gap-1.5 rounded-xl px-3 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-3">
            <SkeletonLine className="h-3 w-24" />
            <span className="grid gap-1.5">
              <SkeletonLine className={widthAt(i, ["w-72", "w-56", "w-80", "w-64", "w-48"])} />
              {i % 3 === 0 ? <SkeletonLine className="h-3 w-52" /> : null}
            </span>
          </li>
        ))}
      </ol>
    </SkeletonPage>
  );
}
