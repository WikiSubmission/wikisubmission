// Amazon SES's v2 SendEmail, signed with AWS Signature Version 4 through WebCrypto, so the worker
// carries no SDK. One call sends one email: a subject, a text and an HTML part, and the headers a
// mail client reads to unsubscribe in one click (RFC 8058).

import { hex, sha256Hex } from "../_shared/hash.ts";

export interface SesConfig {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  from: string;
  /**
   * The SES configuration set each email is sent under (SES_CONFIGURATION_SET), whose event
   * destination reports bounces and complaints. Without it SES applies the account's defaults.
   */
  configurationSet?: string;
}

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** The address a mail client posts to for a one-click unsubscribe. */
  unsubscribe?: string;
}

export type SesResult =
  | { kind: "sent"; id: string }
  | { kind: "failed"; reason: string; retry: boolean };

const encoder = new TextEncoder();
async function hmac(key: ArrayBuffer, text: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return crypto.subtle.sign("HMAC", k, encoder.encode(text));
}

/** The request's headers, signed for SES in the config's region at `now`. */
export async function signedHeaders(
  config: SesConfig,
  url: URL,
  body: string,
  now: Date,
  method: "GET" | "POST" = "POST",
): Promise<Record<string, string>> {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const day = amzDate.slice(0, 8);
  const payloadHash = await sha256Hex(body);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    host: url.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  const names = Object.keys(headers).sort();
  const canonical = [
    method,
    url.pathname,
    "",
    ...names.map((n) => `${n}:${headers[n]}`),
    "",
    names.join(";"),
    payloadHash,
  ].join("\n");
  const scope = `${day}/${config.region}/ses/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256Hex(canonical)].join("\n");
  let key = encoder.encode(`AWS4${config.secretAccessKey}`).buffer as ArrayBuffer;
  for (const part of [day, config.region, "ses", "aws4_request"]) key = await hmac(key, part);
  const signature = hex(await hmac(key, toSign));
  const { host: _host, ...sent } = headers;
  return {
    ...sent,
    authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}`,
  };
}

/** Sends one email. A throttle or a fault on SES's side may be tried again; anything else not. */
export async function sendEmail(
  config: SesConfig,
  email: OutgoingEmail,
  fetcher: typeof fetch = fetch,
  now: Date = new Date(),
): Promise<SesResult> {
  const url = new URL(`https://email.${config.region}.amazonaws.com/v2/email/outbound-emails`);
  const headers = email.unsubscribe
    ? [
        { Name: "List-Unsubscribe", Value: `<${email.unsubscribe}>` },
        { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" },
      ]
    : [];
  const body = JSON.stringify({
    ...(config.configurationSet ? { ConfigurationSetName: config.configurationSet } : {}),
    FromEmailAddress: config.from,
    Destination: { ToAddresses: [email.to] },
    Content: {
      Simple: {
        Subject: { Data: email.subject, Charset: "UTF-8" },
        Body: {
          Text: { Data: email.text, Charset: "UTF-8" },
          Html: { Data: email.html, Charset: "UTF-8" },
        },
        ...(headers.length ? { Headers: headers } : {}),
      },
    },
  });
  let res: Response;
  try {
    res = await fetcher(url, {
      method: "POST",
      headers: await signedHeaders(config, url, body, now),
      body,
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    return { kind: "failed", reason: `SES could not be reached: ${String(error)}`, retry: true };
  }
  const text = await res.text();
  if (res.ok) {
    const id = (JSON.parse(text || "{}") as { MessageId?: string }).MessageId ?? "";
    return { kind: "sent", id };
  }
  return {
    kind: "failed",
    reason: `SES ${res.status}${errorType(res, text)}`,
    retry: res.status === 429 || res.status >= 500,
  };
}

/**
 * The kind of error SES names (`MessageRejected`), never its message, which can quote the address.
 * It is read from the x-amzn-ErrorType header, or the body's `__type`, without the URL after it.
 */
function errorType(res: Response, text: string): string {
  let type = res.headers.get("x-amzn-errortype") ?? "";
  if (!type) {
    try {
      type = String((JSON.parse(text) as { __type?: unknown }).__type ?? "");
    } catch {
      type = "";
    }
  }
  const name = type.split(/[:#]/).find((part) => /^[A-Za-z]+$/.test(part)) ?? "";
  return name ? `: ${name}` : "";
}
