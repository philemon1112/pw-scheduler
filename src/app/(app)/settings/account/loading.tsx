import { PageHeader } from "@/components/page-header";
import { SkeletonButton, SkeletonField, SkeletonLine, SkeletonPage } from "@/components/skeleton";

/** Your account on its way: who you are (from the session), and the password form. */
export default function AccountLoading() {
  return (
    <SkeletonPage label="your account">
      <PageHeader title="Your account" description={<SkeletonLine className="mt-1 w-72" />} />
      <div className="grid max-w-md gap-4 rounded-2xl border border-border bg-card p-5 shadow-card">
        <SkeletonField label="Current password" value={null} />
        <div className="grid gap-1.5">
          <SkeletonField label="New password" value={null} />
          <p className="text-[0.75rem] text-muted-foreground">At least 10 characters. A few words together is easier to remember than symbols.</p>
        </div>
        <SkeletonButton className="w-40" />
      </div>
    </SkeletonPage>
  );
}
