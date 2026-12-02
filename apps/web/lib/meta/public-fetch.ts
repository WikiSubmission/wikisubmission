import { lookup } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

/*
 * A file read from an address someone typed into the dashboard, fetched by the server. The server
 * sits inside the host's network, so such a read reaches only the public internet: a name, over
 * https on its own port, that resolves to public addresses alone. The addresses checked are the
 * ones connected to (the check is the connection's own lookup), so a name that answers twice
 * differently gains nothing. A redirect is not followed, and the body is counted as it arrives.
 */

const closed = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  closed.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  ["::", 127],
  ["64:ff9b::", 96],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  closed.addSubnet(net, bits, "ipv6");

/** Whether an address is on the public internet: none of the private, local or reserved ranges. */
export function publicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !closed.check(address, "ipv4");
  if (family !== 6) return false;
  // An IPv4 address written as IPv6 is judged as the IPv4 address it is.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped?.[1]) return publicAddress(mapped[1]);
  if (/^::ffff:/i.test(address)) return false;
  return !closed.check(address, "ipv6");
}

/** The connection's lookup: the name's addresses, refused whole if any is not public. */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    const found = addresses as Array<{ address: string; family: number }>;
    const first = found[0];
    if (!first || !found.every((a) => publicAddress(a.address)))
      return callback(new Error(`${hostname} is not a public address`), "", 0);
    if (options.all) return callback(null, found);
    callback(null, first.address, first.family);
  });
};

/**
 * The bytes at a public https address, or undefined where it is not one, does not answer 200
 * within `ms`, or is larger than `bytes`.
 */
export function publicBytes(
  address: string,
  { ms, bytes }: { ms: number; bytes: number },
): Promise<Buffer | undefined> {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return Promise.resolve(undefined);
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (url.protocol !== "https:" || url.port || url.username || url.password || isIP(host))
    return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const req = request(
      url,
      { lookup: publicLookup, signal: AbortSignal.timeout(ms), headers: { accept: "image/*" } },
      (res) => {
        const declared = Number(res.headers["content-length"] ?? 0);
        if (res.statusCode !== 200 || declared > bytes) {
          res.destroy();
          return resolve(undefined);
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.byteLength;
          if (size > bytes) {
            res.destroy();
            return resolve(undefined);
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve(Buffer.concat(chunks)));
        res.on("error", () => resolve(undefined));
      },
    );
    req.on("error", () => resolve(undefined));
    req.end();
  });
}
