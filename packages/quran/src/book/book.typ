// The Quran as a book, set by `pnpm db quran:pdf` and by the dashboard, which hand the text over
// shaped (shape.ts).
// One language runs in two columns with its notes at the foot of the column; a second language,
// or the Arabic, stands beside it verse by verse; the Arabic over two languages runs across the
// pair. Paths from the root are read from the repository's root, the compiler's workspace.
#let book = json(bytes(sys.inputs.book))
#let L = book.langs
// Tags for assistive readers about double a file. The command leaves them out as it writes one; the
// browser's compiler cannot, so there the text is marked as having none.
#let untagged(it) = if sys.inputs.at("untagged", default: "") == "1" { pdf.artifact(it) } else { it }
#let P = L.first()
#let ltr-book = P.dir == "ltr"
#let flow = L.len() == 1 and not book.arabic
#let arabic-column = book.arabic and L.len() == 1
#let arabic-above = book.arabic and L.len() > 1
#let notes-at-foot = L.len() == 1

#let W = 148mm
#let H = 210mm
#let inside = 15mm
#let outside = 11mm
#let top-m = 17mm
#let bottom-m = 15mm
#let gutter = 5mm

#let ink2 = luma(75)
#let hair = luma(150)

// A script's face, its size, the space between its lines and the size of its notes. The space is
// added to the face's own height, and Naskh's is already near an em, so it takes no more than the
// Latin does: more, and a verse's second line no longer reads as part of it. Nastaliq hangs far
// below the line, so Urdu is set small and open. Tamil's words are long and nothing
// hyphenates them, so a narrow column of it is left ragged: justified, it opens wide gaps.
#let faces = (
  latin: (font: "Libertinus Serif", size: 9pt, lead: 0.56em, note: 7.3pt, italic: true, justify: true),
  arabic: (font: "Noto Naskh Arabic", size: 9.5pt, lead: 0.55em, note: 7.8pt, italic: false, justify: true),
  urdu: (font: "Noto Nastaliq Urdu", size: 8pt, lead: 1.35em, note: 6.6pt, italic: false, justify: true),
  bengali: (font: "Noto Serif Bengali", size: 8.6pt, lead: 0.72em, note: 7.2pt, italic: false, justify: true),
  tamil: (font: "Noto Serif Tamil", size: 8pt, lead: 0.7em, note: 6.8pt, italic: false, justify: false),
)
#let face(l) = faces.at(l.script)
#let dir-of(l) = if l.dir == "rtl" { rtl } else { ltr }
#let in-lang(l, body, size: auto) = {
  let f = face(l)
  set text(
    font: (f.font, "Libertinus Serif"),
    lang: l.lang,
    dir: dir-of(l),
    size: if size == auto { f.size } else { size },
  )
  set par(leading: f.lead, spacing: f.lead, justify: f.justify)
  body
}
#let latin(body) = text(font: "Libertinus Serif", lang: "en", dir: ltr, body)

// The Arabic, in the face the reader sets it in, each verse closed by its number. The edges are
// set by hand: the face's own would let one line's marks run into the next.
#let ar-digits(n) = str(n).clusters().map(d => "٠١٢٣٤٥٦٧٨٩".clusters().at(int(d))).join()
#let quran-ar(body, size: 11.5pt) = {
  set text(
    font: "Amiri Quran",
    size: size,
    lang: "ar",
    dir: rtl,
    hyphenate: false,
    top-edge: 1.05em,
    bottom-edge: -0.5em,
  )
  set par(leading: 0.12em, spacing: 0.12em, justify: false, first-line-indent: 0pt)
  body
}
// The space does not break, so the number keeps to the verse's last word.
#let verse-ar(row) = quran-ar(par[#row.ar#"\u{00A0}\u{06DD}"#ar-digits(row.v)])

// A note as the book prints it: its reference, then its text.
#let note-content(n) = {
  if n.ref != "" {
    text(weight: "bold", n.ref)
    h(0.4em)
  }
  n.paras.join(parbreak())
}
// Text with its markers. At the foot each marker is a footnote; beside another language the
// notes follow their verse instead, so a row keeps its languages level.
#let marks(ps, foot: true) = for p in ps {
  if type(p) == str {
    p
  } else if "ref" in p and foot {
    footnote(numbering: _ => p.mark, note-content(p))
  } else if not p.at("loose", default: false) {
    super(typographic: false, size: 0.7em, p.mark)
  }
}
#let under-notes(ps, l) = {
  let ns = ps.filter(p => type(p) != str and "ref" in p)
  if ns.len() > 0 {
    block(above: 0.55em, below: 0pt, width: 100%, {
      set text(size: face(l).note, fill: ink2)
      set par(justify: face(l).justify, first-line-indent: 0pt)
      ns.map(n => [#super(typographic: false, size: 0.8em, n.mark)#note-content(n)]).join(parbreak())
    })
  }
}

#let vnum(n) = {
  text(weight: "bold", size: 0.78em, number-type: "lining", str(n))
  h(0.38em)
}
// What the running head reads to say which verses a page holds.
#let tag(row) = [#metadata((c: row.c, v: row.v))<v>]

// A subtitle is a bookmark under its sura, as the words alone; the heading itself prints nothing.
#let bookmark(ps) = heading(level: 2, outlined: false, bookmarked: true, ps.filter(p => type(p) == str).join())
#let subtitle-text(ps, foot: true) = {
  set align(center)
  set par(justify: false, first-line-indent: 0pt)
  set text(weight: "bold", size: 0.93em, hyphenate: false)
  marks(ps, foot: foot)
}
#let basmalah-text(ps, l) = {
  set align(center)
  set par(justify: false, first-line-indent: 0pt)
  set text(style: if face(l).italic { "italic" } else { "normal" }, hyphenate: false)
  marks(ps, foot: false)
}

#let pair(cells, columns: auto) = grid(
  columns: if columns == auto { (1fr,) * cells.len() } else { columns },
  column-gutter: gutter,
  ..cells,
)
#let parallel-columns = if arabic-column { (1.15fr, 1fr) } else { auto }

#let sura-head(s) = block(
  above: 1.8em,
  below: 0.9em,
  sticky: true,
  breakable: false,
  width: 100%,
  {
    set align(center)
    set par(justify: false, first-line-indent: 0pt, leading: 0.5em, spacing: 0.6em)
    set text(hyphenate: false)
    latin(text(size: 7pt, tracking: 0.12em, fill: ink2, number-type: "lining", str(s.n)))
    parbreak()
    if L.len() == 1 {
      heading(level: 1, s.titles.first())
    } else {
      pair(L.enumerate().map(((i, l)) => if i == 0 {
        heading(level: 1, s.titles.at(i))
      } else {
        in-lang(l, size: 13pt, s.titles.at(i))
      }))
    }
    parbreak()
    latin(text(size: 7.5pt, style: "italic", fill: ink2, s.translit))
    h(0.7em)
    text(font: "Amiri Quran", size: 10.5pt, lang: "ar", dir: rtl, s.arabic)
  },
)

// One language: verses run down two columns, a subtitle over the verses it heads.
#let flow-sura(s) = {
  sura-head(s)
  for row in s.rows {
    let c = row.cells.first()
    if row.v == 0 {
      block(above: 0.3em, below: 0.75em, sticky: true, width: 100%, basmalah-text(c.parts, P))
    } else {
      if c.sub != none {
        block(above: face(P).lead + 0.5em, below: face(P).lead + 0.05em, sticky: true, width: 100%, {
          bookmark(c.sub)
          subtitle-text(c.sub)
        })
      }
      par[#tag(row)#vnum(row.v)#marks(c.parts)]
    }
  }
}

// More than one: a row a verse, a column a language.
#let parallel-sura(s) = {
  sura-head(s)
  for row in s.rows {
    if row.v == 0 {
      block(above: 0.3em, below: 0.9em, sticky: true, width: 100%, {
        if arabic-above { block(below: 0.6em, width: 100%, align(center, quran-ar(row.ar))) }
        pair(
          columns: parallel-columns,
          L.enumerate().map(((i, l)) => in-lang(l, basmalah-text(row.cells.at(i).parts, l)))
            + if arabic-column { (align(center, quran-ar(row.ar)),) } else { () },
        )
      })
    } else {
      if row.cells.any(c => c.sub != none) {
        block(above: 1.2em, below: 0.7em, sticky: true, width: 100%, {
          let first = row.cells.find(c => c.sub != none)
          bookmark(first.sub)
          pair(
            columns: parallel-columns,
            L.enumerate().map(((i, l)) => {
              let c = row.cells.at(i)
              if c.sub != none { in-lang(l, subtitle-text(c.sub, foot: notes-at-foot)) }
            })
              + if arabic-column { ([],) } else { () },
          )
        })
      }
      block(above: 0.7em, below: 0.7em, width: 100%, {
        if arabic-above { block(below: 0.5em, width: 100%, verse-ar(row)) }
        pair(
          columns: parallel-columns,
          L.enumerate().map(((i, l)) => in-lang(l, {
            let c = row.cells.at(i)
            par[#if i == 0 { tag(row) }#vnum(row.v)#marks(c.parts, foot: notes-at-foot)]
            if not notes-at-foot { under-notes(c.parts, l) }
          }))
            + if arabic-column { (verse-ar(row),) } else { () },
        )
      })
    }
  }
}

// ---- the page

#let body-start() = {
  let at = query(<body>)
  if at.len() == 0 { 0 } else { at.first().location().page() }
}
#let verse-ref(a, b) = if a.c != b.c {
  str(a.c) + ":" + str(a.v) + " - " + str(b.c) + ":" + str(b.v)
} else if a.v != b.v {
  str(a.c) + ":" + str(a.v) + "-" + str(b.v)
} else {
  str(a.c) + ":" + str(a.v)
}
// The head names what the page holds, at the outer corner where a thumb finds it.
// The first and last verse of every page, gathered once a pass: asked page by page, each of the
// book's pages went through every verse, and the Arabic's took more memory than a browser has.
#let pages-held() = {
  let held = (:)
  for m in query(<v>) {
    let p = str(m.location().page())
    if p in held { held.at(p).at(1) = m.value } else { held.insert(p, (m.value, m.value)) }
  }
  held
}
#let running-head = context {
  let on = pages-held().at(str(here().page()), default: none)
  if on != none {
    let (a, b) = on
    let outer-right = calc.odd(here().page()) == ltr-book
    let s = book.suras.find(s => s.n == (if outer-right { b.c } else { a.c }))
    let range = latin(text(weight: "bold", number-type: "lining", verse-ref(a, b)))
    let title = in-lang(P, size: 7.5pt, s.titles.first())
    set text(size: 7.5pt, fill: ink2, dir: ltr)
    stack(
      spacing: 1.5mm,
      grid(
        columns: (1fr, auto, 1fr),
        align: (left + bottom, center + bottom, right + bottom),
        ..(if outer-right { ([], title, range) } else { (range, title, []) }),
      ),
      line(length: 100%, stroke: 0.3pt + hair),
    )
  }
}
#let folio = context {
  let start = body-start()
  if start > 0 and here().page() >= start {
    align(center, latin(text(size: 7.5pt, fill: ink2, number-type: "lining", str(here().page()))))
  }
}
#let column-rule = context {
  let p = here().page()
  let start = body-start()
  if flow and start > 0 and p >= start {
    let lm = if calc.odd(p) == ltr-book { inside } else { outside }
    place(top + left, dx: lm + (W - inside - outside) / 2, dy: top-m, line(
      angle: 90deg,
      length: H - top-m - bottom-m,
      stroke: 0.25pt + hair,
    ))
  }
}

// No date: an edition built again from the same text is the same file, byte for byte.
#set document(title: book.title, author: book.authors, date: none)
#set text(
  font: (face(P).font, "Libertinus Serif"),
  size: face(P).size,
  lang: P.lang,
  dir: dir-of(P),
  hyphenate: true,
)
#set page(
  width: W,
  height: H,
  margin: (inside: inside, outside: outside, top: top-m, bottom: bottom-m),
  header: running-head,
  header-ascent: 3.2mm,
  footer: folio,
  footer-descent: 5mm,
  background: column-rule,
)
#set par(leading: face(P).lead, spacing: face(P).lead, justify: face(P).justify)
#show heading.where(level: 1): it => block(above: 0.5em, below: 0.5em, text(
  size: 13pt,
  weight: "regular",
  it.body,
))
#show heading.where(level: 2): none
// A note's lines are spaced as its script's are, or Nastaliq's would run together.
#set footnote.entry(
  separator: line(length: 18%, stroke: 0.3pt + hair),
  clearance: 0.8em,
  gap: face(P).lead,
  indent: 0em,
)
#show footnote.entry: set text(size: face(P).note)
#show footnote.entry: set par(first-line-indent: 0pt, leading: face(P).lead, spacing: face(P).lead)

// ---- the title, the notice, the suras

#page(header: none, footer: none, background: none, margin: (x: 18mm, top: 28mm, bottom: 18mm), {
  set align(center)
  set par(justify: false, leading: 0.6em, spacing: 0.6em)
  set text(font: "Libertinus Serif", lang: "en", dir: ltr, hyphenate: false)
  v(1fr)
  text(size: 30pt, tracking: 0.2em, "QURAN")
  v(1mm)
  text(size: 13pt, style: "italic", "The Final Testament")
  v(8mm)
  line(length: 12mm, stroke: 0.4pt)
  v(8mm)
  if P.key == "english" and L.len() == 1 {
    text(size: 9.5pt, tracking: 0.06em, smallcaps("Authorized English Version"))
  } else {
    // Plain text, not in-lang: a paragraph setting here would stack the names.
    L.map(l => text(font: (face(l).font, "Libertinus Serif"), size: 13pt, lang: l.lang, l.native)).join(h(0.5em) + sym.dot.c + h(0.5em))
  }
  if book.arabic {
    v(1.5mm)
    text(size: 9pt, style: "italic", "with the Arabic text")
  }
  v(8mm)
  text(size: 8.5pt, fill: ink2, "Translated from the original by")
  v(0.5mm)
  text(size: 11pt, "Rashad Khalifa, Ph.D.")
  for l in L.filter(l => l.credit != "") {
    v(3mm)
    text(size: 8.5pt, fill: ink2, "Translated into " + l.label + " by")
    v(0.5mm)
    text(size: 10pt, l.credit)
  }
  v(1.7fr)
})

// The publisher's page: who sets this edition, whose work it is, and where the credits are. It
// stands at the foot, in the interface face, and carries the mark and name the title page omits.
#let rights = link("https://wikisubmission.org/legal/rights", "wikisubmission.org/legal/rights")
#let site = link("https://wikisubmission.org", "wikisubmission.org")
#page(header: none, footer: none, background: none, {
  let ink-1 = black
  let ink-2 = rgb("#3c3c43")
  set par(justify: false, leading: 0.78em, spacing: 4mm, first-line-indent: 0pt)
  set text(font: "Inter", lang: "en", dir: ltr, size: 8pt, fill: ink-2, hyphenate: false)
  show strong: set text(weight: 600, fill: ink-1)
  show link: set text(fill: ink-2)
  v(1fr)
  image("/packages/ui/assets/logo.png", width: 9mm)
  v(5mm)
  [*Quran: The Final Testament.* #book.notice]
  parbreak()
  [This edition is set from the text kept and maintained at #site, with its sura titles, subtitles and footnotes. The translation is the work of its translator, and the typesetting is WikiSubmission's. See #rights for the rights and credits of what we hold.]
  parbreak()
  [WikiSubmission is a 501(c)(3) nonprofit. This file may be shared freely, whole and unchanged, and never sold.]
  parbreak()
  text(fill: rgb("#6c6c70"))[Edition #text(font: "DejaVu Sans Mono", size: 7.2pt, book.edition)]
})

// The suras in three columns, each beside the page it opens on.
#page(header: none, footer: none, background: none, {
  set par(justify: false, first-line-indent: 0pt)
  set text(hyphenate: false, size: 7.6pt)
  align(center, latin(text(size: 8pt, tracking: 0.16em, fill: ink2, "SURAS")))
  v(5mm)
  context {
    let hs = query(heading.where(level: 1))
    let n = book.suras.len()
    if hs.len() == n {
      let per = calc.ceil(n / 3)
      let cell(i) = if i < n {
        let s = book.suras.at(i)
        let at = hs.at(i).location()
        (
          latin(text(fill: ink2, number-type: "lining", str(s.n))),
          link(at, s.titles.first()),
          latin(text(fill: ink2, number-type: "lining", str(at.page()))),
        )
      } else { ([], [], []) }
      grid(
        columns: (1fr, 1fr, 1fr),
        column-gutter: 5mm,
        ..range(3).map(c => grid(
          columns: (5mm, 1fr, auto),
          column-gutter: 1.6mm,
          row-gutter: 0.68em,
          align: (end, start, end),
          ..range(per).map(r => cell(c * per + r)).flatten(),
        )),
      )
    }
  }
})

// The text opens on a right-hand page, as a book's does.
#pagebreak(to: "odd", weak: true)
#set page(columns: if flow { 2 } else { 1 })
#set columns(gutter: gutter)
#set par(first-line-indent: if flow { (amount: 0.9em, all: true) } else { 0pt })
#metadata(none)<body>
#for s in book.suras {
  untagged(if flow { flow-sura(s) } else { parallel-sura(s) })
}
