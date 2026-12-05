"use client";

import * as React from "react";

import { THEME_EVENT as EVENT, THEME_KEY as KEY } from "@/lib/theme-script";

/**
 * Light, dark, or whatever the device is set to. The choice lives in this
 * browser (localStorage), not the account — the same person may want dark on
 * their phone at night and light on the hall's laptop.
 *
 * The `.dark` class on <html> is the single source of truth for the CSS.
 * `THEME_SCRIPT` (in `theme-script.ts`) sets it before first paint (no flash of the wrong theme),
 * and keeps it right when the OS switches or another tab changes the choice.
 */
export type Theme = "light" | "dark" | "system";

export const THEMES: Theme[] = ["light", "dark", "system"];

declare global {
  interface Window {
    __pwTheme?: () => void;
  }
}

function stored(): Theme {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

export function setTheme(theme: Theme) {
  try {
    if (theme === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Private mode without storage: the switch still applies for this page.
  }
  if (window.__pwTheme) return window.__pwTheme();
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  return () => window.removeEventListener(EVENT, callback);
}

/** The person's choice: light, dark or system. "system" while server-rendering. */
export function useTheme(): Theme {
  return React.useSyncExternalStore(subscribe, stored, () => "system");
}

/** What is actually showing, with "system" resolved. "light" while server-rendering. */
export function useResolvedTheme(): "light" | "dark" {
  return React.useSyncExternalStore(
    subscribe,
    () => (document.documentElement.classList.contains("dark") ? "dark" : "light"),
    () => "light"
  );
}
