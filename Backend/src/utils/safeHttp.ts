import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 3;

export interface SafeHttpResponse {
  url: string;
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

export async function validatePublicHttpUrl(input: string): Promise<boolean> {
  try {
    const url = new URL(input);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return false;
    await resolvePublicAddress(url.hostname);
    return true;
  } catch {
    return false;
  }
}

function isPublicAddress(address: string): boolean {
  try {
    let parsed = ipaddr.parse(address);
    if (parsed.kind() === "ipv6" && (parsed as ipaddr.IPv6).isIPv4MappedAddress()) {
      parsed = (parsed as ipaddr.IPv6).toIPv4Address();
    }
    return parsed.range() === "unicast";
  } catch {
    return false;
  }
}

async function resolvePublicAddress(hostname: string): Promise<{ address: string; family: number }> {
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    throw new Error("Blocked non-public hostname");
  }

  const literalFamily = ipaddr.isValid(hostname) ? ipaddr.parse(hostname).kind() === "ipv4" ? 4 : 6 : 0;
  const records = literalFamily
    ? [{ address: hostname, family: literalFamily }]
    : await dnsLookup(hostname, { all: true, verbatim: true });

  if (records.length === 0 || records.some((record) => !isPublicAddress(record.address))) {
    throw new Error("Hostname resolves to a non-public or prohibited IP address");
  }
  return records[0];
}

function requestPinned(
  url: URL,
  address: { address: string; family: number },
  maxBytes: number,
  timeoutMs: number,
): Promise<SafeHttpResponse> {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const pinnedLookup = (( _hostname: string, _options: unknown, callback: (error: NodeJS.ErrnoException | null, address: string, family: number) => void) => {
      callback(null, address.address, address.family);
    }) as LookupFunction;
    const request = transport.request(url, {
      method: "GET",
      headers: { "User-Agent": "AeternaResearchBot/1.0", Accept: "text/html,text/plain,application/xhtml+xml,*/*;q=0.1" },
      lookup: pinnedLookup,
      servername: url.hostname,
    }, (response) => {
      const chunks: Buffer[] = [];
      let received = 0;
      response.on("data", (chunk: Buffer | string) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        received += buffer.length;
        if (received > maxBytes) {
          request.destroy(new Error("HTTP response exceeded configured byte limit"));
          return;
        }
        chunks.push(buffer);
      });
      response.on("end", () => resolve({
        url: url.toString(),
        status: response.statusCode || 0,
        headers: response.headers,
        body: Buffer.concat(chunks),
      }));
      response.on("error", reject);
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error("HTTP request timed out")));
    request.on("error", reject);
    request.end();
  });
}

/** GET only public HTTP(S) destinations, pin DNS resolution to the validated IP,
 * revalidate every redirect, and enforce a streaming response-size limit. */
export async function safeHttpGet(
  input: string,
  options: { maxBytes: number; timeoutMs: number; allowedOrigin?: string },
): Promise<SafeHttpResponse> {
  let current: URL;
  try {
    current = new URL(input);
  } catch {
    throw new Error("Invalid URL");
  }
  const initialOrigin = options.allowedOrigin || current.origin;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!/^https?:$/.test(current.protocol) || current.username || current.password) {
      throw new Error("Only credential-free HTTP(S) URLs are allowed");
    }
    if (current.origin !== initialOrigin) throw new Error("Cross-origin redirect blocked");
    const address = await resolvePublicAddress(current.hostname);
    const response = await requestPinned(current, address, options.maxBytes, options.timeoutMs);
    if (!REDIRECT_STATUSES.has(response.status)) return response;
    const location = response.headers.location;
    if (!location || hop === MAX_REDIRECTS) throw new Error("Redirect limit exceeded or invalid redirect");
    current = new URL(location, current);
  }
  throw new Error("Redirect limit exceeded");
}