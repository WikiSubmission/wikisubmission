/**
 * The policy the site is being held to before it is enforced: every kind of thing a page loads,
 * from the site itself and the few places named here. It goes out as
 * `Content-Security-Policy-Report-Only`, so a browser loads everything as before and says what
 * the policy would have refused, in its console and, where Sentry is configured, to Sentry. The
 * enforced policy beside it (`next.config.ts`) covers scripts and framing alone. When the reports
 * run dry, these directives move into it.
 *
 * Plain inputs, since `next.config.ts` reads the environment and this only composes.
 */
export interface PolicySources {
  /** The Supabase gateway: the API, Storage's pictures and recordings, and its socket. */
  supabaseUrl: string;
  /** The ai service the chat and the overviews call from the browser. */
  aiUrl: string;
  /** Sentry's DSN, or empty where nothing is reported. */
  sentryDsn: string;
  /** The script directives of the enforced policy, so the two agree on scripts. */
  scripts: string;
  /** Development also talks to the dev server's own socket. */
  development: boolean;
  /**
   * Whether a browser sends its reports to Sentry. A report carries the page's whole address,
   * which no filter of ours sees, so a private page (`PRIVATE_PAGES`) sends none.
   */
  reports?: boolean;
}

/**
 * The pages whose address names something private: a shared chat's link, an email's token, a
 * sign-in's code, a contributor's or an admin's work. Their policy reports nowhere.
 */
export const PRIVATE_PAGES = ["/chat/:path+", "/email/:path*", "/auth/:path*", "/dashboard/:path*"];

const origin = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
};

/** Where Sentry takes a browser's policy reports for the project a DSN names. */
export function sentryReportUri(dsn: string): string {
  try {
    const url = new URL(dsn);
    const project = url.pathname.replace(/^\/+|\/+$/g, "");
    if (!url.username || !project) return "";
    return `${url.protocol}//${url.host}/api/${project}/security/?sentry_key=${url.username}`;
  } catch {
    return "";
  }
}

export function reportOnlyPolicy(sources: PolicySources): string {
  const supabase = origin(sources.supabaseUrl);
  const socket = supabase.replace(/^http/, "ws");
  const ai = origin(sources.aiUrl);
  const sentry = origin(sources.sentryDsn);
  const report = sources.reports === false ? "" : sentryReportUri(sources.sentryDsn);
  const list = (...parts: string[]) => parts.filter(Boolean).join(" ");
  return [
    "default-src 'self'",
    sources.scripts,
    // React writes styles inline, and so does the theme's first paint.
    "style-src 'self' 'unsafe-inline'",
    // Storage's pictures, a sign-in provider's own picture of a person, the flags and the
    // status badge; data and blob for what the page draws itself. A community's picture and a
    // recording's still are content kept as an address, and today those addresses are Unsplash's
    // and YouTube's: a picture linked from anywhere else shows up in the reports.
    list(
      "img-src 'self' data: blob:",
      supabase,
      "https://*.googleusercontent.com",
      "https://flagcdn.com",
      "https://badge.uptimerobot.com",
      "https://images.unsplash.com",
      "https://plus.unsplash.com",
      "https://i.ytimg.com",
    ),
    list("media-src 'self' blob:", supabase),
    "font-src 'self' data:",
    list("connect-src 'self'", supabase, socket, ai, sentry, sources.development ? "ws:" : ""),
    // The PDF reader frames the site's own file, and its decoder runs as a worker from a blob.
    "frame-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    report ? `report-uri ${report}` : "",
  ]
    .filter(Boolean)
    .join("; ");
}
