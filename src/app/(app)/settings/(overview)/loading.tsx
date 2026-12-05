import { PageHeader } from "@/components/page-header";
import { Shimmer, SkeletonField, SkeletonLine, SkeletonPage } from "@/components/skeleton";
import { PRIVILEGE_LABELS, PRIVILEGES } from "@/lib/members/limits";

function Section({ title, hint, children }: { title: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
      <h2 className="font-display text-base font-semibold tracking-tight">{title}</h2>
      {hint ? <div className="mt-0.5 text-[0.8125rem] text-muted-foreground">{hint}</div> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/**
 * Settings on its way: the four sections with their real titles, then the
 * links to the other settings pages (how many depends on the role, so rows).
 *
 * The page lives in the `(overview)` group so this boundary wraps only it. At
 * `settings/` it would also wrap users/activity/account, and navigating to
 * one of those would flash this skeleton before their own. `history/` is
 * split the same way, for `history/import`.
 */
export default function SettingsLoading() {
  return (
    <SkeletonPage label="settings">
      <PageHeader title="Settings" description="How months are split into weeks, how pairs are chosen, and the congregation's name." />
      <div className="grid grid-cols-1 gap-4">
        <Section title="Congregation">
          <div className="grid max-w-md gap-1.5">
            <SkeletonField label="Name" value="w-1/2" />
            <p className="text-[0.75rem] text-muted-foreground">Printed on the sheet and used in messages.</p>
          </div>
        </Section>

        <Section title="Weeks" hint={<SkeletonLine className="mt-1 w-80 max-w-full" />}>
          <div className="grid gap-2 sm:grid-cols-2">
            {["Monday to Sunday", "Nth weekday"].map((title) => (
              <div key={title} className="grid gap-2 rounded-xl border border-border bg-background/60 p-3.5">
                <span className="flex items-center gap-2">
                  <span className="size-4 rounded-full border border-border" />
                  <span className="text-[0.875rem] font-semibold">{title}</span>
                </span>
                <SkeletonLine className="w-11/12" />
                <SkeletonLine className="w-3/5" />
                <SkeletonLine className="mt-1 w-40" />
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-start justify-between gap-4">
            <span className="grid gap-1.5">
              <span className="text-[0.875rem] font-medium">Schedule a 5th week</span>
              <SkeletonLine className="w-72 max-w-full" />
            </span>
            <Shimmer className="h-5 w-9 shrink-0 rounded-full" />
          </div>
        </Section>

        <Section title="Pairing" hint="Two people per session: two Bros, two Sis, or a married couple.">
          <div className="grid max-w-md gap-1.5">
            <span className="text-[0.8125rem] font-medium">Avoid repeating a pair for</span>
            <span className="flex items-center gap-2">
              <Shimmer className="h-9 w-24 rounded-xl pointer-coarse:h-11" />
              <SkeletonLine className="w-12" />
            </span>
            <SkeletonLine className="h-3 w-4/5" />
          </div>
        </Section>

        <Section title="Monthly limits" hint="How many sessions each person can be given in a month.">
          <dl className="grid grid-cols-3 gap-2">
            {PRIVILEGES.map((p) => (
              <div key={p} className="rounded-xl bg-muted/70 px-3 py-2.5">
                <dt className="text-[0.75rem] text-muted-foreground">{PRIVILEGE_LABELS[p]}</dt>
                <dd>
                  <Shimmer className="mt-1.5 h-5 w-6" />
                </dd>
              </div>
            ))}
          </dl>
        </Section>

        <div className="grid gap-1 rounded-2xl border border-border bg-card p-2 shadow-card">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex min-h-14 items-center gap-3 rounded-xl px-3 py-2">
              <Shimmer className="size-4 rounded" />
              <span className="grid grow gap-1.5">
                <SkeletonLine className={["w-36", "w-20", "w-28"][i]} />
                <SkeletonLine className="h-3 w-52" />
              </span>
            </div>
          ))}
        </div>
      </div>
    </SkeletonPage>
  );
}
