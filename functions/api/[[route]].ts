import type { AdminStats, Category, ParsedM3UEntry } from '../../src/types.ts';
import type { PagesContext } from '../types.ts';
import {
  ensureD1Schema,
  FALLBACK_CATEGORIES,
  FALLBACK_CHANNELS,
  FALLBACK_SETTINGS,
  mapChannelRow,
  readPlaylistsFromD1,
  readSettingsFromD1,
  slugify,
} from '../lib/db.ts';
import {
  assertSafeRemoteUrl,
  createAuthToken,
  detectImageType,
  fetchRemoteStreamSafely,
  getSessionSecret,
  hashPassword,
  isValidStreamUrl,
  parseM3UContent,
  rewriteM3U8ForProxy,
  timingSafeEqualBytes,
  verifyAuthToken,
  verifyCsrfHeaders,
  verifyPassword,
  type SessionPayload,
} from '../lib/security.ts';

const encoder = new TextEncoder();

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function sanitizeText(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeOptionalUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/uploads/logos/')) {
    return trimmed;
  }
  if (isValidStreamUrl(trimmed)) {
    return trimmed;
  }
  throw new Error('URL must start with http://, https://, or be an uploaded asset path.');
}

async function signProxyUrl(targetUrl: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(`proxy:${targetUrl}`));
  return Array.from(new Uint8Array(sig))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyProxySignature(
  targetUrl: string,
  sigHex: string,
  secret: string,
): Promise<boolean> {
  if (!sigHex || sigHex.length !== 32) return false;
  const expected = await signProxyUrl(targetUrl, secret);
  return timingSafeEqualBytes(encoder.encode(expected), encoder.encode(sigHex));
}

async function rewriteManifestWithSignedProxy(
  manifestText: string,
  baseUrl: string,
  secret: string,
): Promise<string> {
  const toSignedProxy = async (rawRef: string): Promise<string> => {
    try {
      const resolved = new URL(rawRef.trim(), baseUrl).toString();
      const sig = await signProxyUrl(resolved, secret);
      return `/api/stream-proxy?url=${encodeURIComponent(resolved)}&sig=${sig}`;
    } catch {
      return rawRef;
    }
  };

  const lines = manifestText.split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      out.push(line);
      continue;
    }
    if (trimmed.startsWith('#')) {
      const matches = [...line.matchAll(/URI="([^"]+)"/gi)];
      let updated = line;
      for (const m of matches) {
        const replacement = await toSignedProxy(m[1]);
        updated = updated.replace(m[0], `URI="${replacement}"`);
      }
      out.push(updated);
    } else {
      out.push(await toSignedProxy(trimmed));
    }
  }
  return out.join('\n');
}

async function authenticateRequest(
  request: Request,
  secret: string,
): Promise<SessionPayload | null> {
  const auth = request.headers.get('authorization');
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return verifyAuthToken(auth.slice(7).trim(), secret);
}

function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    'unknown'
  );
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (!verifyCsrfHeaders(request)) {
    return jsonResponse({ error: 'CSRF validation failed.' }, 403);
  }

  // Fallback read-only mode when D1 is not bound yet
  if (!env.DB) {
    if (path === '/api/bootstrap' && method === 'GET') {
      return jsonResponse({
        settings: FALLBACK_SETTINGS,
        categories: FALLBACK_CATEGORIES,
        channels: FALLBACK_CHANNELS,
      });
    }
    if (path.startsWith('/api/channels/') && method === 'GET') {
      const id = Number(path.split('/').pop());
      const ch = FALLBACK_CHANNELS.find((c) => c.id === id);
      if (!ch) return jsonResponse({ error: 'Channel not found.' }, 404);
      return jsonResponse({
        channel: ch,
        related: FALLBACK_CHANNELS.filter((c) => c.id !== id && c.category_id === ch.category_id),
      });
    }
    if (path === '/api/stream-proxy' && method === 'GET') {
      const target = url.searchParams.get('url')?.trim() || '';
      const sig = url.searchParams.get('sig') || '';
      const secret = await getSessionSecret(env);
      const isRoot = FALLBACK_CHANNELS.some((c) => c.stream_url === target);
      if (!isRoot && !(await verifyProxySignature(target, sig, secret))) {
        return jsonResponse({ error: 'Stream URL is not authorized.' }, 403);
      }
      try {
        const { finalUrl, contentType, bytes } = await fetchRemoteStreamSafely(
          target,
          24 * 1024 * 1024,
          10000,
        );
        const isPlaylist =
          contentType.toLowerCase().includes('mpegurl') ||
          finalUrl.toLowerCase().includes('.m3u8') ||
          new TextDecoder().decode(bytes.subarray(0, 7)) === '#EXTM3U';
        if (isPlaylist) {
          const text = new TextDecoder().decode(bytes);
          const rewritten = rewriteM3U8ForProxy(text, finalUrl);
          return new Response(rewritten, {
            headers: {
              'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          });
        }
        return new Response(bytes as BodyInit, {
          headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=60' },
        });
      } catch (err) {
        return jsonResponse(
          { error: err instanceof Error ? err.message : 'Unable to proxy stream.' },
          502,
        );
      }
    }
    return jsonResponse(
      {
        error:
          'Cloudflare D1 database binding "DB" is not configured yet. Bind a D1 database named DB in Cloudflare Pages Settings -> Functions.',
      },
      503,
    );
  }

  const db = env.DB;
  await ensureD1Schema(db);
  const sessionSecret = await getSessionSecret(env);

  // ---------------- PUBLIC ROUTES ----------------
  if (path === '/api/bootstrap' && method === 'GET') {
    const [settings, catRes, chRes] = await Promise.all([
      readSettingsFromD1(db),
      db
        .prepare('SELECT * FROM categories ORDER BY display_order ASC, name ASC')
        .all<Category>(),
      db
        .prepare(
          "SELECT * FROM channels WHERE status = 'active' ORDER BY display_order ASC, id DESC",
        )
        .all<Record<string, unknown>>(),
    ]);
    return jsonResponse({
      settings,
      categories: catRes.results,
      channels: chRes.results.map(mapChannelRow),
    });
  }

  const channelPublicMatch = path.match(/^\/api\/channels\/(\d+)$/);
  if (channelPublicMatch && method === 'GET') {
    const id = Number(channelPublicMatch[1]);
    const row = await db
      .prepare("SELECT * FROM channels WHERE id = ? AND status = 'active'")
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return jsonResponse({ error: 'Channel not found or inactive.' }, 404);

    await db.prepare('UPDATE channels SET views = views + 1 WHERE id = ?').bind(id).run();
    const channel = mapChannelRow(row);
    channel.views = (channel.views || 0) + 1;

    const relRes = await db
      .prepare(
        "SELECT * FROM channels WHERE status = 'active' AND id != ? AND category_id = ? LIMIT 6",
      )
      .bind(id, channel.category_id)
      .all<Record<string, unknown>>();

    return jsonResponse({
      channel,
      related: relRes.results.map(mapChannelRow),
    });
  }

  if (path === '/api/stream-proxy' && method === 'GET') {
    const rawUrl = url.searchParams.get('url')?.trim() || '';
    const sig = url.searchParams.get('sig') || '';
    if (!rawUrl) return jsonResponse({ error: 'Missing stream URL.' }, 400);

    try {
      const rootRow = await db
        .prepare("SELECT id FROM channels WHERE status = 'active' AND stream_url = ? LIMIT 1")
        .bind(rawUrl)
        .first<{ id: number }>();

      const validSig = sig ? await verifyProxySignature(rawUrl, sig, sessionSecret) : false;
      if (!rootRow && !validSig) {
        return jsonResponse({ error: 'Stream URL is not in the active channel list.' }, 403);
      }

      const { finalUrl, contentType, bytes } = await fetchRemoteStreamSafely(
        rawUrl,
        24 * 1024 * 1024,
        10000,
      );
      const lowerUrl = finalUrl.toLowerCase();
      const lowerType = contentType.toLowerCase();
      const isPlaylist =
        lowerType.includes('mpegurl') ||
        lowerType.includes('m3u') ||
        lowerUrl.includes('.m3u8') ||
        new TextDecoder().decode(bytes.subarray(0, 7)) === '#EXTM3U';

      if (isPlaylist) {
        const text = new TextDecoder().decode(bytes);
        const rewritten = await rewriteManifestWithSignedProxy(text, finalUrl, sessionSecret);
        return new Response(rewritten, {
          headers: {
            'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        });
      }

      return new Response(bytes as BodyInit, {
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=60',
        },
      });
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Unable to proxy stream.' },
        502,
      );
    }
  }

  // ---------------- AUTH ROUTES ----------------
  if (path === '/api/auth/status' && method === 'GET') {
    const countRow = await db.prepare('SELECT COUNT(*) AS cnt FROM admins').first<{ cnt: number }>();
    const envPasscodeSet = Boolean(env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.trim());
    const needsSetup = (!countRow || countRow.cnt === 0) && !envPasscodeSet;

    const payload = await authenticateRequest(request, sessionSecret);
    return jsonResponse({
      needsSetup,
      admin: payload
        ? { id: payload.sub, username: payload.username, email: payload.email }
        : null,
    });
  }

  if (path === '/api/auth/setup' && method === 'POST') {
    const countRow = await db.prepare('SELECT COUNT(*) AS cnt FROM admins').first<{ cnt: number }>();
    const envPasscodeSet = Boolean(env.ADMIN_PASSCODE && env.ADMIN_PASSCODE.trim());
    if ((countRow && countRow.cnt > 0) || envPasscodeSet) {
      return jsonResponse(
        { error: 'Installer is locked. An administrator account already exists.' },
        403,
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const username = sanitizeText(body.username, 60);
    const email = sanitizeText(body.email, 120);
    const password = typeof body.password === 'string' ? body.password : '';
    const siteName = sanitizeText(body.site_name, 80);

    if (username.length < 3) {
      return jsonResponse({ error: 'Username must be at least 3 characters.' }, 400);
    }
    if (!email.includes('@') || email.length < 5) {
      return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
    }
    if (password.length < 8) {
      return jsonResponse({ error: 'Password must be at least 8 characters.' }, 400);
    }

    const now = new Date().toISOString();
    const passwordHash = await hashPassword(password);
    const insertRes = await db
      .prepare('INSERT INTO admins (username, email, password_hash, created_at) VALUES (?, ?, ?, ?)')
      .bind(username, email, passwordHash, now)
      .run();

    if (siteName) {
      await db.batch([
        db
          .prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)')
          .bind('site_name', siteName),
        db
          .prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)')
          .bind('homepage_title', `${siteName} — Live TV Broadcast Platform`),
      ]);
    }

    const adminId = Number(insertRes.meta.last_row_id || 1);
    const token = await createAuthToken(
      { sub: adminId, username, email },
      sessionSecret,
    );

    return jsonResponse(
      {
        token,
        admin: { id: adminId, username, email, created_at: now },
      },
      201,
    );
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const ip = getClientIp(request);
    const nowMs = Date.now();
    const attemptRow = await db
      .prepare('SELECT attempts, reset_at FROM login_attempts WHERE ip_address = ?')
      .bind(ip)
      .first<{ attempts: number; reset_at: number }>();

    if (attemptRow && nowMs < attemptRow.reset_at && attemptRow.attempts >= 5) {
      const waitSec = Math.ceil((attemptRow.reset_at - nowMs) / 1000);
      return jsonResponse(
        { error: `Too many failed login attempts. Try again in ${waitSec} seconds.` },
        429,
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const identifier = sanitizeText(body.username, 120);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) return jsonResponse({ error: 'Password is required.' }, 400);

    const envPasscode = env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      const a = encoder.encode(password);
      const b = encoder.encode(envPasscode);
      if (timingSafeEqualBytes(a, b)) {
        await db.prepare('DELETE FROM login_attempts WHERE ip_address = ?').bind(ip).run();
        const token = await createAuthToken(
          { sub: 1, username: identifier || 'Administrator', email: 'admin@localhost' },
          sessionSecret,
        );
        return jsonResponse({
          token,
          admin: { id: 1, username: identifier || 'Administrator', email: 'admin@localhost' },
        });
      }
    }

    const adminRow = await db
      .prepare('SELECT * FROM admins WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?) LIMIT 1')
      .bind(identifier, identifier)
      .first<{ id: number; username: string; email: string; password_hash: string; created_at: string }>();

    const valid = adminRow ? await verifyPassword(password, adminRow.password_hash) : false;
    if (!adminRow || !valid) {
      const nextCount = attemptRow && nowMs < attemptRow.reset_at ? attemptRow.attempts + 1 : 1;
      const nextReset =
        attemptRow && nowMs < attemptRow.reset_at ? attemptRow.reset_at : nowMs + 15 * 60 * 1000;
      await db
        .prepare(
          'INSERT OR REPLACE INTO login_attempts (ip_address, attempts, reset_at) VALUES (?, ?, ?)',
        )
        .bind(ip, nextCount, nextReset)
        .run();
      return jsonResponse({ error: 'Invalid administrator credentials.' }, 401);
    }

    await db.prepare('DELETE FROM login_attempts WHERE ip_address = ?').bind(ip).run();
    const token = await createAuthToken(
      { sub: adminRow.id, username: adminRow.username, email: adminRow.email },
      sessionSecret,
    );

    return jsonResponse({
      token,
      admin: {
        id: adminRow.id,
        username: adminRow.username,
        email: adminRow.email,
        created_at: adminRow.created_at,
      },
    });
  }

  // ---------------- PROTECTED ADMIN ROUTES ----------------
  const admin = await authenticateRequest(request, sessionSecret);
  if (!admin) {
    return jsonResponse({ error: 'Authentication required.' }, 401);
  }

  if (path === '/api/admin/overview' && method === 'GET') {
    const [chRes, catRes, playlists, settings] = await Promise.all([
      db
        .prepare('SELECT * FROM channels ORDER BY display_order ASC, id DESC')
        .all<Record<string, unknown>>(),
      db.prepare('SELECT * FROM categories ORDER BY display_order ASC').all<Category>(),
      readPlaylistsFromD1(db),
      readSettingsFromD1(db),
    ]);

    const channels = chRes.results.map(mapChannelRow);
    const stats: AdminStats = {
      total_channels: channels.length,
      active_channels: channels.filter((c) => c.status === 'active').length,
      inactive_channels: channels.filter((c) => c.status === 'inactive').length,
      featured_channels: channels.filter((c) => c.featured).length,
      total_categories: catRes.results.length,
      total_playlists: playlists.length,
    };

    return jsonResponse({
      stats,
      channels,
      categories: catRes.results,
      playlists,
      settings,
    });
  }

  if (path === '/api/admin/upload-logo' && method === 'POST') {
    const formData = await request.formData().catch(() => null);
    const file = formData?.get('logo');
    if (!(file instanceof File)) {
      return jsonResponse({ error: 'No image file provided.' }, 400);
    }
    if (file.size > 2 * 1024 * 1024) {
      return jsonResponse({ error: 'Logo file exceeds 2 MB limit.' }, 400);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const detected = detectImageType(bytes);
    if (!detected) {
      return jsonResponse(
        { error: 'Uploaded file is not a valid PNG, JPEG, or WebP image.' },
        400,
      );
    }

    const filename = `${crypto.randomUUID()}.${detected.ext}`;
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const base64 = btoa(binary);

    await db
      .prepare(
        'INSERT INTO uploaded_logos (filename, mime_type, data_base64, created_at) VALUES (?, ?, ?, ?)',
      )
      .bind(filename, detected.mime, base64, new Date().toISOString())
      .run();

    return jsonResponse({ url: `/uploads/logos/${filename}` });
  }

  if (path === '/api/admin/channels' && method === 'POST') {
    try {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const name = sanitizeText(body.name, 120);
      const streamUrl = sanitizeText(body.stream_url, 1000);
      if (!name) return jsonResponse({ error: 'Channel name is required.' }, 400);
      if (!isValidStreamUrl(streamUrl)) {
        return jsonResponse({ error: 'Stream URL must be a valid HTTP or HTTPS URL.' }, 400);
      }

      const logo = sanitizeOptionalUrl(body.logo);
      const banner = sanitizeOptionalUrl(body.banner);
      const categoryId = Number(body.category_id) || 1;
      const country = sanitizeText(body.country, 80) || 'International';
      const description = sanitizeText(body.description, 1000);
      const status = body.status === 'inactive' ? 'inactive' : 'active';
      const featured = body.featured ? 1 : 0;
      const displayOrder = Number(body.display_order) || 1;
      const now = new Date().toISOString();

      const res = await db
        .prepare(
          `INSERT INTO channels (name, logo, banner, stream_url, category_id, country, description, status, featured, display_order, playlist_id, views, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)`,
        )
        .bind(
          name,
          logo,
          banner,
          streamUrl,
          categoryId,
          country,
          description,
          status,
          featured,
          displayOrder,
          now,
          now,
        )
        .run();

      const inserted = await db
        .prepare('SELECT * FROM channels WHERE id = ?')
        .bind(Number(res.meta.last_row_id))
        .first<Record<string, unknown>>();
      return jsonResponse({ channel: inserted ? mapChannelRow(inserted) : null }, 201);
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Invalid channel payload.' },
        400,
      );
    }
  }

  const adminChannelCheckMatch = path.match(/^\/api\/admin\/channels\/(\d+)\/check$/);
  if (adminChannelCheckMatch && method === 'POST') {
    const id = Number(adminChannelCheckMatch[1]);
    const chRow = await db
      .prepare('SELECT * FROM channels WHERE id = ?')
      .bind(id)
      .first<Record<string, unknown>>();
    if (!chRow) return jsonResponse({ error: 'Channel not found.' }, 404);

    const started = Date.now();
    try {
      const safeUrl = (await assertSafeRemoteUrl(String(chRow.stream_url))).toString();
      const response = await fetch(safeUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(6000),
        headers: { 'User-Agent': 'AetherStream-HealthCheck/1.0' },
      });
      return jsonResponse({
        ok: response.ok || (response.status >= 300 && response.status < 400),
        status: response.status,
        latencyMs: Date.now() - started,
      });
    } catch (err) {
      return jsonResponse({
        ok: false,
        status: 0,
        latencyMs: Date.now() - started,
        error: err instanceof Error ? err.message : 'Connection failed.',
      });
    }
  }

  const adminChannelMatch = path.match(/^\/api\/admin\/channels\/(\d+)$/);
  if (adminChannelMatch && method === 'PUT') {
    try {
      const id = Number(adminChannelMatch[1]);
      const row = await db
        .prepare('SELECT * FROM channels WHERE id = ?')
        .bind(id)
        .first<Record<string, unknown>>();
      if (!row) return jsonResponse({ error: 'Channel not found.' }, 404);
      const existing = mapChannelRow(row);
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

      const name = body.name !== undefined ? sanitizeText(body.name, 120) : existing.name;
      const streamUrl =
        body.stream_url !== undefined ? sanitizeText(body.stream_url, 1000) : existing.stream_url;
      if (!name) return jsonResponse({ error: 'Channel name cannot be empty.' }, 400);
      if (!isValidStreamUrl(streamUrl)) {
        return jsonResponse({ error: 'Stream URL must be a valid HTTP or HTTPS URL.' }, 400);
      }

      const logo = body.logo !== undefined ? sanitizeOptionalUrl(body.logo) : existing.logo;
      const banner =
        body.banner !== undefined ? sanitizeOptionalUrl(body.banner) : existing.banner || '';
      const categoryId =
        body.category_id !== undefined ? Number(body.category_id) : existing.category_id;
      const country =
        body.country !== undefined
          ? sanitizeText(body.country, 80) || 'International'
          : existing.country;
      const description =
        body.description !== undefined
          ? sanitizeText(body.description, 1000)
          : existing.description;
      const status =
        body.status === 'inactive'
          ? 'inactive'
          : body.status === 'active'
          ? 'active'
          : existing.status;
      const featured = body.featured !== undefined ? (body.featured ? 1 : 0) : existing.featured ? 1 : 0;
      const displayOrder =
        body.display_order !== undefined ? Number(body.display_order) : existing.display_order;
      const now = new Date().toISOString();

      await db
        .prepare(
          `UPDATE channels SET name=?, logo=?, banner=?, stream_url=?, category_id=?, country=?, description=?, status=?, featured=?, display_order=?, updated_at=? WHERE id=?`,
        )
        .bind(
          name,
          logo,
          banner,
          streamUrl,
          categoryId,
          country,
          description,
          status,
          featured,
          displayOrder,
          now,
          id,
        )
        .run();

      const updated = await db
        .prepare('SELECT * FROM channels WHERE id = ?')
        .bind(id)
        .first<Record<string, unknown>>();
      return jsonResponse({ channel: updated ? mapChannelRow(updated) : null });
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Invalid update payload.' },
        400,
      );
    }
  }

  if (adminChannelMatch && method === 'DELETE') {
    const id = Number(adminChannelMatch[1]);
    const res = await db.prepare('DELETE FROM channels WHERE id = ?').bind(id).run();
    if (!res.meta.changes) return jsonResponse({ error: 'Channel not found.' }, 404);
    return jsonResponse({ deleted: true });
  }

  // Categories CRUD
  if (path === '/api/admin/categories' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const name = sanitizeText(body.name, 60);
    const icon = sanitizeText(body.icon, 40) || 'Tv';
    const displayOrder = Number(body.display_order) || 1;
    if (!name) return jsonResponse({ error: 'Category name is required.' }, 400);
    const slug = slugify(name);

    const dup = await db
      .prepare('SELECT id FROM categories WHERE slug = ? LIMIT 1')
      .bind(slug)
      .first();
    if (dup) return jsonResponse({ error: 'A category with that name already exists.' }, 409);

    const res = await db
      .prepare('INSERT INTO categories (name, slug, icon, display_order) VALUES (?, ?, ?, ?)')
      .bind(name, slug, icon, displayOrder)
      .run();

    return jsonResponse(
      {
        category: {
          id: Number(res.meta.last_row_id),
          name,
          slug,
          icon,
          display_order: displayOrder,
        },
      },
      201,
    );
  }

  const adminCatMatch = path.match(/^\/api\/admin\/categories\/(\d+)$/);
  if (adminCatMatch && method === 'PUT') {
    const id = Number(adminCatMatch[1]);
    const existing = await db
      .prepare('SELECT * FROM categories WHERE id = ?')
      .bind(id)
      .first<Category>();
    if (!existing) return jsonResponse({ error: 'Category not found.' }, 404);

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const name = sanitizeText(body.name, 60) || existing.name;
    const icon = sanitizeText(body.icon, 40) || existing.icon;
    const displayOrder =
      body.display_order !== undefined ? Number(body.display_order) : existing.display_order;
    const slug = slugify(name);

    await db
      .prepare('UPDATE categories SET name=?, slug=?, icon=?, display_order=? WHERE id=?')
      .bind(name, slug, icon, displayOrder, id)
      .run();

    return jsonResponse({ category: { id, name, slug, icon, display_order: displayOrder } });
  }

  if (adminCatMatch && method === 'DELETE') {
    const id = Number(adminCatMatch[1]);
    const cats = await db.prepare('SELECT id FROM categories').all<{ id: number }>();
    if (cats.results.length <= 1) {
      return jsonResponse({ error: 'At least one category must remain.' }, 400);
    }
    const fallback = cats.results.find((c) => c.id !== id);
    if (!fallback) return jsonResponse({ error: 'Category not found.' }, 404);

    await db.batch([
      db.prepare('UPDATE channels SET category_id = ? WHERE category_id = ?').bind(fallback.id, id),
      db.prepare('DELETE FROM categories WHERE id = ?').bind(id),
    ]);
    return jsonResponse({ deleted: true });
  }

  // M3U Playlists
  if (path === '/api/admin/playlists/preview-url' && method === 'POST') {
    try {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const playlistUrl = sanitizeText(body.playlist_url, 1000);
      if (!playlistUrl) return jsonResponse({ error: 'Playlist URL is required.' }, 400);
      const { bytes } = await fetchRemoteStreamSafely(playlistUrl, 2 * 1024 * 1024, 8000);
      const entries = parseM3UContent(new TextDecoder().decode(bytes));
      return jsonResponse({ entries, source_url: playlistUrl });
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Failed to parse remote playlist.' },
        400,
      );
    }
  }

  if (path === '/api/admin/playlists/preview-file' && method === 'POST') {
    try {
      const contentType = request.headers.get('content-type') || '';
      let text = '';
      if (contentType.includes('multipart/form-data')) {
        const fd = await request.formData();
        const file = fd.get('file');
        if (file instanceof File) {
          if (file.size > 2 * 1024 * 1024) {
            return jsonResponse({ error: 'Playlist file exceeds 2 MB limit.' }, 400);
          }
          text = await file.text();
        }
      } else {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        if (typeof body.raw_text === 'string') {
          text = body.raw_text;
        }
      }
      if (!text) {
        return jsonResponse(
          { error: 'Upload an M3U/M3U8 file or paste playlist content.' },
          400,
        );
      }
      const entries = parseM3UContent(text);
      return jsonResponse({ entries });
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Failed to parse playlist file.' },
        400,
      );
    }
  }

  if (path === '/api/admin/playlists/commit' && method === 'POST') {
    try {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const playlistName = sanitizeText(body.playlist_name, 100) || 'Imported M3U Playlist';
      const playlistUrl = sanitizeText(body.playlist_url, 1000) || 'Uploaded M3U File';
      const sourceType =
        body.source_type === 'url' ? 'url' : body.source_type === 'file' ? 'file' : 'manual';
      const defaultCountry = sanitizeText(body.country, 80) || 'International';
      const rawEntries = Array.isArray(body.entries) ? (body.entries as ParsedM3UEntry[]) : [];
      if (rawEntries.length === 0) {
        return jsonResponse({ error: 'Select at least one channel to import.' }, 400);
      }

      const now = new Date().toISOString();
      const plRes = await db
        .prepare(
          'INSERT INTO playlists (playlist_name, playlist_url, source_type, channel_count, last_imported, status) VALUES (?, ?, ?, 0, ?, ?)',
        )
        .bind(playlistName, playlistUrl, sourceType, now, 'active')
        .run();
      const playlistId = Number(plRes.meta.last_row_id);

      const catRes = await db.prepare('SELECT * FROM categories').all<Category>();
      const catBySlug = new Map(catRes.results.map((c) => [c.slug, c.id]));

      let importedCount = 0;
      const insertStmts = [];
      for (const item of rawEntries) {
        const streamUrl = sanitizeText(item.stream_url, 1000);
        if (!isValidStreamUrl(streamUrl)) continue;

        const groupTitle = sanitizeText(item.group_title, 60) || 'International';
        const slug = slugify(groupTitle);
        let catId = catBySlug.get(slug);
        if (!catId) {
          const ins = await db
            .prepare('INSERT INTO categories (name, slug, icon, display_order) VALUES (?, ?, ?, ?)')
            .bind(groupTitle, slug, 'Tv', catBySlug.size + 1)
            .run();
          catId = Number(ins.meta.last_row_id);
          catBySlug.set(slug, catId);
        }

        const logo = item.tvg_logo && isValidStreamUrl(item.tvg_logo) ? item.tvg_logo : '';
        const name = sanitizeText(item.name || item.tvg_name, 120) || 'Imported Channel';
        insertStmts.push(
          db
            .prepare(
              `INSERT INTO channels (name, logo, banner, stream_url, category_id, country, description, status, featured, display_order, playlist_id, views, created_at, updated_at)
               VALUES (?, ?, '', ?, ?, ?, ?, 'active', 0, 99, ?, 0, ?, ?)`,
            )
            .bind(
              name,
              logo,
              streamUrl,
              catId,
              defaultCountry,
              `Imported from ${playlistName}`,
              playlistId,
              now,
              now,
            ),
        );
        importedCount++;
      }

      if (insertStmts.length > 0) {
        await db.batch(insertStmts);
      }
      await db
        .prepare('UPDATE playlists SET channel_count = ? WHERE id = ?')
        .bind(importedCount, playlistId)
        .run();

      return jsonResponse(
        {
          playlist: {
            id: playlistId,
            playlist_name: playlistName,
            playlist_url: playlistUrl,
            source_type: sourceType,
            channel_count: importedCount,
            last_imported: now,
            status: 'active',
          },
          imported_count: importedCount,
        },
        201,
      );
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Failed to save imported playlist.' },
        400,
      );
    }
  }

  const refreshMatch = path.match(/^\/api\/admin\/playlists\/(\d+)\/refresh$/);
  if (refreshMatch && method === 'POST') {
    try {
      const id = Number(refreshMatch[1]);
      const pl = await db
        .prepare('SELECT * FROM playlists WHERE id = ?')
        .bind(id)
        .first<{ id: number; playlist_name: string; playlist_url: string; source_type: string }>();
      if (!pl) return jsonResponse({ error: 'Playlist not found.' }, 404);
      if (pl.source_type !== 'url' || !isValidStreamUrl(pl.playlist_url)) {
        return jsonResponse({ error: 'Only URL-based playlists can be refreshed remotely.' }, 400);
      }

      const { bytes } = await fetchRemoteStreamSafely(pl.playlist_url, 2 * 1024 * 1024, 8000);
      const entries = parseM3UContent(new TextDecoder().decode(bytes));
      const now = new Date().toISOString();

      await db.prepare('DELETE FROM channels WHERE playlist_id = ?').bind(id).run();
      const catRes = await db.prepare('SELECT * FROM categories').all<Category>();
      const catBySlug = new Map(catRes.results.map((c) => [c.slug, c.id]));

      let importedCount = 0;
      const insertStmts = [];
      for (const item of entries) {
        if (!isValidStreamUrl(item.stream_url)) continue;
        const groupTitle = sanitizeText(item.group_title, 60) || 'International';
        const slug = slugify(groupTitle);
        let catId = catBySlug.get(slug);
        if (!catId) {
          const ins = await db
            .prepare('INSERT INTO categories (name, slug, icon, display_order) VALUES (?, ?, ?, ?)')
            .bind(groupTitle, slug, 'Tv', catBySlug.size + 1)
            .run();
          catId = Number(ins.meta.last_row_id);
          catBySlug.set(slug, catId);
        }
        insertStmts.push(
          db
            .prepare(
              `INSERT INTO channels (name, logo, banner, stream_url, category_id, country, description, status, featured, display_order, playlist_id, views, created_at, updated_at)
               VALUES (?, ?, '', ?, ?, 'International', ?, 'active', 0, 99, ?, 0, ?, ?)`,
            )
            .bind(
              sanitizeText(item.name || item.tvg_name, 120) || 'Channel',
              item.tvg_logo && isValidStreamUrl(item.tvg_logo) ? item.tvg_logo : '',
              item.stream_url,
              catId,
              `Imported from ${pl.playlist_name}`,
              id,
              now,
              now,
            ),
        );
        importedCount++;
      }

      if (insertStmts.length > 0) await db.batch(insertStmts);
      await db
        .prepare('UPDATE playlists SET channel_count = ?, last_imported = ? WHERE id = ?')
        .bind(importedCount, now, id)
        .run();

      return jsonResponse({
        playlist: { ...pl, channel_count: importedCount, last_imported: now, status: 'active' },
        imported_count: importedCount,
      });
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Refresh failed.' },
        400,
      );
    }
  }

  const delPlaylistMatch = path.match(/^\/api\/admin\/playlists\/(\d+)$/);
  if (delPlaylistMatch && method === 'DELETE') {
    const id = Number(delPlaylistMatch[1]);
    const removeChannels = url.searchParams.get('removeChannels') === 'true';
    const stmts = [
      removeChannels
        ? db.prepare('DELETE FROM channels WHERE playlist_id = ?').bind(id)
        : db.prepare('UPDATE channels SET playlist_id = NULL WHERE playlist_id = ?').bind(id),
      db.prepare('DELETE FROM playlists WHERE id = ?').bind(id),
    ];
    await db.batch(stmts);
    return jsonResponse({ deleted: true });
  }

  // Settings
  if (path === '/api/admin/settings' && method === 'PUT') {
    try {
      const current = await readSettingsFromD1(db);
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const next = {
        site_name: sanitizeText(body.site_name, 80) || current.site_name,
        site_logo:
          body.site_logo !== undefined ? sanitizeOptionalUrl(body.site_logo) : current.site_logo,
        favicon: body.favicon !== undefined ? sanitizeOptionalUrl(body.favicon) : current.favicon,
        site_description: sanitizeText(body.site_description, 400),
        homepage_title: sanitizeText(body.homepage_title, 120) || current.homepage_title,
        footer_text: sanitizeText(body.footer_text, 240),
        default_theme: body.default_theme === 'light' ? 'light' : 'dark',
        maintenance_mode: Boolean(body.maintenance_mode),
      };

      await db.batch([
        db
          .prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)')
          .bind('site_name', next.site_name),
        db
          .prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)')
          .bind('site_logo', next.site_logo),
        db
          .prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)')
          .bind('favicon', next.favicon),
        db
          .prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)')
          .bind('site_description', next.site_description),
        db
          .prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)')
          .bind('homepage_title', next.homepage_title),
        db
          .prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)')
          .bind('footer_text', next.footer_text),
        db
          .prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)')
          .bind('default_theme', next.default_theme),
        db
          .prepare('INSERT OR REPLACE INTO settings (setting_key, setting_value) VALUES (?, ?)')
          .bind('maintenance_mode', next.maintenance_mode ? 'true' : 'false'),
      ]);

      return jsonResponse({ settings: next });
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Invalid settings payload.' },
        400,
      );
    }
  }

  return jsonResponse({ error: 'Not found.' }, 404);
}
