import { getPrintData } from "@/db/queries/print";
import { requireUser } from "@/lib/auth/session";
import { isMonth, monthLabel } from "@/lib/dates/calendar";
import { sheetToDocx } from "@/lib/print/docx";
import { applyLayout } from "@/lib/print/sheet";
import { sheetToXlsx } from "@/lib/print/xlsx";

const FORMATS = {
  xlsx: { make: sheetToXlsx, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  docx: { make: sheetToDocx, type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
};

/** "Download Excel" and "Download Word" (`?format=docx`): the month's sheet, as laid out in the editor. */
export async function GET(request: Request, { params }: { params: Promise<{ month: string }> }) {
  await requireUser();
  const { month } = await params;
  if (!isMonth(month)) return new Response("Not found", { status: 404 });
  const format = new URL(request.url).searchParams.get("format") === "docx" ? "docx" : "xlsx";

  const data = await getPrintData(month);
  const title = `Public Witnessing Schedule - ${monthLabel(month)}`;
  const file = await FORMATS[format].make(applyLayout(data.sheet, data.layout), data.settings, title);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": FORMATS[format].type,
      "Content-Disposition": `attachment; filename="${title}.${format}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
