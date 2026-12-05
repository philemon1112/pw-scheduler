/**
 * The pre-paint half of the theme (see `theme.ts`), kept out of the client
 * module so the root layout — a server component — can inline the string.
 *
 * Plain ES5 in a string: it runs in <head> before React, and a bundled
 * function's `toString()` could reference helpers that aren't there. It sets
 * `.dark` on <html> from the saved choice (or the OS), re-applies when the OS
 * switches or another tab changes the choice, and exposes `window.__pwTheme()`
 * so `setTheme` re-applies with the same code.
 */
export const THEME_KEY = "pw-theme";
export const THEME_EVENT = "pw-theme";

export const THEME_SCRIPT = `(function(){try{var k=${JSON.stringify(THEME_KEY)},m=window.matchMedia("(prefers-color-scheme: dark)");function a(){var t=null;try{t=localStorage.getItem(k)}catch(e){}var d=t==="dark"||(t!=="light"&&m.matches);document.documentElement.classList.toggle("dark",d);window.dispatchEvent(new Event(${JSON.stringify(THEME_EVENT)}))}a();window.__pwTheme=a;if(m.addEventListener)m.addEventListener("change",a);window.addEventListener("storage",function(e){if(e.key===k)a()})}catch(e){}})();`;
