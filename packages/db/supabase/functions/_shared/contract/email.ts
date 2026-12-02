// An email as it is sent and as the composer previews it: one template, so the preview is the
// email. The brand (the site's name, address, logo and status, and its colors from the
// design tokens) is handed in, so this file holds no value of its own: the worker and the web app
// each build it from @ws/tokens and @ws/site with `emailBrand`. Mail clients read neither CSS
// variables nor web fonts, so the colors are written inline and the type is the system's, as the
// site's is. A dark client takes the dark colors through prefers-color-scheme where it honors it;
// one that does not reads the light email, which stays legible either way.

/** The tokens the template reads, as tokens.json holds them. */
interface ColorPair {
  light: string;
  dark: string;
}
export interface EmailTokens {
  /** The faces by role; scripture is set in the voice, as the site sets it. */
  face: Record<"voice", { stack: string }>;
  color: Record<"page" | "band" | "panel" | "ink-1" | "ink-2" | "hairline-1" | "accent", ColorPair>;
}

/** What the brand is built from: the site map's name, address, logo and status. */
export interface EmailSite {
  name: string;
  url: string;
  /**
   * The mark at the head: the home screen icon, on its own opaque ground, since a dark client
   * darkens the page around a picture and the pencil drawing on a clear ground would vanish.
   */
  logo: string;
  /** "501(c)(3) nonprofit". */
  status: string;
  /** The canonical address the footer names, where the site's links may be served from elsewhere. */
  home: string;
}

/**
 * The pin before a city, as a picture the web app serves (mail clients draw no SVG), in the third
 * ink, which reads on a light page and on one a dark client darkens around it.
 */
export const EMAIL_PIN_PATH = "/email/location.png";

export interface EmailBrand {
  name: string;
  /** The site's origin, "https://wikisubmission.org". */
  url: string;
  /** The logo's full address. */
  logo: string;
  /** The pin's full address (EMAIL_PIN_PATH). */
  pin: string;
  /** The face scripture is set in: the site's voice, its serif. */
  scripture: string;
  /** The footer: the canonical address, its label, then who sends it. */
  footer: { home: string; homeLabel: string; note: string };
  colors: Record<
    "page" | "panel" | "ink" | "muted" | "hairline" | "accent" | "onAccent",
    ColorPair
  >;
}

/** The brand from the design tokens and the site map. */
export function emailBrand(tokens: EmailTokens, site: EmailSite): EmailBrand {
  const c = tokens.color;
  const url = site.url.replace(/\/$/, "");
  return {
    name: site.name,
    url,
    logo: site.logo.startsWith("http") ? site.logo : `${url}${site.logo}`,
    pin: `${url}${EMAIL_PIN_PATH}`,
    scripture: tokens.face.voice.stack,
    footer: {
      home: site.home,
      homeLabel: site.home.replace(/^https?:\/\//, "").replace(/\/$/, ""),
      note: `${site.name} is a ${site.status}.`,
    },
    colors: {
      page: c.band,
      panel: c.panel,
      ink: c["ink-1"],
      muted: c["ink-2"],
      hairline: c["hairline-1"],
      accent: c.accent,
      // The button's label sits on the accent: the page's color reads on it in both appearances.
      onAccent: c.page,
    },
  };
}

/** What an email says: a subject, paragraphs, and a button to the page it opens, if any. */
export interface EmailContent {
  subject: string;
  /** The heading inside the email, where it says more than the subject ("Noon prayer coming up"). */
  title?: string | null;
  /** Plain text; a blank line starts a paragraph. */
  body: string;
  /** A verse leading the letter, its reference before it, set as the site sets scripture. */
  verse?: { key: string; text: string } | null;
  /** The button's label, and the site path or full address it opens. */
  action?: { label: string; href: string } | null;
  /** A line beneath the button in the footnote's size: the city a prayer's time is for. */
  note?: string | null;
  /** The page of the member's email choices, every kind, for an email someone chose to take. */
  manage: string | null;
  /** The address it was sent to, named at the foot. */
  recipient?: string | null;
}

export const MAX_EMAIL_SUBJECT = 80;
export const MAX_EMAIL_BODY = 3000;

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const paragraphs = (body: string) =>
  body
    .trim()
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

/** A call to action's address: a page on the site, or an https address; anything else, none. */
const href = (brand: EmailBrand, to: string): string | null =>
  to.startsWith("/") ? `${brand.url}${to}` : to.startsWith("https://") ? to : null;

/** The footer's way to the page of email choices. */
export const MANAGE = "Manage emails";

const FONT =
  "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** The email as HTML, with every color inline and the dark ones for clients that take them. */
export function emailHtml(content: EmailContent, brand: EmailBrand): string {
  const c = brand.colors;
  const link = content.action ? href(brand, content.action.href) : null;
  const action =
    content.action && link
      ? // The up-right arrow, as on the footer's address: the button leaves the email for the site.
        `<tr><td style="padding:8px 0 4px"><a href="${escapeHtml(link)}" class="button" style="display:inline-block;background:${c.accent.light};color:${c.onAccent.light};font-family:${FONT};font-size:16px;font-weight:600;line-height:20px;text-decoration:none;padding:12px 22px;border-radius:999px">${escapeHtml(content.action.label)}&nbsp;&#8599;</a></td></tr>`
      : "";
  const note = content.note
    ? `<tr><td class="muted" style="padding:14px 0 4px;font-family:${FONT};font-size:13px;line-height:18px;color:${c.muted.light}"><img src="${escapeHtml(brand.pin)}" width="14" height="14" alt="" style="display:inline-block;vertical-align:-2px;border:0">&nbsp;${escapeHtml(content.note)}</td></tr>`
    : "";
  const verse = content.verse
    ? `<tr><td class="ink" style="padding:0 0 18px;font-family:${brand.scripture.replace(/"/g, "'")};font-size:19px;line-height:29px;color:${c.ink.light}"><span class="muted" style="color:${c.muted.light}">[${escapeHtml(content.verse.key)}]</span> ${escapeHtml(content.verse.text)}</td></tr>`
    : "";
  const body = paragraphs(content.body)
    .map(
      (p) =>
        `<tr><td class="ink" style="padding:0 0 16px;font-family:${FONT};font-size:16px;line-height:24px;color:${c.ink.light}">${escapeHtml(p).replace(/\n/g, "<br>")}</td></tr>`,
    )
    .join("");
  // The footer stays quiet: the site's address, the way to choose which emails come, then whom it
  // was for and who sends it.
  // The site's address with the up-right arrow, as a link that leaves the email reads on the site.
  const home = `<a href="${escapeHtml(brand.footer.home)}" class="muted" style="color:${c.muted.light};text-decoration:none;font-weight:600">${escapeHtml(brand.footer.homeLabel)}&nbsp;&#8599;</a>`;
  const manage = content.manage
    ? `<tr><td style="padding:0 4px 4px;font-family:${FONT};font-size:13px;line-height:20px"><a href="${escapeHtml(content.manage)}" class="muted" style="color:${c.muted.light};text-decoration:underline">${MANAGE}&nbsp;&#8594;</a></td></tr>`
    : "";
  const sentTo = content.recipient
    ? `Email intended for ${escapeHtml(content.recipient)}.<br>`
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(content.subject)}</title>
<style>
@media (prefers-color-scheme: dark) {
  .page { background:${c.page.dark} !important; }
  .panel { background:${c.panel.dark} !important; border-color:${c.hairline.dark} !important; }
  .rule { border-color:${c.hairline.dark} !important; }
  .ink { color:${c.ink.dark} !important; }
  .muted { color:${c.muted.dark} !important; }
  .button { background:${c.accent.dark} !important; color:${c.onAccent.dark} !important; }
}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:${c.page.light}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="page" style="background:${c.page.light}">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 20px"><a href="${escapeHtml(brand.url)}" style="text-decoration:none"><img src="${escapeHtml(brand.logo)}" width="24" height="24" alt="${escapeHtml(brand.name)}" style="display:inline-block;vertical-align:middle;border:0;border-radius:6px"></a>&nbsp; <span class="ink" style="vertical-align:middle;font-family:${FONT};font-size:17px;font-weight:600;color:${c.ink.light}">${escapeHtml(brand.name)}</span></td></tr>
<tr><td class="panel" style="background:${c.panel.light};border:1px solid ${c.hairline.light};border-radius:20px;padding:28px 28px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td class="ink" style="padding:0 0 16px;font-family:${FONT};font-size:22px;line-height:28px;font-weight:700;color:${c.ink.light}">${escapeHtml(content.title || content.subject)}</td></tr>
${verse}${body}${action}${note}
</table>
</td></tr>
<tr><td style="padding:28px 4px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="rule" style="border-top:1px solid ${c.hairline.light};font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>
<tr><td style="padding:16px 4px 4px;font-family:${FONT};font-size:13px;line-height:20px">${home}</td></tr>
${manage}<tr><td class="muted" style="padding:0 4px;font-family:${FONT};font-size:12px;line-height:18px;color:${c.muted.light}">${sentTo}${escapeHtml(brand.footer.note)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** The same email as plain text, for clients that want it and for the multipart's other half. */
export function emailText(content: EmailContent, brand: EmailBrand): string {
  const link = content.action ? href(brand, content.action.href) : null;
  return [
    content.title || content.subject,
    "",
    content.verse ? `[${content.verse.key}] ${content.verse.text}\n` : "",
    paragraphs(content.body).join("\n\n"),
    content.action && link ? `\n${content.action.label}: ${link}` : "",
    content.note ? `\n${content.note}` : "",
    "",
    "--",
    `${brand.name}, ${brand.footer.home}`,
    content.manage ? `${MANAGE}: ${content.manage}` : "",
    content.recipient ? `Email intended for ${content.recipient}.` : "",
    brand.footer.note,
  ]
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n")
    .trim();
}
