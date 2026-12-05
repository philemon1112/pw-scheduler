import { readFileSync } from "node:fs";

import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { planSeed } from "@/lib/import/seed-plan";
import { parseSheet } from "@/lib/import/sheet-parse";
import { readXlsxGrid } from "@/lib/import/xlsx-grid";
import { applyLayout, buildSheet, type SheetSource } from "@/lib/print/sheet";
import { sheetToXlsx } from "@/lib/print/xlsx";
import { testDb } from "@/test/pglite";

import { applySeed } from "../seed-apply";
import { assignments, members, schedules, sessions, slots, users } from "../schema";

import { commitImport, ImportError, previewImport, type CommitInput } from "./import";
import { generateMonth, setScheduleStatus } from "./schedule";

type Seed = {
  locations: { key: string; name: string; pdfTitle: string; pdfColor: string; slots: { key: string; pdfDay: string; pdfTime: string }[] }[];
  schedules: { month: string; assignments: { week: number; slot: string; members: string[] }[] }[];
};
const raw = JSON.parse(readFileSync(new URL("../../../seed/pw-history-2026.json", import.meta.url), "utf8")) as Seed;
const november = raw.schedules.find((s) => s.month === "2026-11")!;

/** November's sheet, built straight from the seed file, as an .xlsx like the export makes. */
async function novemberXlsx(rename: Record<string, string> = {}) {
  const source: SheetSource = {
    congregation: "Westlands English Congregation",
    monthTitle: "NOVEMBER 2026",
    notes: [],
    tables: raw.locations.map((l) => ({
      title: l.pdfTitle,
      color: l.pdfColor,
      columns: l.slots.map((s) => ({ day: s.pdfDay, time: s.pdfTime })),
      weeks: [1, 2, 3, 4].map((week) => ({
        label: `Week ${week}`,
        range: "",
        cells: l.slots.map((s) => {
          const a = november.assignments.find((x) => x.week === week && x.slot === s.key);
          return a ? { kind: "names" as const, names: a.members.map((n) => rename[n] ?? n) } : { kind: "none" as const };
        }),
      })),
    })),
  };
  const file = await sheetToXlsx(applyLayout(buildSheet(source), { cellOverrides: {}, columnWidths: {}, rowHeights: {} }), { orientation: "landscape", margins: "normal", fitToWidth: true, fontSize: 11 }, "Nov");
  return new Uint8Array(file).buffer;
}

async function seeded() {
  const { db } = await testDb();
  await applySeed(db, planSeed(raw), raw);
  const [user] = await db.insert(users).values({ email: "o@example.com", name: "Owner", passwordHash: "x", role: "owner" }).returning();
  return { db, userId: user.id };
}

const accept = (preview: Awaited<ReturnType<typeof previewImport>>, names: CommitInput["names"] = {}): CommitInput => ({
  batchId: preview.batchId,
  month: preview.month,
  tables: preview.tables.map((t) => ({ index: t.index, locationId: t.locationId, slotIds: t.columns.map((c) => c.slotId) })),
  names: { ...Object.fromEntries(preview.names.filter((n) => n.match).map((n) => [n.raw, n.match!.kind === "member" ? { memberId: n.match!.id } : { coupleId: n.match!.id }])), ...names },
});

describe("importing an old sheet", () => {
  it("reads back an exported month exactly: locations, slots, every name", async () => {
    const { db, userId } = await seeded();
    const tables = parseSheet(await readXlsxGrid(await novemberXlsx()));
    expect(tables.map((t) => t.columns.length)).toEqual([7, 5]);

    const preview = await previewImport(db, userId, { filename: "nov.xlsx", month: "2026-10", tables });
    expect(preview.tables.every((t) => t.locationId && t.columns.every((c) => c.slotId))).toBe(true);
    expect(preview.names.filter((n) => !n.match)).toEqual([]);

    const result = await commitImport(db, userId, accept(preview));
    expect(result).toEqual({ sessions: 48, off: 0, membersCreated: 0, skipped: 0, live: false });

    // Same pairs, week by week and slot by slot.
    const rows = await db
      .select({ key: slots.key, week: sessions.weekIndex, ids: assignments.memberIds, status: schedules.status })
      .from(assignments)
      .innerJoin(sessions, eq(sessions.id, assignments.sessionId))
      .innerJoin(schedules, eq(schedules.id, sessions.scheduleId))
      .innerJoin(slots, eq(slots.id, sessions.slotId))
      .where(eq(schedules.month, "2026-10"));
    const names = new Map((await db.select().from(members)).map((m) => [m.id, m.displayName]));
    const got = rows.map((r) => `${r.week} ${r.key} ${r.ids.map((id) => names.get(id)).join(" + ")}`).sort();
    const want = november.assignments.map((a) => `${a.week} ${a.slot} ${a.members.join(" + ")}`).sort();
    expect(got).toEqual(want);
    expect(rows.every((r) => r.status === "archived")).toBe(true);
  });

  it("asks about names it doesn't know, and can add them as new members", async () => {
    const { db, userId } = await seeded();
    const tables = parseSheet(await readXlsxGrid(await novemberXlsx({ "Julia Eshun": "Juliana Eshun-Mensah" })));
    const preview = await previewImport(db, userId, { filename: "nov.xlsx", month: "2026-10", tables });
    expect(preview.names.filter((n) => !n.match).map((n) => n.raw)).toEqual(["Juliana Eshun-Mensah"]);
    const result = await commitImport(db, userId, accept(preview, { "Juliana Eshun-Mensah": { create: { title: "Sis" } } }));
    expect(result.membersCreated).toBe(1);
    const [added] = await db.select().from(members).where(eq(members.displayName, "Juliana Eshun-Mensah"));
    expect(added).toMatchObject({ title: "Sis", gender: "F", firstName: "Juliana", lastName: "Eshun-Mensah" });
  });

  it("replaces a month with pairs made in the app only when asked to, and can make it the live schedule", async () => {
    const { db, userId } = await seeded();
    const { generateMonth } = await import("./schedule");
    await generateMonth(db, userId, "2026-12", 1);
    const tables = parseSheet(await readXlsxGrid(await novemberXlsx()));
    const preview = await previewImport(db, userId, { filename: "nov.xlsx", month: "2026-12", tables });
    expect(preview.appPairs).toBeGreaterThan(0);
    await expect(commitImport(db, userId, accept(preview), "2026-12")).rejects.toThrow(ImportError);

    const result = await commitImport(db, userId, { ...accept(preview), replaceAppPairs: true, useInApp: true }, "2026-12");
    expect(result.live).toBe(true);
    const [schedule] = await db.select().from(schedules).where(eq(schedules.month, "2026-12"));
    expect(schedule.status).toBe("published");
    expect(schedule.publishedAt).not.toBeNull();
    // Only the uploaded pairs are left.
    const rows = await db
      .select({ source: assignments.source })
      .from(assignments)
      .innerJoin(sessions, eq(sessions.id, assignments.sessionId))
      .where(eq(sessions.scheduleId, schedule.id));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.source === "imported")).toBe(true);
  });

  it("keeps a month that is over as history, even when asked to use it", async () => {
    const { db, userId } = await seeded();
    const tables = parseSheet(await readXlsxGrid(await novemberXlsx()));
    const preview = await previewImport(db, userId, { filename: "nov.xlsx", month: "2026-10", tables });
    const result = await commitImport(db, userId, { ...accept(preview), useInApp: true }, "2026-12");
    expect(result.live).toBe(false);
    const [schedule] = await db.select().from(schedules).where(eq(schedules.month, "2026-10"));
    expect(schedule.status).toBe("archived");
  });
});

describe("importing a PDF schedule", () => {
  it("reads back the app's own printed PDF exactly: merged day headings, wrapped names, every pair", async () => {
    // November's sheet printed from the app's print page to PDF in Chrome (A4 landscape).
    const { readPdfGrid } = await import("@/lib/import/pdf-grid");
    const pdf = readFileSync(new URL("../../test/fixtures/november-2026-print.pdf", import.meta.url));
    const tables = parseSheet(await readPdfGrid(new Uint8Array(pdf).buffer));
    expect(tables.map((t) => t.columns.length)).toEqual([7, 5]);
    expect(tables[0].columns.map((c) => c.day)).toEqual(["Tuesday", "FRIDAY", "FRIDAY", "FRIDAY", "SATURDAY", "SATURDAY", "SUNDAY"]);

    const { db, userId } = await seeded();
    const preview = await previewImport(db, userId, { filename: "nov.pdf", month: "2026-10", tables });
    expect(preview.names.filter((n) => !n.match)).toEqual([]);
    expect(preview.tables.every((t) => t.locationId && t.columns.every((c) => c.slotId))).toBe(true);
    expect(await commitImport(db, userId, accept(preview))).toEqual({ sessions: 48, off: 0, membersCreated: 0, skipped: 0, live: false });

    const rows = await db
      .select({ key: slots.key, week: sessions.weekIndex, ids: assignments.memberIds })
      .from(assignments)
      .innerJoin(sessions, eq(sessions.id, assignments.sessionId))
      .innerJoin(schedules, eq(schedules.id, sessions.scheduleId))
      .innerJoin(slots, eq(slots.id, sessions.slotId))
      .where(eq(schedules.month, "2026-10"));
    const names = new Map((await db.select().from(members)).map((m) => [m.id, m.displayName]));
    const got = rows.map((r) => `${r.week} ${r.key} ${r.ids.map((id) => names.get(id)).join(" + ")}`).sort();
    const want = november.assignments.map((a) => `${a.week} ${a.slot} ${a.members.join(" + ")}`).sort();
    expect(got).toEqual(want);
  });

  // Two sheets made in Word and saved as PDF, with blocks written across cells.
  const readSheet = async (file: string) => {
    const { readPdfGrid } = await import("@/lib/import/pdf-grid");
    return parseSheet(await readPdfGrid(new Uint8Array(readFileSync(new URL(`../../test/fixtures/${file}`, import.meta.url))).buffer));
  };
  const offByReason = async (db: Awaited<ReturnType<typeof seeded>>["db"], month: string) => {
    const rows = await db
      .select({ date: sessions.date, note: sessions.note, cancelled: sessions.isCancelled })
      .from(sessions)
      .innerJoin(schedules, eq(schedules.id, sessions.scheduleId))
      .where(eq(schedules.month, month));
    const off = new Map<string, Set<string>>();
    for (const r of rows.filter((r) => r.cancelled)) off.set(r.note ?? "", (off.get(r.note ?? "") ?? new Set()).add(r.date));
    return Object.fromEntries([...off].map(([note, dates]) => [note, [...dates].sort()]));
  };

  it("keeps a block across a whole week as those sessions off, with the reason, through a regenerate", async () => {
    const tables = await readSheet("december-2026-sheet.pdf");
    // "Circuit Assembly" is written once across all of Week 1, in both tables.
    expect(tables.map((t) => t.weeks[0].off)).toEqual([Array(7).fill("Circuit Assembly"), Array(5).fill("Circuit Assembly")]);
    expect(tables.flatMap((t) => t.weeks.slice(1).flatMap((w) => w.off)).every((o) => o === null)).toBe(true);

    const { db, userId } = await seeded();
    const preview = await previewImport(db, userId, { filename: "dec.pdf", month: "2026-12", tables });
    expect(preview.names.filter((n) => !n.match)).toEqual([]);
    expect(preview.weekOne).toBeNull();
    expect(await commitImport(db, userId, { ...accept(preview), useInApp: true }, "2026-12")).toEqual({ sessions: 36, off: 12, membersCreated: 0, skipped: 0, live: true });
    const want = { "Circuit Assembly": ["2026-12-01", "2026-12-04", "2026-12-05", "2026-12-06"] };
    expect(await offByReason(db, "2026-12")).toEqual(want);

    // Generating the month again rebuilds its sessions by the app's rules; the sheet's blocks stay.
    await setScheduleStatus(db, userId, "2026-12", "draft");
    await generateMonth(db, userId, "2026-12", 1);
    expect(await offByReason(db, "2026-12")).toEqual(want);
  });

  it("reads blocks over part of a week, and asks which dates a five-week sheet starts on", async () => {
    const tables = await readSheet("august-2026-sheet.pdf");
    const campaign = "Special Campaign on Legon Campus";
    const convention = "Regional Convention";
    expect(tables[0].weeks.map((w) => w.off)).toEqual([
      Array(7).fill(null),
      [null, null, campaign, campaign, campaign, campaign, null],
      [null, null, null, campaign, campaign, campaign, null],
      Array(7).fill(convention),
      Array(7).fill(null),
    ]);
    expect(tables[1].weeks.map((w) => w.off)).toEqual([Array(5).fill(null), [null, campaign, campaign, campaign, campaign], [null, campaign, campaign, null, null], Array(5).fill(convention), Array(5).fill(null)]);

    const { db, userId } = await seeded();
    const preview = await previewImport(db, userId, { filename: "aug.pdf", month: "2026-08", tables });
    expect(preview.names.filter((n) => !n.match)).toEqual([]);
    // August 2026 has four weeks by the rule; the sheet has five. Starting 27 July puts Week 1's
    // Tuesday and Fridays in July; starting 3 August puts all of Week 5 in September.
    expect(preview.weekOne).toMatchObject({
      weeks: 5,
      ruleWeeks: 4,
      suggested: "2026-07-27",
      options: [
        { start: "2026-07-27", first: "27 Jul – 2 Aug", last: "24 – 30 Aug", outside: 5, outsideIn: ["July"] },
        { start: "2026-08-03", first: "3 – 9 Aug", last: "31 Aug – 6 Sept", outside: 12, outsideIn: ["September"] },
      ],
    });

    expect(await commitImport(db, userId, accept(preview))).toEqual({ sessions: 30, off: 25, membersCreated: 0, skipped: 5, live: false });
    expect(await offByReason(db, "2026-08")).toEqual({
      [campaign]: ["2026-08-07", "2026-08-08", "2026-08-09", "2026-08-14", "2026-08-15"],
      [convention]: ["2026-08-18", "2026-08-21", "2026-08-22", "2026-08-23"],
    });

    // Choosing the other start moves every week on by seven days.
    expect(await commitImport(db, userId, { ...accept(preview), weekOne: "2026-08-03" })).toEqual({ sessions: 23, off: 25, membersCreated: 0, skipped: 12, live: false });
    expect(await offByReason(db, "2026-08")).toEqual({
      [campaign]: ["2026-08-14", "2026-08-15", "2026-08-16", "2026-08-21", "2026-08-22"],
      [convention]: ["2026-08-25", "2026-08-28", "2026-08-29", "2026-08-30"],
    });
  });
});

describe("importing a Word schedule", () => {
  /** A table cell the way Word writes a hand-typed one: names split over runs, pushed down by breaks or spaces. */
  const cell = (xml: string, extra = "") => `<w:tc><w:tcPr>${extra}</w:tcPr><w:p>${xml}</w:p></w:tc>`;
  const run = (text: string) => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`;
  const br = "<w:r><w:br/></w:r>";
  const docx = async () => {
    const JSZip = (await import("jszip")).default;
    const row = (cells: string[]) => `<w:tr>${cells.join("")}</w:tr>`;
    const table = [
      row([cell(run("POLICE STATION - (Tuesday, Friday)"), '<w:gridSpan w:val="3"/><w:shd w:val="clear" w:color="auto" w:fill="B3E5A1"/>')]),
      row([cell(""), cell(run("Tuesday")), cell(run("FRIDAY"))]),
      row([cell(run("WEEK")), cell(run("4:00 – 6:00pm")), cell(run("6:00 – 8:00 AM"))]),
      row([cell(run("Week 1")), cell(run("Asantewaa ") + run("Bittermann") + br + run("Julia Eshun")), cell(run("Davida Adusei") + run("Comfort Owusua"))]),
      row([cell(run("Week 2")), cell(run("Abigail Boakye") + run(".          ") + run(" Bernice Sakyi")), cell(run("Comfort Owusua") + br + run("Lydia Mensah"))]),
    ].join("");
    const xml = `<?xml version="1.0"?><w:document xmlns:w="x"><w:body><w:p>${run("WESTLANDS ENGLISH CONGREGATION")}</w:p><w:p>${run("PUBLIC WITNESSING SCHEDULE – NOVEMBER")}</w:p><w:tbl>${table}</w:tbl></w:body></w:document>`;
    const zip = new JSZip();
    zip.file("word/document.xml", xml);
    return zip.generateAsync({ type: "arraybuffer" });
  };

  it("reads Word tables, separating names by breaks, padding spaces, or by who is known", async () => {
    const { readDocxGrid } = await import("@/lib/import/docx-grid");
    const { db, userId } = await seeded();
    const tables = parseSheet(await readDocxGrid(await docx()));
    expect(tables).toHaveLength(1);
    expect(tables[0]).toMatchObject({ title: "POLICE STATION - (Tuesday, Friday)", color: "#B3E5A1" });
    const preview = await previewImport(db, userId, { filename: "nov.docx", month: "2026-10", tables });
    expect(preview.tables[0].weeks.map((w) => w.cells)).toEqual([
      [["Asantewaa Bittermann", "Julia Eshun"], ["Davida Adusei", "Comfort Owusua"]],
      [["Abigail Boakye", "Bernice Sakyi"], ["Comfort Owusua", "Lydia Mensah"]],
    ]);
    expect(preview.names.every((n) => n.match)).toBe(true);
    expect(preview.tables[0].columns.every((c) => c.slotId)).toBe(true);
    const result = await commitImport(db, userId, accept(preview));
    expect(result).toEqual({ sessions: 4, off: 0, membersCreated: 0, skipped: 0, live: false });
  });
});
