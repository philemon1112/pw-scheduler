import { PageHeader } from "@/components/page-header";
import { SkeletonField, SkeletonPage } from "@/components/skeleton";

/** The upload form on its way: the month, and the drop zone for the file. */
export default function ImportLoading() {
  return (
    <SkeletonPage label="the upload form">
      <PageHeader
        title="Upload a schedule"
        description="Use a month you made yourself instead of generating one. Upload the Excel, Word or PDF file, check how it was read, and it becomes that month's schedule."
      />
      <div className="grid max-w-xl gap-4 rounded-2xl border border-border bg-card p-5 shadow-card">
        <SkeletonField label="Which month is it for?" value="w-28" className="[&>span:last-child]:w-48" />
        <div className="grid place-items-center gap-1.5 rounded-2xl border-2 border-dashed border-border px-4 py-10 text-center">
          <span className="text-[0.9375rem] font-medium">Drop the schedule here, or click to choose it</span>
          <span className="text-[0.8125rem] text-muted-foreground">Excel (.xlsx), Word (.docx) or PDF</span>
        </div>
      </div>
    </SkeletonPage>
  );
}
