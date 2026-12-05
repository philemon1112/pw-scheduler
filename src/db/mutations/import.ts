import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";

import { monthOf, WEEKDAY_NAMES } from "@/lib/dates/calendar";
import { formatTimeRange } from "@/lib/dates/time";
import { calendarWeeks, dateInWeek, weekCount, weekOneOptions, weekSpanLabel, type WeekRule } from "@/lib/dates/weeks";
import { cleanName, joinWrappedNames, matchName, nameIndex, nameKey, splitKnownNames, splitName } from "@/lib/import/names";
import { dateRows, startFrom, weekdayFrom, type ParsedTable } from "@/lib/import/sheet-parse";

import { audit } from "../audit";
import { readSettings } from "../scheduler-input";
import { assignments, couples, importBatches, locations, members, schedules, sessions, slots } from "../schema";
import type { AnyDb } from "../types";

/** A refusal with a message for the person importing. */
export class ImportError extends Error {}

export type NameMatch = { kind: "member"; id: string } | { kind: "couple"; id: string } | null;

export interface ImportPreview {
  batchId: string;
  month: string;
  filename: string;
  tables: {
    index: number;
    title: string;
    color: string | null;
    locationId: string | null;
    columns: { day: string; time: string; slotId: string | null }[];
    /** `off[c]`: that session was blocked on the sheet, and why. */
    weeks: { week: number; cells: string[][]; off?: (string | null)[] }[];
  }[];
  names: { raw: string; match: NameMatch }[];
  locations: { id: string; name: string; slots: { id: string; label: string }[] }[];
  members: { id: string; name: string }[];
  couples: { id: string; label: string }[];
  /**
   * Pairs made in the app (generated or set by hand) that this upload would
   * replace. The commit refuses to replace them unless asked to in so many words.
   */
  appPairs: number;
  /** Set when the sheet has more weeks than the month has: which week is Week 1 is a choice. */
  weekOne: WeekOnePlan | null;
}

export interface WeekOnePlan {
  /** Weeks on the sheet, and in the month by the week rule. */
  weeks: number;
  ruleWeeks: number;
  /** The Monday suggested as Week 1's. */
  suggested: string;
  options: {
    /** Week 1's Monday. */
    start: string;
    /** "27 Jul – 2 Aug" */
    first: string;
    /** The sheet's last week, "24 – 30 Aug". */
    last: string;
    /** Filled cells (pairs or blocks) whose date falls outside the month, which aren't saved. */
    outside: number;
    /** The months those dates are in: "July". */
    outsideIn: string[];
  }[];
}

const monthName = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });

/**
 * A sheet with more weeks than its month has by the week rule — five weeks for
 * an August the rule gives four — can't be dated by the rule: Week 1 might be
 * the week of 27 July or of 3 August. The person uploading chooses. Each choice
 * counts the filled cells it would put outside the month (those aren't saved);
 * the suggestion leaves out fewest, and on a tie it is the rule's own Week 1.
 */
export function planWeekOne(month: string, tables: ParsedTable[], rule: WeekRule): WeekOnePlan | null {
  const weeks = Math.max(0, ...tables.flatMap((t) => t.weeks.map((w) => w.week)));
  const ruleWeeks = weekCount(month, rule);
  if (weeks <= ruleWeeks) return null;
  const starts = weekOneOptions(month, weeks);
  if (starts.length === 0) return null;

  const options = starts.map((start) => {
    const away = new Set<string>();
    let outside = 0;
    for (const table of tables) {
      const days = table.columns.map((col) => weekdayFrom(col.day));
      for (const week of table.weeks) {
        week.cells.forEach((names, c) => {
          const weekday = days[c];
          if (!weekday || (names.length === 0 && !week.off?.[c])) return;
          const date = dateInWeek(start, week.week, weekday);
          if (monthOf(date) === month) return;
          outside += 1;
          away.add(monthOf(date));
        });
      }
    }
    return { start, first: weekSpanLabel(start), last: weekSpanLabel(dateInWeek(start, weeks, "MON")), outside, outsideIn: [...away].sort().map(monthName) };
  });
  const ruleStart = calendarWeeks(month)[0]?.start;
  const suggested = [...options].sort((a, b) => a.outside - b.outside || Number(b.start === ruleStart) - Number(a.start === ruleStart) || a.start.localeCompare(b.start))[0].start;
  return { weeks, ruleWeeks, suggested, options };
}

const tokens = (text: string) =>
  new Set(
    text
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !["THE", "AND", "NEAR", "OFFICE", "TUESDAY", "FRIDAY", "SATURDAY", "SUNDAY", "MONDAY", "WEDNESDAY", "THURSDAY"].includes(t))
  );

async function catalogue(tx: AnyDb) {
  const [places, times, people, pairs] = await Promise.all([
    tx.select().from(locations),
    tx.select().from(slots),
    tx.select({ id: members.id, displayName: members.displayName, aliases: members.aliases, title: members.title }).from(members),
    tx.select({ id: couples.id, label: couples.displayLabel, a: couples.memberAId, b: couples.memberBId }).from(couples),
  ]);
  return { places, times, people, pairs };
}

/**
 * Step 1 (§9): reads what the parser found, stores it in `import_batches`,
 * and suggests which location each table is, which slot each column is and
 * who each name is. Nothing is imported yet.
 */
export async function previewImport(tx: AnyDb, userId: string, input: { filename: string; month: string; tables: ParsedTable[] }): Promise<ImportPreview> {
  if (input.tables.length === 0) throw new ImportError("No schedule found in that file. It needs a row starting with “WEEK”, like the printed sheet.");
  const { places, times, people, pairs } = await catalogue(tx);
  const index = nameIndex(people);
  const coupleLabels = new Set(pairs.map((c) => c.label.toLowerCase()));
  const known = (name: string) => index.has(nameKey(name)) || coupleLabels.has(name.toLowerCase());
  // A name wrapped onto two lines is joined back up, and names typed together
  // without a break are split where both halves are known people; what is
  // stored is what the review shows.
  const parsed: ParsedTable[] = input.tables.map((t) => ({
    ...t,
    weeks: t.weeks.map((w) => ({ ...w, cells: w.cells.map((cell) => joinWrappedNames(cell, known).flatMap((n) => splitKnownNames(n, known))) })),
  }));

  const tables = parsed.map((table, i) => {
    const words = tokens(table.title);
    const scored = places
      .map((p) => {
        const exact = [p.pdfTitle, p.name, p.messageName].some((t) => t.trim().toUpperCase() === table.title.toUpperCase());
        const overlap = [...tokens(`${p.pdfTitle} ${p.name} ${p.messageName} ${p.key}`)].filter((t) => words.has(t)).length;
        return { id: p.id, score: exact ? 100 : overlap };
      })
      .sort((a, b) => b.score - a.score);
    const locationId = scored[0]?.score > 0 ? scored[0].id : null;
    const mine = times.filter((s) => s.locationId === locationId);
    return {
      index: i,
      title: table.title,
      color: table.color,
      locationId,
      columns: table.columns.map((col) => {
        const weekday = weekdayFrom(col.day);
        const start = startFrom(col.time);
        const slot =
          mine.find((s) => s.weekday === weekday && s.startTime.slice(0, 5) === start) ??
          mine.find((s) => s.weekday === weekday && s.pdfTimeLabel.replace(/\s/g, "").toLowerCase() === col.time.replace(/\s/g, "").toLowerCase());
        return { day: col.day, time: col.time, slotId: slot?.id ?? null };
      }),
      weeks: table.weeks,
    };
  });

  const raws = [...new Set(parsed.flatMap((t) => t.weeks.flatMap((w) => w.cells.flat())))];
  const names = raws.map((raw): { raw: string; match: NameMatch } => {
    const couple = pairs.find((c) => c.label.toLowerCase() === cleanName(raw).toLowerCase());
    if (couple) return { raw, match: { kind: "couple", id: couple.id } };
    const member = matchName(index, raw);
    return { raw, match: member ? { kind: "member", id: member.id } : null };
  });

  const [existing] = await tx.select({ id: schedules.id }).from(schedules).where(eq(schedules.month, input.month)).limit(1);
  const appPairs = existing ? await countAppPairs(tx, existing.id) : 0;

  const weekOne = planWeekOne(input.month, parsed, (await readSettings(tx)).weekRule);

  const [batch] = await tx.insert(importBatches).values({ sourceFilename: input.filename, month: input.month, raw: { tables: parsed }, createdBy: userId }).returning({ id: importBatches.id });

  return {
    batchId: batch.id,
    month: input.month,
    filename: input.filename,
    tables,
    names: names.sort((a, b) => Number(a.match !== null) - Number(b.match !== null) || a.raw.localeCompare(b.raw)),
    locations: places
      .filter((p) => !p.archivedAt)
      .map((p) => ({
        id: p.id,
        name: p.name,
        slots: times.filter((s) => s.locationId === p.id).map((s) => ({ id: s.id, label: `${WEEKDAY_NAMES[s.weekday].slice(0, 3)} ${formatTimeRange(s.startTime, s.endTime)}` })),
      })),
    members: people.map((p) => ({ id: p.id, name: `${p.title} ${p.displayName}` })).sort((a, b) => a.name.localeCompare(b.name)),
    couples: pairs.map((c) => ({ id: c.id, label: c.label })),
    appPairs,
    weekOne,
  };
}

/** Pairs in a month that were made in the app rather than read from a file. */
async function countAppPairs(tx: AnyDb, scheduleId: string): Promise<number> {
  const [own] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(assignments)
    .innerJoin(sessions, eq(sessions.id, assignments.sessionId))
    .where(and(eq(sessions.scheduleId, scheduleId), ne(assignments.source, "imported")));
  return own.n;
}

const Uuid = z.string().uuid();

export const CommitInput = z.object({
  batchId: Uuid,
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  tables: z.array(z.object({ index: z.number().int().min(0), locationId: Uuid.nullable(), slotIds: z.array(Uuid.nullable()) })).max(20),
  names: z.record(
    z.string().max(200),
    z.union([
      z.object({ memberId: Uuid }),
      z.object({ coupleId: Uuid }),
      z.object({ create: z.object({ title: z.enum(["Bro", "Sis"]) }) }),
      z.object({ skip: z.literal(true) }),
      // Not a name: a block the sheet wrote in a cell ("Kumasi trip"). That session is off.
      z.object({ off: z.literal(true) }),
    ])
  ),
  /** Replace pairs made in the app for this month. Without it, such a month is refused. */
  replaceAppPairs: z.boolean().optional(),
  /** Make the month the live, published schedule (a month that isn't over only). */
  useInApp: z.boolean().optional(),
  /** Week 1's Monday, for a sheet with more weeks than the month (see `planWeekOne`). */
  weekOne: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
export type CommitInput = z.infer<typeof CommitInput>;

/**
 * Step 2: imports the month — its pairs saved with `source = imported`, so it
 * becomes pair history (§9). The sheet is re-read from the stored batch, not
 * from the browser. An earlier import of the same month is replaced; pairs
 * made in the app are replaced only with `replaceAppPairs`.
 *
 * With `useInApp`, a month that isn't over becomes the live, published
 * schedule straight away (what "Use this month in the app" does, D32);
 * otherwise it is kept as served, archived.
 */
export async function commitImport(tx: AnyDb, userId: string, input: CommitInput, currentMonth = "0000-00") {
  const [batch] = await tx.select().from(importBatches).where(eq(importBatches.id, input.batchId)).limit(1);
  if (!batch) throw new ImportError("That upload has expired. Choose the file again.");
  const parsed = (batch.raw as { tables: ParsedTable[] }).tables ?? [];
  const settingsRow = await readSettings(tx);
  const { times, people, pairs } = await catalogue(tx);
  const slotById = new Map(times.map((s) => [s.id, s]));
  const known = new Set(people.map((p) => nameKey(p.displayName)));

  // New people first.
  const resolved = new Map<string, string[]>();
  let created = 0;
  for (const [raw, choice] of Object.entries(input.names)) {
    if ("memberId" in choice) resolved.set(raw, [choice.memberId]);
    else if ("coupleId" in choice) {
      const couple = pairs.find((c) => c.id === choice.coupleId);
      if (couple) resolved.set(raw, [couple.a, couple.b]);
    } else if ("create" in choice) {
      const name = cleanName(raw);
      if (known.has(nameKey(name))) throw new ImportError(`${name} is already in the members list. Choose them instead of adding them again.`);
      const { firstName, lastName } = splitName(name);
      const [row] = await tx
        .insert(members)
        .values({ title: choice.create.title, titleConfirmed: true, gender: choice.create.title === "Bro" ? "M" : "F", firstName, lastName, displayName: name })
        .returning({ id: members.id });
      known.add(nameKey(name));
      resolved.set(raw, [row.id]);
      created += 1;
    }
  }

  const offNames = new Set(Object.entries(input.names).flatMap(([raw, choice]) => ("off" in choice ? [raw] : [])));

  /** A session to save: its pair, or `off` with the reason it was blocked. */
  type Row = { slotId: string; weekday: (typeof times)[number]["weekday"]; week: number; memberIds: string[]; off: string | null };
  const rows: Row[] = [];
  let skipped = 0;
  for (const choice of input.tables) {
    const table = parsed[choice.index];
    if (!table || !choice.locationId) continue;
    for (const week of table.weeks) {
      week.cells.forEach((names, c) => {
        const slotId = choice.slotIds[c];
        const slot = slotId ? slotById.get(slotId) : undefined;
        const off = week.off?.[c] ?? names.find((n) => offNames.has(n)) ?? null;
        if (!slot || slot.locationId !== choice.locationId) return void ((names.length || off) && (skipped += 1));
        if (off) return void rows.push({ slotId: slot.id, weekday: slot.weekday, week: week.week, memberIds: [], off });
        const ids = [...new Set(names.flatMap((n) => resolved.get(n) ?? []))].slice(0, 2);
        if (ids.length === 0) return void (names.length && (skipped += 1));
        rows.push({ slotId: slot.id, weekday: slot.weekday, week: week.week, memberIds: ids, off: null });
      });
    }
  }
  if (rows.length === 0) throw new ImportError("Nothing to import: match at least one table to a location and its columns to slots.");

  const live = Boolean(input.useInApp) && input.month >= currentMonth;
  const status = live ? ("published" as const) : ("archived" as const);
  const notes = `Imported from ${batch.sourceFilename}`;
  const [existing] = await tx.select().from(schedules).where(eq(schedules.month, input.month)).limit(1);
  let scheduleId: string;
  let replaced = 0;
  if (existing) {
    replaced = await countAppPairs(tx, existing.id);
    if (replaced > 0 && !input.replaceAppPairs) throw new ImportError("That month has pairs made in the app. Tick “Replace them” to upload over them.");
    // Sessions take their pairs and any open can't-make-it requests with them.
    await tx.delete(sessions).where(eq(sessions.scheduleId, existing.id));
    await tx.update(schedules).set({ status, notes, publishedAt: live ? sql`now()` : existing.publishedAt, updatedAt: sql`now()` }).where(eq(schedules.id, existing.id));
    scheduleId = existing.id;
  } else {
    const [row] = await tx.insert(schedules).values({ month: input.month, status, notes, publishedAt: live ? sql`now()` : null }).returning({ id: schedules.id });
    scheduleId = row.id;
  }

  const coupleOf = (ids: string[]) => {
    if (ids.length !== 2) return null;
    const [lo, hi] = [...ids].sort();
    return pairs.find((c) => [c.a, c.b].sort().join() === [lo, hi].join())?.id ?? null;
  };
  const seen = new Set<string>();
  let imported = 0;
  let blocked = 0;
  const plan = planWeekOne(input.month, parsed, settingsRow.weekRule);
  const weekOne = plan ? (plan.options.find((o) => o.start === input.weekOne)?.start ?? plan.suggested) : undefined;
  for (const row of dateRows(input.month, rows, settingsRow.weekRule, weekOne)) {
    if (!row.date || seen.has(`${row.slotId}@${row.date}`)) {
      skipped += 1;
      continue;
    }
    seen.add(`${row.slotId}@${row.date}`);
    const slot = slotById.get(row.slotId)!;
    // A blocked session is kept, off, with its reason — so the calendar, the sheet and the
    // messages show "Circuit Assembly" there rather than an empty slot to fill.
    const [session] = await tx
      .insert(sessions)
      .values({ scheduleId, slotId: slot.id, locationId: slot.locationId, date: row.date, startTime: slot.startTime, endTime: slot.endTime, weekIndex: row.week, isCancelled: row.off !== null, note: row.off })
      .returning({ id: sessions.id });
    if (row.off !== null) {
      blocked += 1;
      continue;
    }
    await tx.insert(assignments).values({ sessionId: session.id, memberIds: row.memberIds, coupleId: coupleOf(row.memberIds), source: "imported", status: "confirmed" });
    imported += 1;
  }

  await tx.update(importBatches).set({ month: input.month, updatedAt: sql`now()` }).where(eq(importBatches.id, batch.id));
  await audit(tx, { userId, action: "import", entity: "schedule", entityId: scheduleId, diff: { month: input.month, file: batch.sourceFilename, sessions: imported, off: blocked, membersCreated: created, skipped, replacedAppPairs: replaced, live } });
  return { sessions: imported, off: blocked, membersCreated: created, skipped, live };
}
