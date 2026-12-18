import type { ParsedM3UEntry } from '../../src/types.ts';
import type { CloudflareEnv } from '../types.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  if (hex.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    key,
    256,
  );
  return `pbkdf2:${toHex(salt)}:${toHex(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') return false;
  const salt = fromHex(parts[1]);
  const expected = fromHex(parts[2]);
  if (salt.length === 0 || expected.length === 0) return false;

  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 100000, hash: 'SHA-256' },
    key,
    256,
  );
  return timingSafeEqualBytes(new Uint8Array(bits), expected);
}

export interface SessionPayload {
  sub: number;
  username: string;
  email: string;
  exp: number;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function getSessionSecret(env: CloudflareEnv): Promise<string> {
  if (env.SESSION_SECRET && env.SESSION_SECRET.trim()) {
    return env.SESSION_SECRET.trim();
  }
  if (env.DB) {
    const row = await env.DB.prepare('SELECT setting_value FROM settings WHERE setting_key = ?')
      .bind('_internal_session_secret')
      .first<{ setting_value: string }>();
    if (row?.setting_value) {
      return row.setting_value;
    }
    const random = new Uint8Array(32);
    crypto.getRandomValues(random);
    const created = toHex(random);
    await env.DB.prepare(
      'INSERT OR IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)',
    )
      .bind('_internal_session_secret', created)
      .run();
    const reread = await env.DB.prepare('SELECT setting_value FROM settings WHERE setting_key = ?')
      .bind('_internal_session_secret')
      .first<{ setting_value: string }>();
    if (reread?.setting_value) return reread.setting_value;
    return created;
  }
  const ephemeral = new Uint8Array(32);
  crypto.getRandomValues(ephemeral);
  return toHex(ephemeral);
}

export async function createAuthToken(
  payload: Omit<SessionPayload, 'exp'>,
  secret: string,
): Promise<string> {
  const full: SessionPayload = {
    ...payload,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  };
  const encoded = toBase64Url(encoder.encode(JSON.stringify(full)));
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(encoded));
  return `${encoded}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyAuthToken(
  token: string,
  secret: string,
): Promise<SessionPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sigB64] = parts;
  if (!encoded || !sigB64) return null;

  try {
    const key = await importHmacKey(secret);
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes as BufferSource,
      encoder.encode(encoded),
    );
    if (!valid) return null;

    const payload = JSON.parse(decoder.decode(fromBase64Url(encoded))) as SessionPayload;
    if (!payload || typeof payload.exp !== 'number' || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function verifyCsrfHeaders(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (origin && host) {
    try {
      if (new URL(origin).host === host) return true;
    } catch {
      // fall through
    }
  }
  const xrw = request.headers.get('x-requested-with');
  if (xrw === 'AetherStream' || xrw === 'XMLHttpRequest') {
    return true;
  }
  if (!origin && request.headers.get('authorization')?.startsWith('Bearer ')) {
    return true;
  }
  return false;
}

// ---------------- SSRF PROTECTION & M3U PARSER ----------------

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const norm = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (norm === '::1' || norm === '::') return true;
  if (norm.startsWith('::ffff:')) {
    const v4 = norm.slice(7);
    if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) return isPrivateIPv4(v4);
  }
  if (norm.startsWith('fc') || norm.startsWith('fd')) return true;
  if (/^fe[89ab]/.test(norm)) return true;
  if (norm.startsWith('ff')) return true;
  return false;
}

function isIpLiteral(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, '');
  return /^\d+\.\d+\.\d+\.\d+$/.test(clean) || clean.includes(':');
}

function isBlockedIp(ip: string): boolean {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return isPrivateIPv4(ip);
  if (ip.includes(':')) return isPrivateIPv6(ip);
  return true;
}

export function isValidStreamUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function assertSafeRemoteUrl(rawUrl: string): Promise<URL> {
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
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Localhost and internal domains are blocked.');
  }
  if (isIpLiteral(hostname)) {
    if (isBlockedIp(hostname.replace(/^\[|\]$/g, ''))) {
      throw new Error('Private, loopback, and reserved IP addresses are blocked.');
    }
    return parsed;
  }

  // Verify DNS A/AAAA resolution via Cloudflare DoH
  for (const qtype of ['A', 'AAAA']) {
    try {
      const dohRes = await fetch(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=${qtype}`,
        {
          headers: { Accept: 'application/dns-json' },
          signal: AbortSignal.timeout(4000),
        },
      );
      if (dohRes.ok) {
        const json = (await dohRes.json()) as { Answer?: Array<{ type: number; data: string }> };
        for (const ans of json.Answer || []) {
          if ((ans.type === 1 || ans.type === 28) && isBlockedIp(ans.data)) {
            throw new Error('Hostname resolves to a blocked private or internal IP address.');
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('blocked')) {
        throw err;
      }
    }
  }

  return parsed;
}

export async function fetchRemoteStreamSafely(
  rawUrl: string,
  maxBytes = 2 * 1024 * 1024,
  timeoutMs = 8000,
): Promise<{ finalUrl: string; contentType: string; bytes: Uint8Array }> {
  let currentUrl = (await assertSafeRemoteUrl(rawUrl)).toString();

  for (let redirects = 0; redirects <= 3; redirects++) {
    const response = await fetch(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'AetherStream-Edge/1.0',
        Accept: '*/*',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc) throw new Error('Redirect missing Location header.');
      const next = new URL(loc, currentUrl).toString();
      currentUrl = (await assertSafeRemoteUrl(next)).toString();
      continue;
    }

    if (!response.ok) {
      throw new Error(`Remote server returned HTTP ${response.status}.`);
    }

    const contentLength = response.headers.get('content-length');
    if (contentLength && Number(contentLength) > maxBytes) {
      throw new Error('Remote response exceeds allowed size limit.');
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error('Empty response body.');

    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error('Remote response exceeded size limit.');
        }
        chunks.push(value);
      }
    }

    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }

    return {
      finalUrl: currentUrl,
      contentType: response.headers.get('content-type') || 'application/octet-stream',
      bytes: merged,
    };
  }

  throw new Error('Too many HTTP redirects.');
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

export function parseM3UContent(rawText: string): ParsedM3UEntry[] {
  const text = rawText.replace(/^\uFEFF/, '').trim();
  if (!text) throw new Error('Playlist content is empty.');

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const hasExtM3U = lines.some((l) => l.toUpperCase().startsWith('#EXTM3U'));
  const hasExtInf = lines.some((l) => l.toUpperCase().startsWith('#EXTINF'));

  if (!hasExtM3U && !hasExtInf) {
    const allUrls = lines.every((l) => !l.startsWith('#') && isValidStreamUrl(l));
    if (!allUrls) {
      throw new Error('Invalid or unsupported playlist format. Expected #EXTM3U / #EXTINF.');
    }
  }

  const entries: ParsedM3UEntry[] = [];
  let pending: {
    tvg_id: string;
    tvg_name: string;
    tvg_logo: string;
    group_title: string;
    name: string;
  } | null = null;

  for (const line of lines) {
    if (line.toUpperCase().startsWith('#EXTM3U')) continue;
    if (line.toUpperCase().startsWith('#EXTINF')) {
      const tvg_id = extractAttr(line, 'tvg-id');
      const tvg_name = extractAttr(line, 'tvg-name');
      const tvg_logo = extractAttr(line, 'tvg-logo');
      const group_title = extractAttr(line, 'group-title');
      const commaIdx = line.lastIndexOf(',');
      const displayName = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : '';

      pending = {
        tvg_id,
        tvg_name,
        tvg_logo: isValidStreamUrl(tvg_logo) ? tvg_logo : '',
        group_title,
        name: displayName || tvg_name || tvg_id || 'Untitled Channel',
      };
      continue;
    }
    if (line.startsWith('#')) continue;
    if (isValidStreamUrl(line)) {
      const name = pending?.name || 'Live Stream';
      entries.push({
        tvg_id: pending?.tvg_id || '',
        tvg_name: pending?.tvg_name || name,
        tvg_logo: pending?.tvg_logo || '',
        group_title: pending?.group_title || 'International',
        name,
        stream_url: line,
      });
      pending = null;
    } else {
      pending = null;
    }
  }

  if (entries.length === 0) {
    throw new Error('No valid HTTP/HTTPS stream URLs found in playlist.');
  }
  return entries;
}

export function detectImageType(bytes: Uint8Array): { ext: string; mime: string } | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}
