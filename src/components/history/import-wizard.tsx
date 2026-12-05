"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, CalendarOff, CircleAlert, FileSpreadsheet, LoaderCircle, PlayCircle, Upload } from "lucide-react";

import { commitImportAction, previewImportAction } from "@/app/(app)/history/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import type { CommitInput, ImportPreview } from "@/db/mutations/import";
import { monthLabel } from "@/lib/dates/calendar";
import { dateInWeek, weekSpanLabel } from "@/lib/dates/weeks";
import { cn } from "@/lib/utils";

type Choice = CommitInput["names"][string] | null;

const toValue = (c: Choice) =>
  !c ? "" : "memberId" in c ? `m:${c.memberId}` : "coupleId" in c ? `c:${c.coupleId}` : "create" in c ? `new:${c.create.title}` : "off" in c ? "off" : "skip";
const fromValue = (v: string): Choice =>
  v.startsWith("m:")
    ? { memberId: v.slice(2) }
    : v.startsWith("c:")
      ? { coupleId: v.slice(2) }
      : v === "new:Bro" || v === "new:Sis"
        ? { create: { title: v.slice(4) as "Bro" | "Sis" } }
        : v === "skip"
          ? { skip: true }
          : v === "off"
            ? { off: true }
            : null;

/**
 * A week row as the review draws it: each session its own cell, except that
 * neighbouring sessions blocked for the same reason are one run — one merged
 * cell, as the sheet wrote "Circuit Assembly" once across the week.
 */
function runsOf(week: ImportPreview["tables"][number]["weeks"][number]): { from: number; to: number; off: string | null }[] {
  const runs: { from: number; to: number; off: string | null }[] = [];
  week.cells.forEach((_, c) => {
    const off = week.off?.[c] ?? null;
    const last = runs.at(-1);
    if (off && last?.off === off && last.to === c - 1) last.to = c;
    else runs.push({ from: c, to: c, off });
  });
  return runs;
}

const ACCEPT = [
  ".xlsx",
  ".docx",
  ".pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/pdf",
].join(",");

/**
 * Uploading a schedule made outside the app (§9) — Excel, Word or PDF.
 * Choose the month and drop the file in; it is read straight away. Then
 * review — which location each table is, which slot each column is, and who
 * each name is — and choose whether it becomes the live schedule, before
 * anything is saved.
 */
export function ImportWizard({ defaultMonth, currentMonth, backHref = "/history" }: { defaultMonth: string; currentMonth: string; backHref?: string }) {
  const router = useRouter();
  const [month, setMonth] = React.useState(defaultMonth);
  const [preview, setPreview] = React.useState<ImportPreview | null>(null);
  const [pending, setPending] = React.useState(false);
  const [reading, setReading] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const [tables, setTables] = React.useState<{ index: number; locationId: string | null; slotIds: (string | null)[] }[]>([]);
  const [names, setNames] = React.useState<Record<string, Choice>>({});
  const [replace, setReplace] = React.useState(false);
  const [useInApp, setUseInApp] = React.useState(true);
  const [weekOne, setWeekOne] = React.useState<string | null>(null);
  const fileInput = React.useRef<HTMLInputElement>(null);

  const read = async (file: File) => {
    if (!month) return void toast.error("Choose which month the file is for first.");
    const form = new FormData();
    form.set("month", month);
    form.set("file", file);
    setReading(file.name);
    const result = await previewImportAction(form).catch(() => null);
    setReading(null);
    // Let the same file be chosen again after fixing it.
    if (fileInput.current) fileInput.current.value = "";
    if (!result?.ok) return void toast.error(result?.error ?? "That file couldn't be read.");
    const p = result.preview;
    setPreview(p);
    setReplace(false);
    setUseInApp(p.month >= currentMonth);
    setWeekOne(p.weekOne?.suggested ?? null);
    setTables(p.tables.map((t) => ({ index: t.index, locationId: t.locationId, slotIds: t.columns.map((c) => c.slotId) })));
    setNames(Object.fromEntries(p.names.map((n) => [n.raw, n.match ? (n.match.kind === "member" ? { memberId: n.match.id } : { coupleId: n.match.id }) : null])));
  };

  const unresolved = Object.values(names).filter((c) => c === null).length;

  const commit = async () => {
    if (!preview) return;
    setPending(true);
    const result = await commitImportAction({
      batchId: preview.batchId,
      month: preview.month,
      tables,
      names: Object.fromEntries(Object.entries(names).filter((e): e is [string, NonNullable<Choice>] => e[1] !== null)),
      replaceAppPairs: replace,
      useInApp: preview.month >= currentMonth && useInApp,
      weekOne: weekOne ?? undefined,
    }).catch(() => null);
    setPending(false);
    if (!result?.ok) return void toast.error(result?.error ?? "The upload didn't go through. Nothing was changed.");
    toast.success(result.live ? `${monthLabel(preview.month)} is now the schedule` : `${monthLabel(preview.month)} imported`, {
      description: `${result.sessions} sessions${result.off ? `, ${result.off} off` : ""}${result.membersCreated ? `, ${result.membersCreated} new members` : ""}${result.skipped ? `, ${result.skipped} cells left out` : ""}.`,
    });
    router.push(`/schedule/${preview.month}`);
  };

  if (!preview) {
    return (
      <div className="rise grid max-w-xl gap-4 rounded-2xl border border-border bg-card p-5 shadow-card">
        <div className="grid gap-1.5">
          <Label htmlFor="imp-month">Which month is it for?</Label>
          <Input id="imp-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} required className="w-48" disabled={reading !== null} />
        </div>

        <label
          htmlFor="imp-file"
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files[0];
            if (file && !reading) void read(file);
          }}
          aria-busy={reading !== null}
          className={cn(
            "grid place-items-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-10 text-center transition-colors duration-150",
            "has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
            reading ? "cursor-progress border-primary/50 bg-accent/30" : dragging ? "cursor-copy border-primary bg-accent/50" : "cursor-pointer border-border hover:border-primary/60 hover:bg-muted/50"
          )}
        >
          {reading ? <LoaderCircle className="mb-1 size-6 animate-spin text-primary" /> : <Upload className="mb-1 size-6 text-primary" />}
          <span className="text-[0.9375rem] font-medium">{reading ? `Reading ${reading}…` : dragging ? "Drop it here" : "Drop the schedule here, or click to choose it"}</span>
          <span className="text-[0.8125rem] text-muted-foreground">Excel (.xlsx), Word (.docx) or PDF</span>
          <input
            ref={fileInput}
            id="imp-file"
            type="file"
            accept={ACCEPT}
            className="sr-only"
            disabled={reading !== null}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void read(file);
            }}
          />
        </label>

        <p className="text-[0.75rem] text-muted-foreground">
          Laid out like the printed sheet: a title row per location, a day row, a time row starting with WEEK, then Week 1, Week 2… with two names per cell. A PDF must be
          saved from Excel, Word or this app — a scan or photo has no text to read.
        </p>
        <Link href={backHref} className="justify-self-start text-[0.8125rem] text-muted-foreground hover:text-foreground">
          Cancel
        </Link>
      </div>
    );
  }

  const memberName = new Map(preview.members.map((m) => [m.id, m.name]));
  // The blocks the sheet holds, by reason: "Circuit Assembly · Police Station week 1 (7); …".
  const blocks = (() => {
    const found = new Map<string, Map<string, number>>();
    preview.tables.forEach((t, ti) => {
      if (!tables[ti]?.locationId) return;
      const place = preview.locations.find((l) => l.id === tables[ti].locationId)?.name ?? t.title;
      for (const w of t.weeks) {
        w.off?.forEach((reason, c) => {
          if (!reason || !tables[ti].slotIds[c]) return;
          const where = found.get(reason) ?? new Map<string, number>();
          const key = `${place}, week ${w.week}`;
          where.set(key, (where.get(key) ?? 0) + 1);
          found.set(reason, where);
        });
      }
    });
    return [...found].map(([reason, where]) => ({ reason, where: [...where].map(([key, n]) => `${key} (${n} ${n === 1 ? "session" : "sessions"})`) }));
  })();
  const unknown = new Set(Object.entries(names).filter(([, c]) => c === null).map(([raw]) => raw));

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="rise flex flex-wrap items-center gap-3">
        <FileSpreadsheet className="size-5 text-primary" />
        <p className="text-[0.9375rem]">
          <span className="font-semibold">{preview.filename}</span> as {monthLabel(preview.month)}
        </p>
        <Button variant="ghost" size="sm" onClick={() => setPreview(null)}>
          Choose another file
        </Button>
      </div>

      {preview.appPairs > 0 ? (
        <label
          htmlFor="imp-replace"
          className={cn(
            "rise flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 text-[0.8125rem]",
            replace ? "border-warning-border bg-warning text-warning-foreground" : "border-danger-border bg-danger text-danger-foreground"
          )}
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          <span className="grow">
            <span className="block font-semibold">
              {monthLabel(preview.month)} already has {preview.appPairs} {preview.appPairs === 1 ? "pair" : "pairs"} made in the app.
            </span>
            Uploading replaces all of them with this file, including changes made by hand and any open can&apos;t-make-it requests.
          </span>
          <span className="flex shrink-0 items-center gap-2 font-medium">
            Replace them
            <Switch id="imp-replace" checked={replace} onCheckedChange={setReplace} />
          </span>
        </label>
      ) : null}

      {preview.weekOne ? (
        <section className="rise grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5" aria-labelledby="imp-weeks">
          <div className="flex gap-3">
            <CalendarDays className="mt-0.5 size-4 shrink-0 text-primary" />
            <div className="grid gap-0.5">
              <h2 id="imp-weeks" className="text-[0.875rem] font-semibold">
                Which dates is Week 1?
              </h2>
              <p className="text-[0.8125rem] text-muted-foreground">
                The file has {preview.weekOne.weeks} weeks, but {monthLabel(preview.month)} has {preview.weekOne.ruleWeeks} by your week rule, so the dates can&apos;t be
                worked out for you. Choose the week the file starts on.
              </p>
            </div>
          </div>
          <div role="radiogroup" aria-labelledby="imp-weeks" className="grid gap-2 sm:grid-cols-2">
            {preview.weekOne.options.map((o) => {
              const on = weekOne === o.start;
              return (
                <label
                  key={o.start}
                  className={cn(
                    "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-[0.8125rem] transition-colors duration-150",
                    "has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40",
                    on ? "border-primary bg-accent/40" : "border-border hover:bg-muted/50"
                  )}
                >
                  <input type="radio" name="imp-week-one" value={o.start} checked={on} onChange={() => setWeekOne(o.start)} className="mt-0.5 accent-primary" />
                  <span className="grid gap-0.5">
                    <span className="font-medium">
                      Week 1 is {o.first}
                      {o.start === preview.weekOne?.suggested ? <span className="ml-1.5 font-normal text-muted-foreground">(suggested)</span> : null}
                    </span>
                    <span className="text-muted-foreground">
                      Week {preview.weekOne?.weeks} is {o.last}.{" "}
                      {o.outside === 0
                        ? "Every filled cell is in the month."
                        : `${o.outside} filled ${o.outside === 1 ? "cell falls" : "cells fall"} in ${o.outsideIn.join(" and ")} and won't be saved.`}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </section>
      ) : null}

      {preview.tables.map((t, ti) => {
        const choice = tables[ti];
        const location = preview.locations.find((l) => l.id === choice.locationId);
        return (
          <section key={t.index} className="rise min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-card" aria-label={t.title}>
            <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
              <span className="h-6 w-1.5 rounded-full" style={{ backgroundColor: t.color ?? "var(--muted)" }} aria-hidden />
              <span className="grow text-[0.875rem] font-semibold">{t.title || "Untitled table"}</span>
              <Label htmlFor={`loc-${ti}`} className="sr-only">
                Location
              </Label>
              <NativeSelect
                id={`loc-${ti}`}
                value={choice.locationId ?? ""}
                onChange={(e) => setTables(tables.map((x, k) => (k === ti ? { ...x, locationId: e.target.value || null, slotIds: x.slotIds.map(() => null) } : x)))}
                className="w-64"
              >
                <option value="">Don&apos;t import this table</option>
                {preview.locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </NativeSelect>
            </header>
            {choice.locationId ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[0.8125rem]">
                  <thead>
                    <tr className="align-top">
                      <th className="w-20 px-3 py-2 text-[0.75rem] font-medium text-muted-foreground">Week</th>
                      {t.columns.map((col, c) => (
                        <th key={c} className="min-w-40 px-2 py-2 font-normal">
                          <span className="block text-[0.75rem] text-muted-foreground">
                            {col.day} · {col.time}
                          </span>
                          <NativeSelect
                            aria-label={`Slot for ${col.day} ${col.time}`}
                            value={choice.slotIds[c] ?? ""}
                            onChange={(e) => setTables(tables.map((x, k) => (k === ti ? { ...x, slotIds: x.slotIds.map((s, j) => (j === c ? e.target.value || null : s)) } : x)))}
                            className={cn("mt-1 h-8 text-[0.75rem]", !choice.slotIds[c] && "border-warning-border")}
                          >
                            <option value="">Leave out</option>
                            {location?.slots.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.label}
                              </option>
                            ))}
                          </NativeSelect>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {t.weeks.map((w) => (
                      <tr key={w.week} className="border-t border-border/70 align-top">
                        <th className="px-3 py-2 font-medium">
                          Week {w.week}
                          {weekOne ? <span className="block text-[0.6875rem] font-normal whitespace-nowrap text-muted-foreground">{weekSpanLabel(dateInWeek(weekOne, w.week, "MON"))}</span> : null}
                        </th>
                        {runsOf(w).map(({ from, to, off }) => {
                          const leftOut = choice.slotIds.slice(from, to + 1).every((s) => !s);
                          if (off) {
                            // A block over several sessions reads as one merged cell, as on the sheet.
                            return (
                              <td key={from} colSpan={to - from + 1} className={cn("px-2 py-2", leftOut && "opacity-40")}>
                                <span className="block rounded-lg bg-muted px-2 py-1.5 text-center text-[0.75rem] text-muted-foreground">
                                  <span className="italic">No session</span>
                                  <span className="block font-medium text-foreground">{off}</span>
                                  {to > from ? <span className="block text-[0.6875rem]">{to - from + 1} sessions</span> : null}
                                </span>
                              </td>
                            );
                          }
                          const cell = w.cells[from];
                          return (
                            <td key={from} className={cn("px-2 py-2", leftOut && "opacity-40")}>
                              {cell.length === 0 ? <span className="text-muted-foreground/60">—</span> : null}
                              {cell.map((n) => (
                                <span key={n} className={cn("block", unknown.has(n) && "rounded bg-warning px-1 text-warning-foreground")}>
                                  {n}
                                </span>
                              ))}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </section>
        );
      })}

      <section className="rise grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5" aria-labelledby="names">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="names" className="font-display text-base font-semibold">
            Names
          </h2>
          {unresolved ? <Badge variant="warning">{unresolved} to check</Badge> : <Badge variant="positive">All matched</Badge>}
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {Object.entries(names)
            .sort((a, b) => Number(a[1] !== null) - Number(b[1] !== null) || a[0].localeCompare(b[0]))
            .map(([raw, choice]) => (
              <li key={raw} className={cn("grid gap-1 rounded-xl border p-2.5", choice === null ? "border-warning-border bg-warning/40" : "border-border")}>
                <span className="text-[0.8125rem] font-medium">{raw}</span>
                <NativeSelect aria-label={`Who is ${raw}`} value={toValue(choice)} onChange={(e) => setNames({ ...names, [raw]: fromValue(e.target.value) })} className="h-9 text-[0.8125rem]">
                  <option value="">Choose…</option>
                  <optgroup label="Add as a new member">
                    <option value="new:Bro">New: Bro {raw}</option>
                    <option value="new:Sis">New: Sis {raw}</option>
                  </optgroup>
                  <option value="skip">Leave this name out</option>
                  <option value="off">No session: it&apos;s a block, not a name</option>
                  <optgroup label="Couples">
                    {preview.couples.map((c) => (
                      <option key={c.id} value={`c:${c.id}`}>
                        {c.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Members">
                    {preview.members.map((m) => (
                      <option key={m.id} value={`m:${m.id}`}>
                        {m.name}
                      </option>
                    ))}
                  </optgroup>
                </NativeSelect>
                {choice && "memberId" in choice && memberName.get(choice.memberId)?.replace(/^(Bro|Sis) /, "") !== raw ? (
                  <span className="text-[0.6875rem] text-muted-foreground">Read as {memberName.get(choice.memberId)}</span>
                ) : null}
              </li>
            ))}
        </ul>
      </section>

      {blocks.length > 0 ? (
        <section className="rise flex gap-3 rounded-2xl border border-border bg-card p-4 shadow-card" aria-label="Sessions off">
          <CalendarOff className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="text-[0.8125rem]">
            <p className="font-medium">These sessions are off, as on the sheet. They&apos;ll show on the calendar and the printout with the reason.</p>
            <ul className="mt-1 grid gap-0.5 text-muted-foreground">
              {blocks.map((b) => (
                <li key={b.reason}>
                  <span className="font-medium text-foreground">{b.reason}</span> · {b.where.join("; ")}
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {preview.month >= currentMonth ? (
        <label htmlFor="imp-live" className="rise flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
          <PlayCircle className="mt-0.5 size-4 shrink-0 text-primary" />
          <span className="grow">
            <span className="block text-[0.875rem] font-medium">Make it {monthLabel(preview.month)}&apos;s schedule</span>
            <span className="block text-[0.8125rem] text-muted-foreground">
              {useInApp
                ? "Published straight away: members see their sessions on their links, the messages use it, and you can still swap people by hand."
                : "Kept as history only, for avoiding repeat pairs. You can make it the schedule later from the Schedule page."}
            </span>
          </span>
          <Switch id="imp-live" checked={useInApp} onCheckedChange={setUseInApp} />
        </label>
      ) : (
        <p className="rise text-[0.8125rem] text-muted-foreground">{monthLabel(preview.month)} is over, so it&apos;s kept as it was served. It counts as history for avoiding repeat pairs.</p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void commit()} disabled={pending || unresolved > 0 || (preview.appPairs > 0 && !replace)}>
          {pending ? <LoaderCircle className="animate-spin" /> : <Upload />}
          {preview.month >= currentMonth && useInApp ? `Use it for ${monthLabel(preview.month)}` : `Import ${monthLabel(preview.month)}`}
        </Button>
        <Link href={backHref} className="text-[0.8125rem] text-muted-foreground hover:text-foreground">
          Cancel
        </Link>
        {unresolved > 0 ? (
          <span className="text-[0.8125rem] text-muted-foreground">Match or leave out every name first.</span>
        ) : preview.appPairs > 0 && !replace ? (
          <span className="text-[0.8125rem] text-muted-foreground">Turn on “Replace them” above to upload over the pairs made in the app.</span>
        ) : null}
      </div>
    </div>
  );
}
