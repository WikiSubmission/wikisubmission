// Email without SES or a database: the template, the request SES is sent, and the pass that
// sends each member an announcement once, gives a throttled send back, and links the member's
// email choices by a token only its own row knows.
import { assertEquals, assertStringIncludes } from "@std/assert";
import { emailHtml, emailText, notifySettings } from "../_shared/contract/index.ts";
import {
  announcementEmail,
  brandFor,
  mailPass,
  messageAction,
  senderOf,
  unsubscribeToken,
} from "./mail.ts";
import { plan } from "./plan.ts";
import { sendEmail } from "./ses.ts";
import { tally } from "./worker.ts";

const brand = brandFor("https://wikisubmission.org");
const content = {
  subject: "The app is out",
  body: "First paragraph.\n\nSecond <one> & more.",
  action: { label: "Get the app", href: "/apps" },
  manage: "https://wikisubmission.org/email/preferences?token=t",
  recipient: "u1@x.org",
};

Deno.test("the template escapes, paragraphs, links and says how to choose", () => {
  const html = emailHtml(content, brand);
  assertStringIncludes(html, "Second &lt;one&gt; &amp; more.");
  assertStringIncludes(html, 'href="https://wikisubmission.org/apps"');
  // The home screen icon, on its own ground, so a dark client cannot lose it.
  assertStringIncludes(html, "https://wikisubmission.org/apple-touch-icon.png");
  // The button leaves the email, as the footer's address does.
  assertStringIncludes(html, ">Get the app&nbsp;&#8599;</a>");
  // A quiet footer: the site's address with its arrow, the way to every kind of email, whom it
  // was for and who sends it.
  assertStringIncludes(html, `>${brand.footer.homeLabel}&nbsp;&#8599;</a>`);
  assertStringIncludes(html, ">Manage emails&nbsp;&#8594;</a>");
  assertStringIncludes(
    html,
    "Email intended for u1@x.org.<br>WikiSubmission is a 501(c)(3) nonprofit.",
  );
  assertEquals(html.includes("border-radius:8px"), false);
  assertEquals(html.includes("Donate") || html.includes(">Unsubscribe<"), false);
  const text = emailText(content, brand);
  assertStringIncludes(text, "First paragraph.\n\nSecond <one> & more.");
  assertStringIncludes(text, "Get the app: https://wikisubmission.org/apps");
  assertStringIncludes(text, "Manage emails: https://wikisubmission.org/email/preferences?token=t");
  assertStringIncludes(text, "Email intended for u1@x.org.");
  // No button without a page.
  assertEquals(emailHtml({ ...content, action: null }, brand).includes('class="button"'), false);
});

Deno.test("SES is asked once, signed, with the one-click headers; a throttle may be tried again", async () => {
  let asked: { url: string; auth: string | null; body: Record<string, unknown> } | null = null;
  const fetcher = ((url: URL, init: RequestInit) => {
    asked = {
      url: String(url),
      auth: new Headers(init.headers).get("authorization"),
      body: JSON.parse(String(init.body)),
    };
    return Promise.resolve(new Response(JSON.stringify({ MessageId: "m1" }), { status: 200 }));
  }) as unknown as typeof fetch;
  const config = {
    accessKeyId: "AKID",
    secretAccessKey: "secret",
    region: "eu-north-1",
    from: "n@x.org",
  };
  const email = {
    to: "a@x.org",
    subject: "S",
    text: "T",
    html: "<p>H</p>",
    unsubscribe: "https://x.org/u",
  };
  assertEquals(await sendEmail(config, email, fetcher), { kind: "sent", id: "m1" });
  const call = asked as unknown as {
    url: string;
    auth: string;
    body: { Content: { Simple: { Headers: unknown } } };
  };
  assertEquals(call.url, "https://email.eu-north-1.amazonaws.com/v2/email/outbound-emails");
  assertStringIncludes(call.auth, "Credential=AKID/");
  assertEquals(call.body.Content.Simple.Headers, [
    { Name: "List-Unsubscribe", Value: "<https://x.org/u>" },
    { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" },
  ]);
  const busy = (() =>
    Promise.resolve(new Response("slow", { status: 429 }))) as unknown as typeof fetch;
  assertEquals((await sendEmail(config, email, busy)).kind === "failed", true);
  const refused = await sendEmail(config, email, (() =>
    Promise.resolve(new Response("bad", { status: 400 }))) as unknown as typeof fetch);
  assertEquals(refused.kind === "failed" && refused.retry, false);
});

Deno.test("an unsubscribe token is long, and only its hash is kept", async () => {
  const { token, hash } = await unsubscribeToken();
  assertEquals(token.length >= 43, true);
  assertEquals(/^\\x[0-9a-f]{64}$/.test(hash), true);
});

/** A database double for the pass: the tables it reads, and the email rows it writes. */
function fakeDb(t: {
  people: Array<{ id: string; email: string | null; role?: string }>;
  prefs?: Array<{ user_id: string; key: string; value: unknown }>;
  places?: Array<{ user_id: string; time_zone: string }>;
  news?: Array<Record<string, unknown>>;
  messages?: Array<Record<string, unknown>>;
  days?: Array<Record<string, unknown>>;
  emails?: Array<Record<string, unknown>>;
}) {
  const emails: Array<Record<string, unknown>> = t.emails ?? [];
  let ids = 0;
  const query = (table: string) => {
    const filters: Record<string, unknown> = {};
    let before: string | null = null;
    let op: "select" | "insert" | "update" | "delete" = "select";
    let payload: Record<string, unknown> = {};
    const answer = (): { data: unknown; error: unknown } => {
      if (table === "notification_announcements") return { data: t.news ?? [], error: null };
      if (table === "notification_messages") return { data: t.messages ?? [], error: null };
      if (table === "quran_days") return { data: t.days ?? [], error: null };
      if (table === "profiles")
        return {
          data: t.people.filter((p) => p.email).map((p) => ({ role: "member", ...p })),
          error: null,
        };
      if (table === "preferences") return { data: t.prefs ?? [], error: null };
      if (table === "practice_places") return { data: t.places ?? [], error: null };
      if (table === "notification_templates") return { data: [], error: null };
      if (op === "insert") {
        const dup = emails.some(
          (e) =>
            e.user_id === payload.user_id &&
            ((payload.announcement_id && e.announcement_id === payload.announcement_id) ||
              (payload.message_id && e.message_id === payload.message_id) ||
              (payload.day && e.day === payload.day) ||
              (payload.key && e.key === payload.key)),
        );
        if (dup) return { data: null, error: { code: "23505", message: "dup" } };
        const row = { id: `e${++ids}`, created_at: new Date().toISOString(), ...payload };
        emails.push(row);
        return { data: [{ id: row.id }], error: null };
      }
      if (op === "update") {
        for (const row of emails.filter(
          (e) =>
            Object.entries(filters).every(([k, v]) => e[k] === v) &&
            (before === null || String(e.created_at) < before),
        ))
          Object.assign(row, payload);
        return { data: null, error: null };
      }
      if (op === "delete") {
        const at = emails.findIndex((e) => e.id === filters.id);
        if (at >= 0) emails.splice(at, 1);
        return { data: null, error: null };
      }
      const rows = emails.filter((e) =>
        filters.announcement_id
          ? e.announcement_id === filters.announcement_id
          : e.day || e.key || e.message_id,
      );
      return { data: rows, error: null };
    };
    const q: Record<string, unknown> = {
      select: () => q,
      gte: () => q,
      lte: () => q,
      is: () => q,
      not: () => q,
      like: () => q,
      or: () => q,
      order: () => q,
      in: () => q,
      range: () => q,
      eq: (column: string, value: unknown) => {
        filters[column] = value;
        return q;
      },
      lt: (_column: string, value: string) => {
        before = value;
        return q;
      },
      insert: (value: Record<string, unknown>) => {
        op = "insert";
        payload = value;
        return q;
      },
      update: (value: Record<string, unknown>) => {
        op = "update";
        payload = value;
        return q;
      },
      delete: () => {
        op = "delete";
        return q;
      },
      // biome-ignore lint/suspicious/noThenProperty: the client's query builder is awaited as a thenable
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(answer()).then(resolve),
    };
    return q;
  };
  return { db: { from: query } as never, emails };
}

const config = { accessKeyId: "k", secretAccessKey: "s", region: "eu-north-1", from: "n@x.org" };
const sentTo = () => {
  const sent: Array<{ to: string; subject: string; unsubscribe?: string; html: string }> = [];
  const send = (email: { to: string; subject: string; unsubscribe?: string; html: string }) => {
    sent.push(email);
    return Promise.resolve({ kind: "sent" as const, id: "m" });
  };
  return { sent, send };
};
const NEWS = [
  { id: "a1", title: "S", body: "B", action_label: null, action_href: "/apps", audience: {} },
];

Deno.test("an announcement emails everyone with an address who has not opted out, once", async () => {
  const { db, emails } = fakeDb({
    people: [
      { id: "u1", email: "u1@x.org" },
      { id: "u2", email: "u2@x.org" },
      { id: "u3", email: null },
    ],
    prefs: [{ user_id: "u2", key: "email.announcements", value: false }],
    news: NEWS,
  });
  const { sent, send } = sentTo();
  const t = tally();
  await mailPass(db, new Date(), { config, brand, send, pauseMs: 0 }, t);
  assertEquals(
    sent.map((s) => s.to),
    ["u1@x.org"],
  );
  assertEquals(emails[0]?.status, "sent");
  // The row keeps what the email said, so the log reads it as it went.
  assertEquals(emails[0]?.subject, sent[0].subject);
  assertEquals(typeof emails[0]?.body, "string");
  assertStringIncludes(sent[0].unsubscribe ?? "", "/email/unsubscribe/one-click?token=");
  assertStringIncludes(sent[0].html, 'href="https://wikisubmission.org/apps"');
  assertEquals(t.sent, 1);
  await mailPass(db, new Date(), { config, brand, send, pauseMs: 0 }, tally());
  assertEquals(sent.length, 1);
});

Deno.test("a message emails its person alone, once, unless they turned Contributions email off", async () => {
  const messages = [
    {
      id: "m1",
      user_id: "u1",
      title: "You can edit Tucson",
      body: "Welcome",
      path: "/communities/tucson",
    },
    {
      id: "m2",
      user_id: "u2",
      title: "Permission request",
      body: "A request is waiting.",
      path: null,
    },
  ];
  const { db, emails } = fakeDb({
    people: [
      { id: "u1", email: "u1@x.org" },
      { id: "u2", email: "u2@x.org" },
      { id: "u3", email: "u3@x.org" },
    ],
    prefs: [{ user_id: "u2", key: "email.account", value: false }],
    messages,
  });
  const { sent, send } = sentTo();
  await mailPass(db, new Date(), { config, brand, send, pauseMs: 0 }, tally());
  assertEquals(
    sent.map((s) => [s.to, s.subject]),
    [["u1@x.org", "You can edit Tucson"]],
  );
  assertStringIncludes(sent[0].html, 'href="https://wikisubmission.org/communities/tucson"');
  assertStringIncludes(sent[0].html, "Open the community");
  assertEquals(emails[0]?.message_id, "m1");
  await mailPass(db, new Date(), { config, brand, send, pauseMs: 0 }, tally());
  assertEquals(sent.length, 1);
});

Deno.test("a message's button says where it leads", () => {
  assertEquals(messageAction(null), null);
  assertEquals(messageAction("/dashboard/organization/requests")?.label, "Review requests");
  assertEquals(messageAction("/dashboard/member/access")?.label, "Your permissions");
  assertEquals(messageAction("/quran")?.label, "Open");
});

Deno.test("a throttled send gives its row back for the next pass and stops this one", async () => {
  const { db, emails } = fakeDb({
    people: [
      { id: "u1", email: "u1@x.org" },
      { id: "u2", email: "u2@x.org" },
    ],
    news: NEWS,
  });
  let calls = 0;
  const send = () => {
    calls++;
    return Promise.resolve({ kind: "failed" as const, reason: "SES 429", retry: true });
  };
  await mailPass(db, new Date(), { config, brand, send, pauseMs: 0 }, tally());
  assertEquals(calls, 1);
  assertEquals(emails.length, 0);
});

Deno.test("the day's verse goes from 7 on the member's clock, as they chose, once a day", async () => {
  const words = {
    date: "2026-10-13",
    verse_id: "2:186",
    quran_verses: { english: "When My servants ask you about Me, I am always near." },
  };
  const { db, emails } = fakeDb({
    people: [
      { id: "u1", email: "u1@x.org" },
      { id: "u2", email: "u2@x.org" },
      { id: "u3", email: "u3@x.org" },
    ],
    prefs: [
      { user_id: "u1", key: "email.day.verse", value: true },
      { user_id: "u2", key: "email.day.verse", value: false },
      { user_id: "u3", key: "email.day.verse", value: true },
    ],
    // 14:00 UTC: 7 AM in Phoenix, 6 AM in Honolulu.
    places: [
      { user_id: "u1", time_zone: "America/Phoenix" },
      { user_id: "u3", time_zone: "Pacific/Honolulu" },
    ],
    days: [words],
  });
  const { sent, send } = sentTo();
  const now = new Date("2026-10-13T14:00:00Z");
  await mailPass(db, now, { config, brand, send, pauseMs: 0 }, tally());
  assertEquals(
    sent.map((s) => `${s.to} ${s.subject}`),
    ["u1@x.org Daily verse"],
  );
  assertStringIncludes(sent[0].html, "always near");
  assertStringIncludes(sent[0].html, "[2:186]</span> When My servants");
  assertStringIncludes(sent[0].html, "New York");
  assertStringIncludes(sent[0].html, "Read 2:186");
  // The verse leads the words kept, as the push carries it, so an edited day does not rewrite it.
  assertStringIncludes(String(emails[0]?.body), "[2:186] When My servants");
  await mailPass(db, now, { config, brand, send, pauseMs: 0 }, tally());
  assertEquals(sent.length, 1);
});

Deno.test("the sender carries the site's name", () => {
  assertEquals(
    senderOf("notifications@wikisubmission.org"),
    "WikiSubmission <notifications@wikisubmission.org>",
  );
  assertEquals(senderOf("Team <a@x.org>"), "Team <a@x.org>");
});

Deno.test("the heading may say more than the subject, and a note stands beneath the button", () => {
  const html = emailHtml(
    {
      ...content,
      subject: "Prayer times reminder",
      title: "Noon prayer coming up",
      note: "Tucson",
    },
    brand,
  );
  assertStringIncludes(html, ">Noon prayer coming up</td>");
  assertStringIncludes(html, "<title>Prayer times reminder</title>");
  // The city follows the pin the site serves, since mail clients draw no SVG.
  assertStringIncludes(html, 'src="https://wikisubmission.org/email/location.png"');
  assertStringIncludes(html, "&nbsp;Tucson</td>");
});

Deno.test("a prayer by email goes once as it falls due, under one subject", async () => {
  const tucson = {
    user_id: "u1",
    label: "Tucson",
    latitude: 32.2226,
    longitude: -110.9747,
    time_zone: "America/Phoenix",
  };
  const place = {
    label: "Tucson",
    latitude: 32.2226,
    longitude: -110.9747,
    timeZone: "America/Phoenix",
  };
  const settings = notifySettings(() => undefined);
  for (const k of Object.keys(settings.streams))
    if (!k.startsWith("prayer.")) settings.streams[k] = false;
  const start = new Date("2026-10-13T12:00:00Z");
  const next = plan({ settings, place, hour12: true, locale: "en-US", now: start, days: [] })[0];
  const now = new Date(Date.parse(next.due_at) + 60_000);
  const { db } = fakeDb({
    people: [
      { id: "u1", email: "u1@x.org" },
      { id: "u2", email: "u2@x.org" },
    ],
    prefs: [{ user_id: "u1", key: "email.prayer", value: true }],
    places: [tucson],
  });
  const { sent, send } = sentTo();
  await mailPass(db, now, { config, brand, send, pauseMs: 0 }, tally());
  assertEquals(
    sent.map((s) => `${s.to} ${s.subject}`),
    ["u1@x.org Prayer times reminder"],
  );
  // What is coming heads it, how long until it beneath, the city at its foot.
  assertStringIncludes(sent[0].html, "prayer coming up</td>");
  assertStringIncludes(sent[0].html, " left (");
  assertStringIncludes(sent[0].html, "&nbsp;Tucson</td>");
  assertStringIncludes(sent[0].html, "/email/preferences?token=");
  await mailPass(db, now, { config, brand, send, pauseMs: 0 }, tally());
  assertEquals(sent.length, 1);
});

Deno.test("a refused send is failed with SES's error type alone, and the pass goes on", async () => {
  const { db, emails } = fakeDb({
    people: [
      { id: "u1", email: "u1@x.org" },
      { id: "u2", email: "u2@x.org" },
    ],
    news: NEWS,
  });
  const sent: string[] = [];
  const send = (email: { to: string }) => {
    sent.push(email.to);
    return Promise.resolve(
      email.to === "u1@x.org"
        ? { kind: "failed" as const, reason: "SES 400: MessageRejected", retry: false }
        : { kind: "sent" as const, id: "m" },
    );
  };
  const t = tally();
  await mailPass(db, new Date(), { config, brand, send, pauseMs: 0 }, t);
  assertEquals(sent, ["u1@x.org", "u2@x.org"]);
  assertEquals(
    emails.map((e) => e.status),
    ["failed", "sent"],
  );
  assertEquals(emails[0]?.error, "SES 400: MessageRejected");
  assertEquals([t.sent, t.failed], [1, 1]);
  // Failed is final: the next pass does not try that member again.
  await mailPass(db, new Date(), { config, brand, send, pauseMs: 0 }, tally());
  assertEquals(sent.length, 2);
});

Deno.test("SES's error keeps its type and drops its message", async () => {
  const config = { accessKeyId: "k", secretAccessKey: "s", region: "eu-north-1", from: "n@x.org" };
  const email = { to: "a@x.org", subject: "S", text: "T", html: "H" };
  const rejected = await sendEmail(config, email, (() =>
    Promise.resolve(
      new Response(JSON.stringify({ message: "Email address is not verified: a@x.org" }), {
        status: 400,
        headers: { "x-amzn-ErrorType": "MessageRejected:http://internal.amazon.com/coral/" },
      }),
    )) as unknown as typeof fetch);
  assertEquals(rejected, { kind: "failed", reason: "SES 400: MessageRejected", retry: false });
  const typed = await sendEmail(config, email, (() =>
    Promise.resolve(
      new Response(JSON.stringify({ __type: "com.amazon#AccountSuspendedException" }), {
        status: 400,
      }),
    )) as unknown as typeof fetch);
  assertEquals(typed.kind === "failed" && typed.reason, "SES 400: AccountSuspendedException");
});

Deno.test("an email is sent under the configuration set when one is named", async () => {
  let body: Record<string, unknown> = {};
  const fetcher = ((_url: URL, init: RequestInit) => {
    body = JSON.parse(String(init.body));
    return Promise.resolve(new Response(JSON.stringify({ MessageId: "m" }), { status: 200 }));
  }) as unknown as typeof fetch;
  const email = { to: "a@x.org", subject: "S", text: "T", html: "H" };
  await sendEmail(config, email, fetcher);
  assertEquals("ConfigurationSetName" in body, false);
  await sendEmail({ ...config, configurationSet: "notify" }, email, fetcher);
  assertEquals(body.ConfigurationSetName, "notify");
});

Deno.test("a worker that died mid-send leaves its row, failed after ten minutes, never resent", async () => {
  // The row was written and the worker stopped before SES answered.
  const { db, emails } = fakeDb({
    people: [{ id: "u1", email: "u1@x.org" }],
    news: NEWS,
    emails: [
      {
        id: "old",
        user_id: "u1",
        announcement_id: "a1",
        status: "sending",
        created_at: "2026-10-13T11:00:00.000Z",
      },
    ],
  });
  const { sent, send } = sentTo();
  await mailPass(
    db,
    new Date("2026-10-13T11:05:00Z"),
    { config, brand, send, pauseMs: 0 },
    tally(),
  );
  assertEquals(emails[0]?.status, "sending");
  await mailPass(
    db,
    new Date("2026-10-13T11:11:00Z"),
    { config, brand, send, pauseMs: 0 },
    tally(),
  );
  assertEquals(emails[0]?.status, "failed");
  assertEquals(sent.length, 0);
});

Deno.test("a member whose zone the runtime refuses is an error of their own", async () => {
  const at = (user_id: string, time_zone: string) => ({
    user_id,
    label: "Tucson",
    latitude: 32.2226,
    longitude: -110.9747,
    time_zone,
  });
  const place = {
    label: "Tucson",
    latitude: 32.2226,
    longitude: -110.9747,
    timeZone: "America/Phoenix",
  };
  const settings = notifySettings(() => undefined);
  for (const k of Object.keys(settings.streams))
    if (!k.startsWith("prayer.")) settings.streams[k] = false;
  const start = new Date("2026-10-13T12:00:00Z");
  const next = plan({ settings, place, hour12: true, locale: "en-US", now: start, days: [] })[0];
  const now = new Date(Date.parse(next.due_at) + 60_000);
  const { db } = fakeDb({
    people: [
      { id: "u1", email: "u1@x.org" },
      { id: "u2", email: "u2@x.org" },
      { id: "u3", email: "u3@x.org" },
    ],
    prefs: ["u1", "u2", "u3"].map((user_id) => ({ user_id, key: "email.prayer", value: true })),
    // `posix/` and `right/` names are in pg_timezone_names but refused by Intl (Node refuses
    // `Factory` too; Deno's ICU takes it).
    places: [
      at("u1", "America/Phoenix"),
      at("u2", "posix/America/Phoenix"),
      at("u3", "America/Phoenix"),
    ],
  });
  const { sent, send } = sentTo();
  const t = tally();
  await mailPass(db, now, { config, brand, send, pauseMs: 0 }, t);
  assertEquals(
    sent.map((s) => s.to),
    ["u1@x.org", "u3@x.org"],
  );
  assertEquals(t.errors.length, 1);
  assertStringIncludes(t.errors[0] ?? "", "email u2");
});

Deno.test("a call to action links only to the site or an https address", () => {
  const to = (href: string) => ({ ...content, action: { label: "Go", href } });
  for (const bad of ["javascript:alert(1)", "http://x.org", "mailto:a@x.org", "data:text/html,x"]) {
    assertEquals(emailHtml(to(bad), brand).includes('class="button"'), false, bad);
    assertEquals(emailText(to(bad), brand).includes("Go:"), false, bad);
  }
  assertStringIncludes(emailHtml(to("https://x.org/a"), brand), 'href="https://x.org/a"');
  assertStringIncludes(emailText(to("/apps"), brand), "Go: https://wikisubmission.org/apps");
});

Deno.test("an announcement's email says its own words, and an older one the notification's", () => {
  const push = {
    title: "Hello",
    body: "Short.",
    action_href: "/apps",
    action_label: "Get the app",
  };
  const none = {
    email_subject: null,
    email_title: null,
    email_body: null,
    email_action_href: null,
    email_action_label: null,
  };
  assertEquals(
    announcementEmail({
      ...push,
      email_subject: "News from WikiSubmission",
      email_title: "A longer heading",
      email_body: "The whole letter.",
      email_action_href: "https://www.wikisubmission.org",
      email_action_label: null,
    }),
    {
      subject: "News from WikiSubmission",
      title: "A longer heading",
      body: "The whole letter.",
      action: { label: "Read more", href: "https://www.wikisubmission.org" },
    },
  );
  assertEquals(announcementEmail({ ...push, ...none }), {
    subject: "Hello",
    body: "Short.",
    action: { label: "Get the app", href: "/apps" },
  });
});
