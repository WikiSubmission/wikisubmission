/**
 * Who is asking, for a limit kept per caller. One module for the web app, which reaches it
 * through @ws/db, and the ai service, which keyed its own limits the same way in a copy of this
 * code; a change here reaches both.
 */

/**
 * Cloudflare's published ranges (cloudflare.com/ips), which front the site. A request whose last
 * hop is one of them came through Cloudflare, so its cf-connecting-ip is the reader's own address;
 * from anywhere else that header is whatever the caller wrote.
 */
const CLOUDFLARE = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
];

/** An address as its bits, IPv4 in 32 and IPv6 in 128; null when it is neither. */
function bits(address: string): bigint | null {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(address)) {
    const parts = address.split(".").map(Number);
    if (parts.some((n) => n > 255)) return null;
    return parts.reduce((acc, n) => (acc << 8n) | BigInt(n), 0n);
  }
  if (!address.includes(":")) return null;
  const [head = "", tail = "", ...rest] = address.split("::");
  if (rest.length) return null;
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const missing = 8 - left.length - right.length;
  if (missing < 0 || (!address.includes("::") && missing !== 0)) return null;
  const groups = [...left, ...Array(missing).fill("0"), ...right];
  if (groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(Number.parseInt(g, 16)), 0n);
}

/**
 * The addresses a request has when it comes through the server's own Cloudflare Tunnel. The
 * connector runs on the host and reaches the proxy's published port, which Docker hands on from a
 * network's gateway (10.0.1.1 as it stands today), or from loopback. A container on the
 * server reaching the proxy directly comes from its own address, never a gateway's, so it is not
 * believed; the firewall lets nothing else reach the port. The gateway is known by its shape and
 * not by a configured address on purpose: only a program on the server itself could pass for it,
 * and a wrong address in a setting would give every reader one key.
 */
const LOOPBACK = ["127.0.0.0/8", "::1/128"];
const PRIVATE = ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"];

const ranges = (cidrs: string[]) =>
  cidrs.map((cidr) => {
    const [base = "", size = "0"] = cidr.split("/");
    const width = base.includes(":") ? 128 : 32;
    return { width, prefix: Number(size), base: bits(base) ?? 0n };
  });

const RANGES = ranges(CLOUDFLARE);
const LOOPBACK_RANGES = ranges(LOOPBACK);
const PRIVATE_RANGES = ranges(PRIVATE);

function within(address: string, list: ReturnType<typeof ranges>): boolean {
  const value = bits(address);
  if (value === null) return false;
  const width = address.includes(":") ? 128 : 32;
  return list.some((r) => {
    if (r.width !== width) return false;
    const shift = BigInt(width - r.prefix);
    return value >> shift === r.base >> shift;
  });
}

/** Whether an address is one of Cloudflare's. */
export function fromCloudflare(address: string): boolean {
  return within(address, RANGES);
}

/** Whether an address is the server's own tunnel connector's: loopback, or a Docker gateway (x.y.z.1). */
export function fromTunnel(address: string): boolean {
  const plain = address.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, "");
  if (within(plain, LOOPBACK_RANGES)) return true;
  return plain.endsWith(".1") && within(plain, PRIVATE_RANGES);
}

/**
 * The address a caller is counted by: an IPv4 address whole, and an IPv6 one by its /64, the
 * block one home or one phone is handed, so a caller cannot rotate through it. An IPv4 address
 * written as IPv6 (::ffff:1.2.3.4) is the IPv4 one.
 */
export function addressKey(address: string): string {
  const bare = address.split("%")[0] ?? address;
  const mapped = bare.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (mapped?.[1]) return mapped[1];
  const value = bare.includes(":") ? bits(bare) : null;
  if (value === null) return address;
  const head = value >> 64n;
  const groups = [48n, 32n, 16n, 0n].map((shift) => ((head >> shift) & 0xffffn).toString(16));
  return `${groups.join(":")}::/64`;
}

/** What reads a request's headers, as the Fetch Headers do, without naming that type here. */
export interface HeaderReader {
  get(name: string): string | null;
}

/**
 * Who is asking, as far as the connection tells: the last hop of x-forwarded-for, which is the
 * address the host's proxy itself saw (a caller can write the earlier hops), else the address
 * the connection came from, where the runtime knows it. When that hop is Cloudflare's, or the
 * server's own tunnel, the reader is behind Cloudflare and cf-connecting-ip names them;
 * otherwise every reader at one Cloudflare location, or every reader, would share a key.
 */
export function callerAddress(headers: HeaderReader, connection?: string): string {
  const hop = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || connection;
  const reader = headers.get("cf-connecting-ip")?.trim();
  if (hop && reader && (fromCloudflare(hop) || fromTunnel(hop))) return reader;
  return hop || "unknown";
}

/** The key a request's caller is limited by: its address, as `addressKey` counts it. */
export function callerKey(headers: HeaderReader, connection?: string): string {
  const address = callerAddress(headers, connection);
  return address === "unknown" ? address : addressKey(address);
}
