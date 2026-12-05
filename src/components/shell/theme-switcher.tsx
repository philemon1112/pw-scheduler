"use client";

import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";

import { setTheme, THEMES, useTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: Record<Theme, { label: string; icon: LucideIcon }> = {
  light: { label: "Light", icon: Sun },
  dark: { label: "Dark", icon: Moon },
  system: { label: "System", icon: Monitor },
};

/**
 * Light, dark or the device's setting, as one three-way control.
 *
 * `inverted` sits on the sidebar's dark surface; `default` sits in the phone's
 * "More" sheet. Arrow keys move the choice, as in any radio group.
 */
export function ThemeSwitcher({ tone = "default", className }: { tone?: "default" | "inverted"; className?: string }) {
  const current = useTheme();
  const inverted = tone === "inverted";

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = THEMES[(THEMES.indexOf(current) + step + THEMES.length) % THEMES.length];
    setTheme(next);
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-theme="${next}"]`)?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      onKeyDown={onKeyDown}
      className={cn("grid grid-cols-3 gap-0.5 rounded-xl p-0.5", inverted ? "bg-white/[0.06]" : "bg-muted", className)}
    >
      {THEMES.map((theme) => {
        const { label, icon: Icon } = OPTIONS[theme];
        const on = current === theme;
        return (
          <button
            key={theme}
            type="button"
            role="radio"
            aria-checked={on}
            data-theme={theme}
            tabIndex={on ? 0 : -1}
            onClick={() => setTheme(theme)}
            className={cn(
              "flex min-h-8 min-w-0 items-center justify-center gap-1 rounded-[0.625rem] px-1 text-[0.75rem] font-medium transition-[background-color,color,box-shadow] duration-150 ease-[var(--ease-out)] pointer-coarse:min-h-11",
              "outline-none focus-visible:ring-[3px]",
              inverted
                ? cn("focus-visible:ring-white/30", on ? "bg-white/[0.14] text-white" : "text-inverted-muted hover:text-white")
                : cn("focus-visible:ring-ring/40", on ? "bg-card text-foreground shadow-card" : "text-muted-foreground hover:text-foreground")
            )}
          >
            <Icon className="size-3.5" aria-hidden />
            {label}
          </button>
        );
      })}
    </div>
  );
}
