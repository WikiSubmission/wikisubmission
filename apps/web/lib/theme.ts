import { designTokens } from "@ws/tokens";

export const THEME_KEY = "ws.site.theme";
export type Theme = "light" | "dark";
const CHROME = designTokens.color.page;
const DARK_QUERY = "(prefers-color-scheme: dark)";

function savedTheme(value: unknown): Theme | null {
  return value === "light" || value === "dark" ? value : null;
}

function readTheme(): Theme | null {
  try {
    return savedTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return null;
  }
}

/** A saved choice takes priority over the device's appearance. */
function resolveTheme(saved: unknown, systemDark = false): Theme {
  return savedTheme(saved) ?? (systemDark ? "dark" : "light");
}

/** Set the page colors, native controls, and browser chrome together. */
function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", CHROME[theme]);
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

/** Apply the preferred appearance before the page is painted, even when storage is unavailable. */
export const THEME_SCRIPT = `(()=>{var saved=null;try{saved=localStorage.getItem("${THEME_KEY}")}catch(e){}var theme=saved==="light"||saved==="dark"?saved:typeof matchMedia==="function"&&matchMedia("${DARK_QUERY}").matches?"dark":"light";var root=document.documentElement;root.dataset.theme=theme;root.style.colorScheme=theme;var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute("content",${JSON.stringify(CHROME)}[theme])})()`;

/** Follow the system until a choice is made, and keep other browser tabs in step. */
export function followTheme(onChange: (theme: Theme) => void) {
  let preference = readTheme();
  const system = typeof window.matchMedia === "function" ? window.matchMedia(DARK_QUERY) : null;
  const sync = () => {
    const theme = resolveTheme(preference, system?.matches);
    applyTheme(theme);
    onChange(theme);
  };
  const storage = (event: StorageEvent) => {
    if (event.key !== THEME_KEY && event.key !== null) return;
    preference = savedTheme(event.newValue);
    sync();
  };
  sync();
  system?.addEventListener("change", sync);
  window.addEventListener("storage", storage);
  return {
    choose(theme: Theme) {
      preference = theme;
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {}
      sync();
    },
    stop() {
      system?.removeEventListener("change", sync);
      window.removeEventListener("storage", storage);
    },
  };
}
