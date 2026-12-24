import { BlockList, isIP } from "node:net";

/**
 * Decide whether an IP address is on the public internet.
 *
 * The check is an allowlist: an address counts only when it is global unicast
 * (IPv4 outside the special-purpose ranges, or IPv6 inside 2000::/3 outside
 * the special-purpose ranges). Anything that is not a plain IP address fails.
 */

const notPublicV4 = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], // "this network"
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, including cloud metadata
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // documentation (TEST-NET-1)
  ["192.88.99.0", 24], // deprecated 6to4 relay anycast
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation (TEST-NET-2)
  ["203.0.113.0", 24], // documentation (TEST-NET-3)
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, including broadcast
] as const) {
  notPublicV4.addSubnet(net, prefix, "ipv4");
}

const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");

const notPublicV6 = new BlockList();
for (const [net, prefix] of [
  ["2001::", 23], // IETF protocol assignments (Teredo, benchmarking, ORCHID)
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4, carries an embedded IPv4 address
  ["3fff::", 20], // documentation
] as const) {
  notPublicV6.addSubnet(net, prefix, "ipv6");
}

function expandV6(address: string): number[] | null {
  // Returns the 8 hextets of an IPv6 address, or null.
  let text = address.toLowerCase();
  const zone = text.indexOf("%");
  if (zone !== -1) text = text.slice(0, zone);
  // An embedded dotted IPv4 tail, as in ::ffff:127.0.0.1.
  const dotted = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const parts = dotted[1].split(".").map(Number);
    if (parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return null;
    const hi = ((parts[0] << 8) | parts[1]).toString(16);
    const lo = ((parts[2] << 8) | parts[3]).toString(16);
    text = text.slice(0, -dotted[1].length) + hi + ":" + lo;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const parse = (part: string) => (part === "" ? [] : part.split(":").map((h) => parseInt(h, 16)));
  const head = parse(halves[0]);
  const tail = halves.length === 2 ? parse(halves[1]) : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 1 ? fill !== 0 : fill < 0) return null;
  const all = [...head, ...Array(halves.length === 2 ? fill : 0).fill(0), ...tail];
  if (all.length !== 8 || all.some((h) => !Number.isInteger(h) || h < 0 || h > 0xffff)) return null;
  return all;
}

function v4From(hi: number, lo: number): string {
  return [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff].join(".");
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !notPublicV4.check(address, "ipv4");
  if (family !== 6) return false;

  const h = expandV6(address);
  if (!h) return false;

  // IPv4-mapped (::ffff:0:0/96) and deprecated IPv4-compatible (::/96) forms:
  // judge the IPv4 address inside.
  const firstFiveZero = h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0;
  if (firstFiveZero && (h[5] === 0xffff || h[5] === 0)) {
    if (h[5] === 0 && h[6] === 0 && (h[7] === 0 || h[7] === 1)) return false; // :: and ::1
    return isPublicAddress(v4From(h[6], h[7]));
  }
  // IPv4-translated form ::ffff:0:0:0/96 (RFC 2765).
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0xffff && h[5] === 0) {
    return isPublicAddress(v4From(h[6], h[7]));
  }
  // NAT64 well-known prefix 64:ff9b::/96 and local-use prefix 64:ff9b:1::/48.
  if (h[0] === 0x64 && h[1] === 0xff9b) return false;

  if (!globalV6.check(address.split("%")[0], "ipv6")) return false;
  return !notPublicV6.check(address.split("%")[0], "ipv6");
}

/** True for a loopback address (127.0.0.0/8 or ::1), used only by the local development exception. */
export function isLoopbackAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return address.startsWith("127.");
  if (family !== 6) return false;
  const h = expandV6(address);
  if (!h) return false;
  if (h.slice(0, 7).every((x) => x === 0) && h[7] === 1) return true;
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0xffff) {
    return v4From(h[6], h[7]).startsWith("127.");
  }
  return false;
}
