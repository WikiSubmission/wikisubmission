"use client";

import {
  ChevronGlyph,
  cn,
  ExpandGlyph,
  focusRing,
  GlyphButton,
  HStack,
  Input,
  MinusGlyph,
  PlusGlyph,
  Spacer,
  Text,
  ThinkingStar,
  VStack,
} from "@ws/ui";
import { useSearchParams } from "next/navigation";
import type {
  PDFDataRangeTransport,
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  RenderTask,
} from "pdfjs-dist";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";

/** The zooms a reader steps through, as a share of the width that shows a page whole. */
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;
/** Where the zoom starts: a whole page in the frame. */
const FIT = 2;
/** A letter page's height for its width, until the first page says its own. */
const LETTER = 11 / 8.5;

/**
 * One page, drawn while it is near the part of the frame in view and let go once it is far, so a
 * long book holds only the few canvases being read. It keeps its place at its page's proportions
 * before it is drawn, so the pages above never jump.
 */
function PdfPage({
  doc,
  n,
  width,
  ratio,
  title,
  frame,
}: {
  doc: PDFDocumentProxy;
  n: number;
  width: number;
  ratio: number;
  title: string;
  frame: RefObject<HTMLElement | null>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [own, setOwn] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new IntersectionObserver(([entry]) => setNear(!!entry?.isIntersecting), {
      root: frame.current,
      rootMargin: "100% 0%",
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [frame]);

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    if (!near || !width) {
      // Far from view: the canvas gives its memory back.
      target.width = 0;
      target.height = 0;
      return;
    }
    let gone = false;
    let task: RenderTask | null = null;
    (async () => {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      if (gone) return;
      setOwn(base.height / base.width);
      const viewport = page.getViewport({
        scale: (width / base.width) * (window.devicePixelRatio || 1),
      });
      target.width = viewport.width;
      target.height = viewport.height;
      task = page.render({ canvas: target, viewport });
      await task.promise;
      setFailed(false);
    })().catch(() => {
      // A render given up for a new one (a zoom, a page gone far) is not a failure.
      if (!gone) setFailed(true);
    });
    return () => {
      gone = true;
      task?.cancel();
    };
  }, [doc, n, near, width]);

  return (
    <div
      ref={box}
      data-page={n}
      className="relative shrink-0 bg-panel"
      style={{ width, height: Math.round(width * (own ?? ratio)) }}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={`${title}, page ${n}`}
        className="block h-full w-full"
      />
      {failed ? (
        <Text color="secondary" className="absolute inset-0 p-md">
          Page {n} could not be shown here. Open the PDF on its own.
        </Text>
      ) : null}
    </div>
  );
}

/** A page number the address names, or none. */
const pageIn = (raw: string | null) => {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : undefined;
};

/**
 * The file as byte ranges pdf.js asks for, each fetched from the file route with a Range header.
 * `failed` is called once, for a range the route did not answer as that range.
 */
function rangesOf(
  pdfjs: typeof import("pdfjs-dist"),
  src: string,
  size: number,
  failed: () => void,
): PDFDataRangeTransport {
  const stop = new AbortController();
  let told = false;
  const fail = () => {
    if (told || stop.signal.aborted) return;
    told = true;
    failed();
  };
  class Ranges extends pdfjs.PDFDataRangeTransport {
    override requestDataRange(begin: number, end: number) {
      fetch(src, { headers: { range: `bytes=${begin}-${end - 1}` }, signal: stop.signal })
        .then(async (res) => {
          if (res.status !== 206) throw new Error(`range answered ${res.status}`);
          const bytes = new Uint8Array(await res.arrayBuffer());
          if (bytes.length !== end - begin) throw new Error("range is not the length asked");
          this.onDataRange(begin, bytes);
        })
        .catch(fail);
    }
    override abort() {
      stop.abort();
    }
  }
  return new Ranges(size, null);
}

/**
 * A PDF kept here, read on the work's page as a reader reads one, on a phone as on a desk: a
 * toolbar with the page (type one to go to it), the way to the page before and after, and the
 * zoom, and the way to the whole screen, over a frame the pages scroll in. pdf.js reads the file from the site's file route a byte
 * range at a time, so a citation's page opens without the whole file. It is told the file's
 * `size` and asks for each range itself (`rangesOf`): left to find the length, pdf.js wants a
 * Content-Length the route's answers no longer carry, and would fetch the whole file instead; a browser's own viewer in a
 * frame shows iOS only a picture of the first page. It opens at `start`, the page a citation
 * names (`?page=`), and brings itself into view; a new `?page=` (a row of an issue's contents) turns it to
 * that page. The page read is kept in the address as `?page=` once the scrolling settles, so a
 * reload, a copied link and the reader's history open where the reader was.
 */
export function PdfPages({
  src,
  title,
  start,
  size,
}: {
  src: string;
  title: string;
  start?: number | undefined;
  /** The file's length in bytes where the Library knows it; without it the whole file is read. */
  size?: number | null | undefined;
}) {
  const card = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [ratio, setRatio] = useState(LETTER);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState<number>(FIT);
  const [current, setCurrent] = useState(start ?? 1);
  const [field, setField] = useState(String(start ?? 1));
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(false);
  const [canFill, setCanFill] = useState(false);
  const pages = doc?.numPages ?? 0;
  const numbers = Array.from({ length: pages }, (_, i) => i + 1);
  // A whole page fits the frame: as wide as the frame, or narrower where its height would run past
  // the frame's. A frame too short to read a whole page in (a phone on its side) keeps the width.
  const whole = Math.floor(box.height / ratio);
  const fit = whole >= box.width / 2 ? Math.min(box.width, whole) : box.width;
  const width = Math.round(fit * (ZOOMS[zoom] ?? 1));
  // The page the address asks for, and the last one this viewer wrote there itself, so only a page
  // asked from outside (a citation, a contents row) moves the pages.
  const asked = pageIn(useSearchParams().get("page"));
  const wrote = useRef<number | undefined>(undefined);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    let gone = false;
    let loading: PDFDocumentLoadingTask | null = null;
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();
      if (gone) return;
      // A scan's pages are often JBIG2, which pdf.js decodes with WebAssembly it fetches from
      // here (app/pdfjs); without it every page image fails and only drawn marks show.
      const open = (ranges: PDFDataRangeTransport | null) =>
        pdfjs.getDocument({
          ...(ranges ? { range: ranges } : { url: src }),
          disableAutoFetch: true,
          wasmUrl: "/pdfjs/",
        });
      // A range the route would not give (the file changed, a length the row has wrong) ends the
      // ranged read, and the file is read whole instead, as it is where no size is known.
      let fell = false;
      const whole = () => {
        if (gone || fell) return;
        fell = true;
        void loading?.destroy();
        loading = open(null);
        loading.promise.then(ready, () => !gone && setFailed(true));
      };
      const ready = async (loaded: PDFDocumentProxy) => {
        const first = (await loaded.getPage(1)).getViewport({ scale: 1 });
        if (gone) return;
        setRatio(first.height / first.width);
        setDoc(loaded);
      };
      if (size && size > 0) {
        loading = open(rangesOf(pdfjs, src, size, whole));
        await loading.promise.then(ready, whole);
        return;
      }
      loading = open(null);
      await loading.promise.then(ready);
    })().catch(() => {
      if (!gone) setFailed(true);
    });
    return () => {
      gone = true;
      loading?.destroy();
    };
  }, [src, size]);

  // The frame's size, read again when it changes.
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => setBox({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // The reader on the whole screen, toolbar and pages, where the browser can show one element so
  // (an iPhone cannot, and is offered no control). Leaving by the browser's own way is followed.
  useEffect(() => {
    setCanFill(document.fullscreenEnabled);
    const follow = () => setFull(document.fullscreenElement === card.current);
    document.addEventListener("fullscreenchange", follow);
    return () => document.removeEventListener("fullscreenchange", follow);
  }, []);
  const fill = () => {
    // The call needs the gesture it is made in; a refusal leaves the reader as it is.
    if (full) document.exitFullscreen().catch(() => {});
    else card.current?.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
  };

  /** Bring a page to the top of the frame, without moving the page the frame is on. */
  const show = useCallback((n: number) => {
    const el = frame.current;
    const page = el?.querySelector<HTMLElement>(`[data-page="${n}"]`);
    if (el && page) el.scrollTo({ top: page.offsetTop });
  }, []);

  const goTo = (n: number) => {
    if (!pages) return;
    const page = Math.min(pages, Math.max(1, Math.round(n) || 1));
    setCurrent(page);
    setField(String(page));
    show(page);
  };

  // A page asked by the address: the viewer comes into view on it. Before the file has loaded,
  // the page is held, and shown once the pages have their places.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new page asked moves the pages
  useEffect(() => {
    const n = asked;
    if (!n || n === wrote.current) return;
    wrote.current = n;
    card.current?.scrollIntoView({ block: "start" });
    const page = pages ? Math.min(pages, n) : n;
    setCurrent(page);
    setField(String(page));
    show(page);
  }, [asked]);

  // The page read, written into the address without a navigation once the scrolling settles (a
  // browser limits how often an address may be replaced); the first page is the bare address.
  const keep = (n: number) => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const url = new URL(window.location.href);
      if ((pageIn(url.searchParams.get("page")) ?? 1) === n) return;
      if (n > 1) url.searchParams.set("page", String(n));
      else url.searchParams.delete("page");
      wrote.current = n > 1 ? n : undefined;
      window.history.replaceState(null, "", url);
    }, 400);
  };
  useEffect(() => () => clearTimeout(settle.current), []);

  // The cited page is in view once the pages have their places; a new zoom keeps the page read.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the page read is held, not followed
  useEffect(() => {
    if (doc && width) show(current);
  }, [doc, width, show]);

  // The page read is the one at the top third of the frame, said in the field as it scrolls,
  // unless the reader is typing a page there.
  const onScroll = () => {
    const el = frame.current;
    if (!el) return;
    const line = el.scrollTop + el.clientHeight / 3;
    let read = 1;
    for (const page of el.querySelectorAll<HTMLElement>("[data-page]")) {
      if (page.offsetTop > line) break;
      read = Number(page.dataset.page);
    }
    if (read === current) return;
    setCurrent(read);
    keep(read);
    if (!document.activeElement?.hasAttribute("data-page-field")) setField(String(read));
  };

  if (failed)
    return <Text color="secondary">The PDF could not be shown here. Open it on its own.</Text>;
  return (
    // Under the navbar and the Library's section bar, so a citation brings it in below both.
    <VStack width="reading" className="under-bars">
      <div
        ref={card}
        className="pdf-card w-full scroll-mt-bars overflow-hidden rounded-card border border-hairline-1"
      >
        <HStack spacing="xs" className="border-hairline-1 border-b bg-panel px-xs py-xs">
          <GlyphButton
            aria-label="Previous page"
            disabled={!doc || current <= 1}
            onClick={() => goTo(current - 1)}
          >
            <ChevronGlyph direction="back" />
          </GlyphButton>
          <Input
            aria-label="Page"
            data-page-field=""
            inputMode="numeric"
            enterKeyHint="go"
            className="pdf-page-field h-hit-sm px-xs"
            value={field}
            disabled={!doc}
            onChange={(e) => setField(e.target.value.replace(/\D/g, ""))}
            onKeyDown={(e) => {
              if (e.key === "Enter") goTo(Number(field));
            }}
            onBlur={() => setField(String(current))}
          />
          <Text font="subhead" color="secondary" className="tabular-nums">
            {pages ? `of ${pages}` : ""}
          </Text>
          <GlyphButton
            aria-label="Next page"
            disabled={!doc || current >= pages}
            onClick={() => goTo(current + 1)}
          >
            <ChevronGlyph />
          </GlyphButton>
          <Spacer />
          <GlyphButton
            aria-label="Zoom out"
            disabled={!doc || zoom === 0}
            onClick={() => setZoom((z) => Math.max(0, z - 1))}
          >
            <MinusGlyph />
          </GlyphButton>
          {/* The zoom is also the way back to the whole page. */}
          <button
            type="button"
            aria-label="Fit page"
            title="Fit page"
            disabled={!doc || zoom === FIT}
            onClick={() => setZoom(FIT)}
            className={cn("rounded-pill px-xs disabled:cursor-default", focusRing)}
          >
            <Text
              as="span"
              font="subhead"
              color="secondary"
              className="tabular-nums"
              aria-live="polite"
            >
              {`${Math.round((ZOOMS[zoom] ?? 1) * 100)}%`}
            </Text>
          </button>
          <GlyphButton
            aria-label="Zoom in"
            disabled={!doc || zoom === ZOOMS.length - 1}
            onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))}
          >
            <PlusGlyph />
          </GlyphButton>
          {canFill ? (
            <GlyphButton aria-label={full ? "Exit full screen" : "Full screen"} onClick={fill}>
              <ExpandGlyph collapse={full} />
            </GlyphButton>
          ) : null}
        </HStack>
        <section
          ref={frame}
          onScroll={onScroll}
          onKeyDown={(e) => {
            // Left and right turn the page while the pages fit the frame; zoomed past it they
            // keep their own meaning, scrolling sideways.
            const el = frame.current;
            if (!el || e.altKey || e.ctrlKey || e.metaKey) return;
            if (el.scrollWidth > el.clientWidth + 1) return;
            if (e.key === "ArrowRight") goTo(current + 1);
            else if (e.key === "ArrowLeft") goTo(current - 1);
            else return;
            e.preventDefault();
          }}
          // The ring inside the frame's edge, where the card's clipping leaves it whole.
          className={cn(
            "pdf-pages relative bg-band focus-visible:[outline-offset:calc(-1*var(--focus-width))]",
            focusRing,
          )}
          aria-label={`${title}, the PDF`}
          // A frame that scrolls takes the keyboard's focus, so the arrow keys move its pages.
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable
          tabIndex={0}
        >
          {/* As wide as the widest page and no narrower than the frame, so a page zoomed past the
              frame scrolls sideways from its own edge and a narrower one stands centered. */}
          <div className="flex w-max min-w-full flex-col items-center gap-xs">
            {doc && width
              ? numbers.map((n) => (
                  <PdfPage
                    key={n}
                    doc={doc}
                    n={n}
                    width={width}
                    ratio={ratio}
                    title={title}
                    frame={frame}
                  />
                ))
              : null}
            {/* Until the file opens, a blank page where its first will stand, the star in its
                middle, so the frame already has the shape it is about to hold. */}
            {doc ? null : (
              <div
                className="flex shrink-0 items-center justify-center bg-panel"
                style={width ? { width, height: Math.round(width * ratio) } : undefined}
              >
                <ThinkingStar label="Opening the PDF" size="large" />
              </div>
            )}
          </div>
        </section>
      </div>
    </VStack>
  );
}
