/*
 * The notices a reader has closed in this browser, by id, so a strip or a card they closed stays
 * closed on every page and in every tab. A notice keeps its id through an edit, so a closed one
 * stays closed when its words change; one written anew comes back.
 */

export const CLOSED_KEY = "ws.notices.closed";
const ID = /^[0-9a-f-]{36}$/;
/** Enough for every notice a reader is likely to close; the oldest go first. */
const KEEP = 100;

export function readClosed(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? "[]");
    return Array.isArray(raw)
      ? raw.filter((x): x is string => typeof x === "string" && ID.test(x))
      : [];
  } catch {
    return [];
  }
}

export function writeClosed(ids: string[]) {
  try {
    localStorage.setItem(CLOSED_KEY, JSON.stringify(ids.slice(-KEEP)));
  } catch {
    // Without storage it closes for this page alone.
  }
}

/**
 * Hides each closed strip before the page paints, since the page arrives with the strips every
 * visitor sees and would otherwise show a closed one until the browser takes over. Run before
 * the page is interactive, beside the theme's script.
 */
export const CLOSED_SCRIPT = `(()=>{try{var ids=JSON.parse(localStorage.getItem("${CLOSED_KEY}")||"[]");if(!Array.isArray(ids))return;var rules=ids.filter(function(i){return typeof i==="string"&&${ID}.test(i)}).map(function(i){return'[data-notice="'+i+'"]{display:none}'}).join("");if(!rules)return;var s=document.createElement("style");s.textContent=rules;document.head.appendChild(s)}catch(e){}})()`;
