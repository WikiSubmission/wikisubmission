import { builtFrom, woffToSfnt } from "@ws/quran/book";

/*
 * A book set in the viewer's own browser, on a thread of its own: a book with the Arabic takes most
 * of the four gigabytes a page's WebAssembly may have, which ends with the worker, and the page
 * stays live while it runs.
 */

/** Everything the typesetter is handed, each by its address. */
export interface Setting {
  book: Record<string, unknown>;
  /** The version its edition is named by, as the command names it. */
  typesetter: string;
  compiler: string;
  template: string;
  mark: string;
  /** Faces that name the edition, in the command's order, then those its own typesetter carries. */
  faces: string[];
  carried: string[];
  /** What the kept edition was built from: the same again is not set. */
  kept: string | null;
}
export type Typeset =
  { step: "setting" } | { from: string; pdf: Uint8Array<ArrayBuffer> | null } | { failed: string };

const bytes = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
};
const face = async (url: string) => {
  const file = await bytes(url);
  // The Arabic is held as TrueType, the rest as WOFF.
  return file[0] === 0x77 ? woffToSfnt(file) : file;
};
const answer = (said: Typeset, move: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(said, move);

/** What the compiler stands in for files and packages, neither of which a book reads. */
const STAND_INS: Record<string, (path?: unknown) => unknown> = {
  "return 0": () => 0,
  "return true": () => true,
  "return path": (path) => path,
};
/**
 * The compiler's builder makes those from strings, which the site's policy refuses (`script-src`
 * without `unsafe-eval`). While it is made it is handed the same functions, written out; any other
 * refuses when it is called, as its own two for reading do.
 */
function unspelled<T>(make: () => T): T {
  const own = self.Function;
  self.Function = function spelled(...said: string[]) {
    const body = said.at(-1) ?? "";
    return (
      STAND_INS[body] ??
      (() => {
        throw new Error(body);
      })
    );
  } as unknown as FunctionConstructor;
  try {
    return make();
  } finally {
    self.Function = own;
  }
}

async function typeset(s: Setting) {
  const [template, mark, fonts, carried] = await Promise.all([
    bytes(s.template),
    bytes(s.mark),
    Promise.all(s.faces.map(face)),
    Promise.all(s.carried.map(face)),
  ]);
  const from = await builtFrom({ typesetter: s.typesetter, template, mark, fonts, book: s.book });
  if (from === s.kept) return answer({ from, pdf: null });
  answer({ step: "setting" });
  const { default: start, TypstCompilerBuilder } = await import(
    "@myriaddreamin/typst-ts-web-compiler"
  );
  await start({ module_or_path: s.compiler });
  const builder = unspelled(() => new TypstCompilerBuilder());
  for (const font of [...fonts, ...carried]) await builder.add_raw_font(font);
  const compiler = await builder.build();
  compiler.add_source("/book.typ", new TextDecoder().decode(template));
  compiler.map_shadow("/packages/ui/assets/logo.png", mark);
  const world = compiler.snapshot(null, "/book.typ", [
    ["untagged", "1"],
    ["book", JSON.stringify({ ...s.book, edition: from.slice(0, 8) })],
  ]);
  // The numbers are the compiler's own: pages rather than a web page, its reasons in full, a PDF.
  const set = world.compile(0, 3);
  if (set?.hasError) throw new Error(JSON.stringify(set.diagnostics).slice(0, 500));
  const pdf: Uint8Array<ArrayBuffer> | undefined = world.get_artifact(1, 3)?.result;
  if (!pdf?.length) throw new Error("no file came of it");
  answer({ from, pdf }, [pdf.buffer]);
}

self.onmessage = (e: MessageEvent<Setting>) => {
  typeset(e.data).catch((error) =>
    answer({ failed: error instanceof Error ? `${error.name}: ${error.message}` : String(error) }),
  );
};
