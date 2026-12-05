import { PageHeader } from "@/components/page-header";
import { Shimmer, SkeletonButton, SkeletonField, SkeletonLine, SkeletonPage, widthAt } from "@/components/skeleton";

/** Users on its way: the invite form (all labels known) and a row per account. */
export default function UsersLoading() {
  return (
    <SkeletonPage label="users and invites">
      <PageHeader title="Users and invites" description="Who can open the app. Members don't need accounts — they use their private links." />
      <div className="grid grid-cols-1 gap-4">
        <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
          <h2 className="font-display text-base font-semibold">Invite someone</h2>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_12rem]">
            <SkeletonField label="Name" value={null} />
            <SkeletonField label="Email" value={null} />
            <SkeletonField label="Role" value="w-14" />
          </div>
          <SkeletonLine className="h-3 w-3/5" />
          <SkeletonButton className="w-40" />
        </div>

        <ul className="grid gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <li key={i} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-card">
              <span className="grid min-w-0 grow gap-2">
                <span className="flex items-center gap-2">
                  <SkeletonLine className={widthAt(i)} />
                  <Shimmer className="h-5 w-14 rounded-full" />
                </span>
                <SkeletonLine className="h-3 w-64" />
              </span>
              {i > 0 ? (
                <span className="flex items-center gap-1.5">
                  <Shimmer className="h-9 w-32 rounded-xl" />
                  <SkeletonButton className="h-8 w-20" />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </SkeletonPage>
  );
}
