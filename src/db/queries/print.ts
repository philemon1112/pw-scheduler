import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { printLayouts } from "@/db/schema";
import { buildSheet, type Sheet, type SheetLayout } from "@/lib/print/sheet";
import { printSource, type PrintLocation } from "@/lib/print/source";

import { listLocations } from "./locations";
import { getMonthView } from "./schedule";
import { getSettings } from "./settings";

export interface PrintSettings {
  orientation: "landscape" | "portrait";
  margins: "normal" | "narrow";
  fitToWidth: boolean;
  fontSize: number;
}

export interface PrintData {
  month: string;
  hasSchedule: boolean;
  sheet: Sheet;
  layout: SheetLayout;
  settings: PrintSettings;
}

export const DEFAULT_PRINT: PrintSettings = { orientation: "landscape", margins: "normal", fitToWidth: true, fontSize: 11 };


/**
 * Everything the sheet editor, the print page and the export need for a
 * month: the sheet built from the schedule (or the bare month when it isn't
 * built), and the layout saved for it. "Updated" is the last time anything
 * on the sheet changed — a pair, the schedule, or the layout.
 */
export async function getPrintData(month: string): Promise<PrintData> {
  const [view, places, settings] = await Promise.all([getMonthView(month), listLocations(), getSettings()]);
  const full = new Map(places.map((p) => [p.id, p]));
  const locations: PrintLocation[] = view.locations.map((l) => {
    const place = full.get(l.id);
    return {
      ...l,
      pdfTitle: place?.pdfTitle ?? l.name,
      labels: Object.fromEntries((place?.slots ?? []).map((s) => [s.id, { day: s.pdfDayLabel, time: s.pdfTimeLabel }])),
    };
  });

  const [layoutRow] = view.schedule ? await db().select().from(printLayouts).where(eq(printLayouts.scheduleId, view.schedule.id)).limit(1) : [];

  const sheet = buildSheet(printSource({ congregation: settings.congregationName, month, locations, sessions: view.sessions }));
  return {
    month,
    hasSchedule: view.schedule !== null,
    sheet,
    layout: {
      columnWidths: layoutRow?.columnWidths ?? {},
      rowHeights: layoutRow?.rowHeights ?? {},
      cellOverrides: layoutRow?.cellOverrides ?? {},
    },
    settings: layoutRow
      ? { orientation: layoutRow.orientation, margins: layoutRow.margins, fitToWidth: layoutRow.fitToWidth, fontSize: layoutRow.fontSize }
      : DEFAULT_PRINT,
  };
}
