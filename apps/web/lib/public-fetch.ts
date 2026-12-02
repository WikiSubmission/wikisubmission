import { lookup } from "node:dns";
import { request } from "node:https";
import { isIP } from "node:net";
import { Readable } from "node:stream";

/** Whether an address is one a public file's host should never resolve to. */
export function privateAddress(address: string) {
  const v = isIP(address);
  if (v === 4) {
    const [a = 0, b = 0] = address.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (v === 6) {
    const x = address.toLowerCase();
    const mapped = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped?.[1]) return privateAddress(mapped[1]);
    return (
      x === "::" ||
      x === "::1" ||
      x.startsWith("fc") ||
      x.startsWith("fd") ||
      /^fe[89ab]/.test(x) ||
      x.startsWith("ff") ||
      x.startsWith("::ffff:")
    );
  }
  return true;
}

export type PublicResponse = {
  status: number;
  headers: Headers;
  body: ReadableStream<Uint8Array> | null;
};

const REDIRECTS = 4;

/**
 * An address this may connect to, or a refusal: https on its own port with no login, and no host
 * written as an inward address. The lookup below checks a name as it resolves, but Node does not
 * look up a host that is already a number, so a link that redirects to `https://10.0.0.5/` or
 * `https://[::1]/` is stopped here, at every hop.
 */
export function publicTarget(url: string | URL): URL {
  const at = new URL(url);
  if (at.protocol !== "https:" || at.username || at.password || (at.port && at.port !== "443"))
    throw new Error("refused");
  const host = at.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && privateAddress(host)) throw new Error("refused");
  return at;
}

/**
 * GET an https address on the public internet. The connection itself refuses a private,
 * loopback or link-local address, so a name that resolves inward (or is changed between a check
 * and the connect) is stopped where it counts, and an address written as a number is checked
 * before it (`publicTarget`). Redirects are followed by hand, a few hops, each through both checks
 * again; any other scheme or port is refused.
 */
export async function publicFetch(
  url: string,
  options: { timeout: number; hops?: number },
): Promise<PublicResponse> {
  const at = publicTarget(url);
  const res = await new Promise<import("node:http").IncomingMessage>((resolve, reject) => {
    const req = request(
      at,
      {
        method: "GET",
        timeout: options.timeout,
        lookup: (host, opts, done) =>
          lookup(host, { ...opts, all: true }, (err, found) => {
            if (err) return done(err, "", 4);
            const list = Array.isArray(found) ? found : [];
            if (!list.length || list.some((f) => privateAddress(f.address)))
              return done(new Error("refused") as NodeJS.ErrnoException, "", 4);
            const first = list[0];
            if (!first) return done(new Error("refused") as NodeJS.ErrnoException, "", 4);
            if (opts.all) return (done as unknown as (e: null, a: typeof list) => void)(null, list);
            done(null, first.address, first.family);
          }),
      },
      resolve,
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
  const status = res.statusCode ?? 0;
  const location = res.headers.location;
  if (status >= 300 && status < 400 && location) {
    res.resume();
    const hops = options.hops ?? 0;
    if (hops >= REDIRECTS) throw new Error("refused");
    return publicFetch(new URL(location, at).toString(), { ...options, hops: hops + 1 });
  }
  const headers = new Headers();
  for (const [k, v] of Object.entries(res.headers)) {
    if (typeof v === "string") headers.set(k, v);
  }
  return {
    status,
    headers,
    body: Readable.toWeb(res) as ReadableStream<Uint8Array>,
  };
}
