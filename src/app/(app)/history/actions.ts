"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";

import { transaction } from "@/db/client";
import { CommitInput, commitImport, ImportError, previewImport, type ImportPreview } from "@/db/mutations/import";
import { requireRole } from "@/lib/auth/session";
import { isMonth, monthOf, todayInAccra } from "@/lib/dates/calendar";
import { parseSheet } from "@/lib/import/sheet-parse";
import { readDocxGrid } from "@/lib/import/docx-grid";
import { readPdfGrid } from "@/lib/import/pdf-grid";
import { readXlsxGrid } from "@/lib/import/xlsx-grid";
import type { Result } from "@/lib/result";

/** A schedule is a page or two; PDFs carry fonts, so they get more room. */
const MAX_BYTES = { xlsx: 1_000_000, docx: 1_000_000, pdf: 5_000_000 } as const;
const KINDS = { xlsx: readXlsxGrid, docx: readDocxGrid, pdf: readPdfGrid } as const;

/** Step 1: read the uploaded sheet and suggest matches. The file itself isn't kept. */
export async function previewImportAction(form: FormData): Promise<Result<{ preview: ImportPreview }>> {
  const user = await requireRole("editor");
  const file = form.get("file");
  const month = String(form.get("month") ?? "");
  if (!isMonth(month)) return { ok: false, error: "Choose which month the sheet is for." };
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a schedule file: Excel, Word or PDF." };
  const kind = (/\.(xlsx|docx|pdf)$/i.exec(file.name)?.[1].toLowerCase() ?? null) as keyof typeof KINDS | null;
  if (!kind) return { ok: false, error: "Only Excel (.xlsx), Word (.docx) and PDF files can be read. An older .xls or .doc can be saved again in the newer format." };
  if (file.size > MAX_BYTES[kind]) return { ok: false, error: `That file is larger than ${MAX_BYTES[kind] / 1_000_000} MB. Is it the right one?` };
  try {
    const data = await file.arrayBuffer();
    const tables = parseSheet(await KINDS[kind](data));
    if (tables.length === 0 && kind === "pdf") {
      return { ok: false, error: "No schedule text found in that PDF. If it's a scan or a photo, upload the Excel or Word file it was made from instead." };
    }
    const preview = await transaction((tx) => previewImport(tx, user.id, { filename: file.name.slice(0, 200), month, tables }));
    return { ok: true, preview };
  } catch (error) {
    if (error instanceof ImportError) return { ok: false, error: error.message };
    console.error("import preview failed", error instanceof Error ? error.message : error);
    return { ok: false, error: "That file couldn't be read. Make sure it's laid out like the printed sheet: a title row, a day row, a WEEK row, then Week 1, Week 2…" };
  }
}

/** Step 2: import the month as decided in the review. */
export async function commitImportAction(input: z.input<typeof CommitInput>): Promise<Result<{ sessions: number; off: number; membersCreated: number; skipped: number; live: boolean }>> {
  const user = await requireRole("editor");
  const parsed = CommitInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Something in the review didn't look right." };
  try {
    const result = await transaction((tx) => commitImport(tx, user.id, parsed.data, monthOf(todayInAccra())));
    revalidatePath("/history");
    revalidatePath("/schedule", "layout");
    revalidatePath("/members");
    revalidatePath("/messages");
    revalidatePath("/sheet", "layout");
    return { ok: true, ...result };
  } catch (error) {
    if (error instanceof ImportError) return { ok: false, error: error.message };
    console.error("import failed", error instanceof Error ? error.message : error);
    return { ok: false, error: "The import didn't go through. Nothing was changed." };
  }
}
