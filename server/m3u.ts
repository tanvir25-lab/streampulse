import dns from 'node:dns/promises';
import net from 'node:net';
import type { ParsedM3UEntry } from '../src/types.ts';

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MB limit
const REQUEST_TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

function isPrivateOrReservedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrReservedIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('::ffff:')) {
    const v4 = normalized.slice(7);
    if (net.isIPv4(v4)) return isPrivateOrReservedIPv4(v4);
  }
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // Unique local fc00::/7
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // Link-local fe80::/10
  }
  if (normalized.startsWith('ff')) return true; // Multicast
  return false;
}

export function isBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) return isPrivateOrReservedIPv4(ip);
  if (net.isIPv6(ip)) return isPrivateOrReservedIPv6(ip);
  return true;
}

export function validateHttpUrlFormat(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS URLs are permitted.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not permitted.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Localhost and internal domain names are blocked for security.');
  }
  if (net.isIP(hostname) && isBlockedIp(hostname)) {
    throw new Error('Private, loopback, and link-local IP addresses are blocked.');
  }
  return parsed;
}

export async function assertSafeRemoteUrl(rawUrl: string): Promise<URL> {
  const parsed = validateHttpUrlFormat(rawUrl);
  const hostname = parsed.hostname;
  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new Error('Target IP address is in a blocked range.');
    }
    return parsed;
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error(`Could not resolve hostname: ${hostname}`);
  }

  if (!records || records.length === 0) {
    throw new Error(`No DNS records found for hostname: ${hostname}`);
  }

  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new Error('Hostname resolves to a blocked private or internal IP address.');
    }
  }
  return parsed;
}

export async function fetchRemotePlaylistSafely(rawUrl: string): Promise<string> {
  let currentUrl = (await assertSafeRemoteUrl(rawUrl)).toString();

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
    const response = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        'User-Agent': 'AetherStream-PlaylistImporter/1.0',
        Accept: 'application/vnd.apple.mpegurl, audio/x-mpegurl, text/plain, */*',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('Redirect response missing Location header.');
      }
      const resolvedNext = new URL(location, currentUrl).toString();
      currentUrl = (await assertSafeRemoteUrl(resolvedNext)).toString();
      continue;
    }

    if (!response.ok) {
      throw new Error(`Remote server returned HTTP ${response.status}.`);
    }

    const contentLength = response.headers.get('content-length');
    if (contentLength && Number(contentLength) > MAX_RESPONSE_BYTES) {
      throw new Error('Remote playlist exceeds the 2 MB size limit.');
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Empty response body from remote server.');
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > MAX_RESPONSE_BYTES) {
          await reader.cancel();
          throw new Error('Remote playlist exceeds the 2 MB size limit.');
        }
        chunks.push(value);
      }
    }

    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder('utf-8').decode(merged);
  }

  throw new Error('Too many HTTP redirects while fetching playlist.');
}

export async function fetchRemoteStreamSafely(
  rawUrl: string,
  maxBytes = 24 * 1024 * 1024,
): Promise<{ finalUrl: string; contentType: string; buffer: Buffer }> {
  let currentUrl = (await assertSafeRemoteUrl(rawUrl)).toString();

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
    const response = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
      headers: {
        'User-Agent': 'AetherStream-Player/1.0',
        Accept: '*/*',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('Redirect response missing Location header.');
      }
      const resolvedNext = new URL(location, currentUrl).toString();
      currentUrl = (await assertSafeRemoteUrl(resolvedNext)).toString();
      continue;
    }

    if (!response.ok) {
      throw new Error(`Stream returned HTTP ${response.status}.`);
    }

    const contentLength = response.headers.get('content-length');
    if (contentLength && Number(contentLength) > maxBytes) {
      throw new Error('Stream segment exceeds allowed size limit.');
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Empty response body from stream server.');
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          throw new Error('Stream response exceeded size limit.');
        }
        chunks.push(value);
      }
    }

    const buffer = Buffer.concat(chunks.map((c) => Buffer.from(c)));
    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    return { finalUrl: currentUrl, contentType, buffer };
  }

  throw new Error('Too many HTTP redirects while fetching stream.');
}

export function rewriteM3U8ForProxy(manifestText: string, baseUrl: string): string {
  const toProxy = (rawRef: string): string => {
    try {
      const resolved = new URL(rawRef.trim(), baseUrl).toString();
      return `/api/stream-proxy?url=${encodeURIComponent(resolved)}`;
    } catch {
      return rawRef;
    }
  };

  return manifestText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        // Rewrite URI="..." inside #EXT-X-KEY, #EXT-X-MEDIA, #EXT-X-MAP, #EXT-X-I-FRAME-STREAM-INF
        return line.replace(/URI="([^"]+)"/gi, (_m, uri) => `URI="${toProxy(uri)}"`);
      }
      return toProxy(trimmed);
    })
    .join('\n');
}

function extractAttr(line: string, attrName: string): string {
  const regex = new RegExp(`${attrName}="([^"]*)"`, 'i');
  const match = line.match(regex);
  return match ? match[1].trim() : '';
}

export function isValidStreamUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseM3UContent(rawText: string): ParsedM3UEntry[] {
  const text = rawText.replace(/^\uFEFF/, '').trim();
  if (!text) {
    throw new Error('Playlist content is empty.');
  }

  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const hasExtM3U = lines.some((l) => l.toUpperCase().startsWith('#EXTM3U'));
  const hasExtInf = lines.some((l) => l.toUpperCase().startsWith('#EXTINF'));

  if (!hasExtM3U && !hasExtInf) {
    // Also support single direct .m3u8 URL lines if it is a plain list of http URLs, otherwise reject invalid format
    const allDirectUrls = lines.every((l) => !l.startsWith('#') && isValidStreamUrl(l));
    if (!allDirectUrls) {
      throw new Error('Invalid or unsupported playlist format. Expected #EXTM3U / #EXTINF directives.');
    }
  }

  const entries: ParsedM3UEntry[] = [];
  let pendingMeta: {
    tvg_id: string;
    tvg_name: string;
    tvg_logo: string;
    group_title: string;
    name: string;
  } | null = null;

  for (const line of lines) {
    if (line.toUpperCase().startsWith('#EXTM3U')) {
      continue;
    }

    if (line.toUpperCase().startsWith('#EXTINF')) {
      const tvg_id = extractAttr(line, 'tvg-id');
      const tvg_name = extractAttr(line, 'tvg-name');
      const tvg_logo = extractAttr(line, 'tvg-logo');
      const group_title = extractAttr(line, 'group-title');

      const commaIdx = line.lastIndexOf(',');
      const displayName = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : '';

      pendingMeta = {
        tvg_id,
        tvg_name,
        tvg_logo: isValidStreamUrl(tvg_logo) ? tvg_logo : '',
        group_title,
        name: displayName || tvg_name || tvg_id || 'Untitled Channel',
      };
      continue;
    }

    if (line.startsWith('#')) {
      // Ignore other #EXTVLCOPT / #EXTGRP comments cleanly without executing
      continue;
    }

    if (isValidStreamUrl(line)) {
      const cleanName = pendingMeta?.name || deriveNameFromUrl(line);
      entries.push({
        tvg_id: pendingMeta?.tvg_id || '',
        tvg_name: pendingMeta?.tvg_name || cleanName,
        tvg_logo: pendingMeta?.tvg_logo || '',
        group_title: pendingMeta?.group_title || 'International',
        name: cleanName,
        stream_url: line,
      });
      pendingMeta = null;
    } else {
      pendingMeta = null;
    }
  }

  if (entries.length === 0) {
    throw new Error('No valid HTTP/HTTPS stream URLs were found in this playlist.');
  }

  return entries;
}

function deriveNameFromUrl(streamUrl: string): string {
  try {
    const u = new URL(streamUrl);
    const segments = u.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1] || u.hostname;
    return last.replace(/\.(m3u8|m3u|ts|mp4)$/i, '').replace(/[-_]+/g, ' ').trim() || 'Live Stream';
  } catch {
    return 'Live Stream';
  }
}
