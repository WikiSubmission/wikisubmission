import { verseCount } from "@ws/quran";
import { site } from "@ws/site";
import { finished, type Visit, verseRange } from "../../lib/history/index.ts";
import {
  appendixHref,
  documentBlockHref,
  introductionHref,
  type ReaderState,
  suraHref,
  verseHref,
} from "../../lib/reader/href.ts";
import { howFar } from "./facts.ts";

/** The names a visit's row reads, each undefined until it is known. */
export interface VisitNames {
  sura: (n: number) => string | undefined;
  appendix: (n: number) => string | undefined;
  verse: (key: string) => string | undefined;
  work: (slug: string) => string | undefined;
}

/** A visit as a row reads it: its name, what it is, the words beneath, where it opens, how far. */
export interface VisitRow {
  title: string;
  what: string | undefined;
  about: string | undefined;
  href: string;
  far: string | undefined;
}

/**
 * A work's place to resume, as its address takes it: `page:34` is `?page=34`, `t:1234` `?t=1234`,
 * and a text read here `text:3`, `at:120` or `part:120` the same way.
 */
const workPlace = (reached: string | null) => {
  const m = reached ? /^(page|t|text|at|part):(\d{1,7})$/.exec(reached) : null;
  return m ? `?${m[1]}=${m[2]}` : "";
};

/** A work's address as words ("the-key" as "The key"), where its title could not be read. */
const spoken = (slug: string) => {
  const words = slug.replaceAll("-", " ");
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
};

/** The block a document's visit was left in (`block:12`), where it is not read through. */
const blockLeft = (v: Visit) => {
  const m = v.reached && !finished(v) ? /^block:(\d{1,5})$/.exec(v.reached) : null;
  return m ? Number(m[1]) : null;
};

/**
 * A visit as History's rows and the home page's Recently read give it, so the two name a reading
 * and open it the same way.
 */
export function visitRow(v: Visit, state: ReaderState, names: VisitNames): VisitRow {
  switch (v.kind) {
    case "chapter": {
      const n = Number(v.ref);
      const at = Number(v.reached);
      const count = verseCount(n);
      // The verses read lead ("2:12-40"), where the sura's name alone said little of where in
      // its verses the reader was; the name follows beneath.
      const range = verseRange(n, v.began, v.reached);
      const name = names.sura(n) ?? `Sura ${n}`;
      return {
        title: range ?? name,
        what: range ? undefined : `Sura ${n}`,
        about: range ? name : undefined,
        // Read whole, it opens at its start again; else where the reader left it.
        href:
          !finished(v, count) && at > 1 && at <= count
            ? verseHref(state, n, at)
            : suraHref(state, n),
        far: howFar(v, count),
      };
    }
    case "verse": {
      const [c = 0, n = 0] = v.ref.split(":").map(Number);
      return {
        title: v.ref,
        what: undefined,
        about: names.verse(v.ref),
        href: verseHref(state, c, n),
        far: howFar(v),
      };
    }
    case "appendix": {
      const n = Number(v.ref);
      const block = blockLeft(v);
      return {
        title: names.appendix(n) ?? `Appendix ${n}`,
        what: `Appendix ${n}`,
        about: undefined,
        // Where the reader left it, as a search result lands on a block; read through, its top.
        href: block === null ? appendixHref(state, n) : documentBlockHref(state, n, block),
        far: howFar(v),
      };
    }
    case "introduction": {
      const block = blockLeft(v);
      return {
        title: "Introduction",
        what: undefined,
        about: undefined,
        href: block === null ? introductionHref(state) : documentBlockHref(state, 0, block),
        far: howFar(v),
      };
    }
    case "work":
      return {
        title: names.work(v.ref) || spoken(v.ref),
        what: undefined,
        about: undefined,
        href: `${site.library}/work/${v.ref}${workPlace(v.reached)}`,
        far: howFar(v),
      };
  }
}
