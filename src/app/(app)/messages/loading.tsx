"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Shimmer, SkeletonButton, SkeletonIconButton, SkeletonLine, SkeletonPage, widthAt } from "@/components/skeleton";
import { isMonth, monthLabel } from "@/lib/dates/calendar";
import { KIND_LABELS, type MessageKind } from "@/lib/messages/templates";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "weekend", label: "This weekend" },
  { key: "monthly", label: "Monthly previews" },
  { key: "wording", label: "Wording" },
] as const;

type Tab = (typeof TABS)[number]["key"];

const WORDING: MessageKind[] = ["weekend_group", "monthly_preview", "pair_reminder", "swap_offer"];

/**
 * Messages on its way. The tab is in the URL, so the tab bar is the real one
 * (still clickable) and the body below is the skeleton of that tab.
 */
export default function MessagesLoading() {
  const params = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab = TABS.some((t) => t.key === raw) ? (raw as Tab) : "weekend";
  const month = params.get("month");

  return (
    <SkeletonPage label={`messages, ${TABS.find((t) => t.key === tab)!.label.toLowerCase()}`}>
      <PageHeader title="Messages" description="Ready to send from your own WhatsApp. Nothing is sent automatically." />
      <nav aria-label="Messages" className="mb-5 flex w-full max-w-md gap-1 rounded-xl bg-muted p-1">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/messages?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "flex min-h-9 grow items-center justify-center rounded-lg px-2 text-[0.8125rem] font-medium transition-[background-color,box-shadow] duration-150 pointer-coarse:min-h-11",
              "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40",
              tab === t.key ? "bg-card shadow-card" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === "weekend" ? <WeekendSkeleton /> : tab === "monthly" ? <MonthlySkeleton month={month && isMonth(month) ? month : null} /> : <WordingSkeleton />}
    </SkeletonPage>
  );
}

function Lines({ widths, className }: { widths: string[]; className?: string }) {
  return (
    <span className={cn("grid gap-2", className)}>
      {widths.map((w, i) => (
        <SkeletonLine key={i} className={w} />
      ))}
    </span>
  );
}

function WeekendSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="grid min-w-0 content-start gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold tracking-tight">Group messages</h2>
            <SkeletonLine className="mt-1.5 w-56" />
          </div>
          <div className="flex items-center gap-1" aria-hidden>
            <SkeletonIconButton>
              <ChevronLeft />
            </SkeletonIconButton>
            <SkeletonIconButton>
              <ChevronRight />
            </SkeletonIconButton>
          </div>
        </div>

        {[0, 1].map((i) => (
          <section key={i} className="grid min-w-0 content-start gap-3 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
            <Shimmer className="h-4.5 w-40" />
            <span className="grid min-h-[22rem] content-start rounded-xl border border-input bg-background px-3.5 py-3">
              <Lines widths={["w-3/4", "w-1/2", "w-2/3", "w-0", "w-4/5", "w-3/5", "w-2/3", "w-0", "w-1/2", "w-3/4", "w-2/5"]} className="gap-3" />
            </span>
            <div className="flex flex-wrap gap-2">
              <SkeletonButton className="w-36" />
              <SkeletonButton className="w-24" />
            </div>
          </section>
        ))}
      </div>

      <section className="grid min-w-0 content-start gap-3 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
        <div>
          <h2 className="font-display text-base font-semibold tracking-tight">Pair by pair</h2>
          <p className="text-[0.8125rem] text-muted-foreground">A reminder for each partner, sent from your own WhatsApp.</p>
        </div>
        <ul className="grid gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} className="rounded-xl border border-border bg-background/60 p-3">
              <SkeletonLine className="w-36" />
              <SkeletonLine className={`mt-2 h-3 ${widthAt(i, ["w-56", "w-48", "w-60"])}`} />
              <div className="mt-3 flex flex-wrap gap-1.5">
                <SkeletonButton className="h-8 w-28" />
                <SkeletonButton className="h-8 w-24" />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function MonthlySkeleton({ month }: { month: string | null }) {
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1" aria-hidden>
          <SkeletonIconButton>
            <ChevronLeft />
          </SkeletonIconButton>
          <span className="flex min-w-36 justify-center font-display text-base font-semibold">{month ? monthLabel(month) : <Shimmer className="h-4.5 w-28" />}</span>
          <SkeletonIconButton>
            <ChevronRight />
          </SkeletonIconButton>
        </div>
        <SkeletonLine className="w-20" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <ul className="grid content-start gap-1 rounded-2xl border border-border bg-card p-2 shadow-card">
          {Array.from({ length: 9 }, (_, i) => (
            <li key={i} className="flex min-h-14 items-center gap-3 rounded-xl px-3 py-2">
              <span className="grid grow gap-1.5">
                <SkeletonLine className={widthAt(i)} />
                <SkeletonLine className="h-3 w-24" />
              </span>
              <Shimmer className="h-5 w-14 rounded-full" />
            </li>
          ))}
        </ul>
        <section className="hidden content-start gap-3 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5 lg:grid">
          <Shimmer className="h-4.5 w-44" />
          <span className="grid min-h-64 content-start rounded-xl border border-input bg-background px-3.5 py-3">
            <Lines widths={["w-2/3", "w-0", "w-3/4", "w-1/2", "w-3/5", "w-2/3", "w-0", "w-2/5"]} className="gap-3" />
          </span>
          <div className="flex flex-wrap gap-2">
            <SkeletonButton className="w-36" />
            <SkeletonButton className="w-24" />
          </div>
        </section>
      </div>
    </div>
  );
}

function WordingSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4">
      {WORDING.map((kind) => (
        <section key={kind} className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
          <h2 className="font-display text-base font-semibold tracking-tight">{KIND_LABELS[kind]}</h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="grid content-start gap-2">
              <span className="grid min-h-40 content-start rounded-xl border border-input bg-background px-3.5 py-3">
                <Lines widths={["w-3/4", "w-1/2", "w-2/3", "w-3/5"]} className="gap-3" />
              </span>
              <div className="flex flex-wrap gap-1.5">
                {["w-20", "w-24", "w-16", "w-28"].map((w, i) => (
                  <Shimmer key={i} className={`h-8 rounded-full ${w}`} />
                ))}
              </div>
            </div>
            <span className="grid min-h-40 content-start rounded-xl bg-muted/60 px-3.5 py-3">
              <Lines widths={["w-2/3", "w-3/4", "w-1/2", "w-3/5"]} className="gap-3" />
            </span>
          </div>
        </section>
      ))}
    </div>
  );
}
