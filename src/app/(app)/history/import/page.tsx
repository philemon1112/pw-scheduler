import type { Metadata } from "next";

import { ImportWizard } from "@/components/history/import-wizard";
import { PageHeader } from "@/components/page-header";
import { requirePageRole } from "@/lib/auth/session";
import { isMonth, monthOf, todayInAccra } from "@/lib/dates/calendar";

export const metadata: Metadata = { title: "Upload a schedule" };

/**
 * Upload a month made outside the app — Excel, Word or PDF. Reached from a
 * month on the Schedule page (`?month=` fills the month in, and Cancel goes
 * back there) or from History.
 */
export default async function ImportPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requirePageRole("editor", "/history");
  const { month } = await searchParams;
  const chosen = typeof month === "string" && isMonth(month) ? month : null;
  const current = monthOf(todayInAccra());
  return (
    <>
      <PageHeader
        title="Upload a schedule"
        description="Use a month you made yourself instead of generating one. Upload the Excel, Word or PDF file, check how it was read, and it becomes that month's schedule."
      />
      <ImportWizard defaultMonth={chosen ?? current} currentMonth={current} backHref={chosen ? `/schedule/${chosen}` : "/history"} />
    </>
  );
}
