import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  checkLoginRateLimit,
  clearFailedLogins,
  createAuthToken,
  hashPassword,
  getClientIp,
  recordFailedLogin,
  requireAdmin,
  verifyAuthToken,
  verifyPassword,
  verifySameOriginOrHeader,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  assertSafeRemoteUrl,
  fetchRemotePlaylistSafely,
  fetchRemoteStreamSafely,
  isValidStreamUrl,
  parseM3UContent,
  rewriteM3U8ForProxy,
} from './server/m3u.ts';
import { getDb, saveDb, slugify } from './server/store.ts';
import type { AdminStats, Channel, ParsedM3UEntry } from './src/types.ts';

const PORT = 3000;
const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
const LOGOS_DIR = path.resolve(UPLOADS_ROOT, 'logos');
fs.mkdirSync(LOGOS_DIR, { recursive: true });

const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedMimes = ['image/png', 'image/jpeg', 'image/webp'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PNG, JPEG, and WebP images are permitted.'));
    }
  },
});

const playlistUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});

function detectImageExtension(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return '.png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg';
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

function sanitizeText(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeOptionalUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  // Allow internal generated/uploaded assets safely
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/uploads/logos/')) {
    return trimmed;
  }
  if (isValidStreamUrl(trimmed)) {
    return trimmed;
  }
  throw new Error('URL must start with http://, https://, or be an uploaded asset path.');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Serve uploaded logos safely
  app.use('/uploads/logos', express.static(LOGOS_DIR, { fallthrough: false }));

  // Apply CSRF/Origin protection to API mutations
  app.use('/api', verifySameOriginOrHeader);

  // ---------------- PUBLIC API ----------------
  app.get('/api/bootstrap', (_req, res) => {
    const db = getDb();
    const activeChannels = db.channels
      .filter((c) => c.status === 'active')
      .sort((a, b) => a.display_order - b.display_order || b.id - a.id);

    const categories = [...db.categories].sort(
      (a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name),
    );

    res.json({
      settings: db.settings,
      categories,
      channels: activeChannels,
    });
  });

  app.get('/api/channels/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid channel ID.' });
      return;
    }
    const db = getDb();
    const channel = db.channels.find((c) => c.id === id && c.status === 'active');
    if (!channel) {
      res.status(404).json({ error: 'Channel not found or inactive.' });
      return;
    }
    channel.views = (channel.views || 0) + 1;
    saveDb(db);

    const related = db.channels
      .filter((c) => c.status === 'active' && c.id !== id && c.category_id === channel.category_id)
      .slice(0, 6);

    res.json({ channel, related });
  });

  // Bounded allowlist of stream & manifest-discovered URLs for the compatibility proxy
  const allowedStreamUrls = new Set<string>();

  app.get('/api/stream-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing stream URL.' });
      return;
    }

    try {
      const db = getDb();
      const isChannelRoot = db.channels.some(
        (c) => c.status === 'active' && c.stream_url === rawUrl,
      );
      if (!isChannelRoot && !allowedStreamUrls.has(rawUrl)) {
        res.status(403).json({ error: 'Stream URL is not in the active channel list.' });
        return;
      }

      const { finalUrl, contentType, buffer } = await fetchRemoteStreamSafely(rawUrl);
      const lowerUrl = finalUrl.toLowerCase();
      const lowerType = contentType.toLowerCase();
      const isPlaylist =
        lowerType.includes('mpegurl') ||
        lowerType.includes('m3u') ||
        lowerUrl.includes('.m3u8') ||
        buffer.subarray(0, 7).toString('utf8') === '#EXTM3U';

      if (isPlaylist) {
        const text = buffer.toString('utf8');
        // Record discovered sub-playlist / segment / key URLs in bounded allowlist
        if (allowedStreamUrls.size > 5000) {
          allowedStreamUrls.clear();
        }
        for (const line of text.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          if (trimmed.startsWith('#')) {
            const uriMatch = trimmed.match(/URI="([^"]+)"/i);
            if (uriMatch?.[1]) {
              try {
                allowedStreamUrls.add(new URL(uriMatch[1], finalUrl).toString());
              } catch {
                // ignore malformed ref
              }
            }
          } else {
            try {
              allowedStreamUrls.add(new URL(trimmed, finalUrl).toString());
            } catch {
              // ignore malformed ref
            }
          }
        }

        const rewritten = rewriteM3U8ForProxy(text, finalUrl);
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(rewritten);
        return;
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.send(buffer);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to proxy stream.',
      });
    }
  });

  // ---------------- AUTH API ----------------
  app.get('/api/auth/status', (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
    const needsSetup = db.admins.length === 0 && !envPasscodeSet;

    let authenticatedAdmin = null;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const payload = verifyAuthToken(authHeader.slice(7).trim());
      if (payload) {
        authenticatedAdmin = {
          id: payload.sub,
          username: payload.username,
          email: payload.email,
        };
      }
    }

    res.json({
      needsSetup,
      admin: authenticatedAdmin,
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    const db = getDb();
    const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
    if (db.admins.length > 0 || envPasscodeSet) {
      res.status(403).json({ error: 'Installer is locked. An administrator account already exists.' });
      return;
    }

    const username = sanitizeText(req.body?.username, 60);
    const email = sanitizeText(req.body?.email, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const siteName = sanitizeText(req.body?.site_name, 80);

    if (username.length < 3) {
      res.status(400).json({ error: 'Username must be at least 3 characters.' });
      return;
    }
    if (!email.includes('@') || email.length < 5) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    const newAdmin = {
      id: db.nextIds.admin++,
      username,
      email,
      password_hash: hashPassword(password),
      created_at: new Date().toISOString(),
    };
    db.admins.push(newAdmin);
    if (siteName) {
      db.settings.site_name = siteName;
      db.settings.homepage_title = `${siteName} — Live TV Broadcast Platform`;
    }
    saveDb(db);

    const token = createAuthToken({
      sub: newAdmin.id,
      username: newAdmin.username,
      email: newAdmin.email,
    });

    res.status(201).json({
      token,
      admin: {
        id: newAdmin.id,
        username: newAdmin.username,
        email: newAdmin.email,
        created_at: newAdmin.created_at,
      },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = getClientIp(req);
    const rate = checkLoginRateLimit(ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many failed login attempts. Try again in ${rate.retryAfterSec} seconds.`,
      });
      return;
    }

    const identifier = sanitizeText(req.body?.username, 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!password) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    const db = getDb();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (envPasscode) {
      const a = Buffer.from(password);
      const b = Buffer.from(envPasscode);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        clearFailedLogins(ip);
        const token = createAuthToken({
          sub: 1,
          username: identifier || 'Administrator',
          email: 'admin@localhost',
        });
        res.json({
          token,
          admin: { id: 1, username: identifier || 'Administrator', email: 'admin@localhost' },
        });
        return;
      }
    }

    const matchedAdmin = db.admins.find(
      (a) =>
        a.username.toLowerCase() === identifier.toLowerCase() ||
        a.email.toLowerCase() === identifier.toLowerCase(),
    );

    if (!matchedAdmin || !verifyPassword(password, matchedAdmin.password_hash)) {
      recordFailedLogin(ip);
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    clearFailedLogins(ip);
    const token = createAuthToken({
      sub: matchedAdmin.id,
      username: matchedAdmin.username,
      email: matchedAdmin.email,
    });

    res.json({
      token,
      admin: {
        id: matchedAdmin.id,
        username: matchedAdmin.username,
        email: matchedAdmin.email,
        created_at: matchedAdmin.created_at,
      },
    });
  });

  // ---------------- PROTECTED ADMIN API ----------------
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const db = getDb();
    const stats: AdminStats = {
      total_channels: db.channels.length,
      active_channels: db.channels.filter((c) => c.status === 'active').length,
      inactive_channels: db.channels.filter((c) => c.status === 'inactive').length,
      featured_channels: db.channels.filter((c) => c.featured).length,
      total_categories: db.categories.length,
      total_playlists: db.playlists.length,
    };

    res.json({
      stats,
      channels: [...db.channels].sort((a, b) => a.display_order - b.display_order || b.id - a.id),
      categories: [...db.categories].sort((a, b) => a.display_order - b.display_order),
      playlists: [...db.playlists].sort((a, b) => b.id - a.id),
      settings: db.settings,
    });
  });

  // Upload channel or site logo safely
  app.post('/api/admin/upload-logo', requireAdmin, logoUpload.single('logo'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'No image file provided.' });
      return;
    }
    const ext = detectImageExtension(req.file.buffer);
    if (!ext) {
      res.status(400).json({ error: 'Uploaded file is not a valid PNG, JPEG, or WebP image.' });
      return;
    }
    const filename = `${crypto.randomUUID()}${ext}`;
    const targetPath = path.resolve(LOGOS_DIR, filename);
    if (!targetPath.startsWith(LOGOS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }
    fs.writeFileSync(targetPath, req.file.buffer);
    res.json({ url: `/uploads/logos/${filename}` });
  });

  // Channel CRUD
  app.post('/api/admin/channels', requireAdmin, (req, res) => {
    try {
      const db = getDb();
      const name = sanitizeText(req.body?.name, 120);
      const streamUrl = sanitizeText(req.body?.stream_url, 1000);
      if (!name) {
        res.status(400).json({ error: 'Channel name is required.' });
        return;
      }
      if (!isValidStreamUrl(streamUrl)) {
        res.status(400).json({ error: 'Stream URL must be a valid HTTP or HTTPS URL.' });
        return;
      }
      const logo = sanitizeOptionalUrl(req.body?.logo);
      const banner = sanitizeOptionalUrl(req.body?.banner);
      const categoryId = Number(req.body?.category_id) || db.categories[0]?.id || 1;
      const country = sanitizeText(req.body?.country, 80) || 'International';
      const description = sanitizeText(req.body?.description, 1000);
      const status = req.body?.status === 'inactive' ? 'inactive' : 'active';
      const featured = Boolean(req.body?.featured);
      const displayOrder = Number(req.body?.display_order) || db.channels.length + 1;
      const now = new Date().toISOString();

      const channel: Channel = {
        id: db.nextIds.channel++,
        name,
        logo,
        banner: banner || undefined,
        stream_url: streamUrl,
        category_id: categoryId,
        country,
        description,
        status,
        featured,
        display_order: displayOrder,
        playlist_id: null,
        views: 0,
        created_at: now,
        updated_at: now,
      };
      db.channels.push(channel);
      saveDb(db);
      res.status(201).json({ channel });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid channel payload.' });
    }
  });

  app.put('/api/admin/channels/:id', requireAdmin, (req, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      const idx = db.channels.findIndex((c) => c.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Channel not found.' });
        return;
      }
      const existing = db.channels[idx];
      const name = req.body?.name !== undefined ? sanitizeText(req.body.name, 120) : existing.name;
      const streamUrl = req.body?.stream_url !== undefined ? sanitizeText(req.body.stream_url, 1000) : existing.stream_url;
      if (!name) {
        res.status(400).json({ error: 'Channel name cannot be empty.' });
        return;
      }
      if (!isValidStreamUrl(streamUrl)) {
        res.status(400).json({ error: 'Stream URL must be a valid HTTP or HTTPS URL.' });
        return;
      }

      const updated: Channel = {
        ...existing,
        name,
        stream_url: streamUrl,
        logo: req.body?.logo !== undefined ? sanitizeOptionalUrl(req.body.logo) : existing.logo,
        banner: req.body?.banner !== undefined ? sanitizeOptionalUrl(req.body.banner) || undefined : existing.banner,
        category_id: req.body?.category_id !== undefined ? Number(req.body.category_id) : existing.category_id,
        country: req.body?.country !== undefined ? sanitizeText(req.body.country, 80) || 'International' : existing.country,
        description: req.body?.description !== undefined ? sanitizeText(req.body.description, 1000) : existing.description,
        status: req.body?.status === 'inactive' ? 'inactive' : req.body?.status === 'active' ? 'active' : existing.status,
        featured: req.body?.featured !== undefined ? Boolean(req.body.featured) : existing.featured,
        display_order: req.body?.display_order !== undefined ? Number(req.body.display_order) : existing.display_order,
        updated_at: new Date().toISOString(),
      };
      db.channels[idx] = updated;
      saveDb(db);
      res.json({ channel: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid update payload.' });
    }
  });

  app.delete('/api/admin/channels/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const before = db.channels.length;
    db.channels = db.channels.filter((c) => c.id !== id);
    if (db.channels.length === before) {
      res.status(404).json({ error: 'Channel not found.' });
      return;
    }
    saveDb(db);
    res.json({ deleted: true });
  });

  app.post('/api/admin/channels/:id/check', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const channel = db.channels.find((c) => c.id === id);
    if (!channel) {
      res.status(404).json({ error: 'Channel not found.' });
      return;
    }

    const started = Date.now();
    try {
      const safeUrl = (await assertSafeRemoteUrl(channel.stream_url)).toString();
      const response = await fetch(safeUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(6000),
        headers: { 'User-Agent': 'AetherStream-HealthCheck/1.0' },
      });
      const latencyMs = Date.now() - started;
      res.json({
        ok: response.ok || (response.status >= 300 && response.status < 400),
        status: response.status,
        latencyMs,
      });
    } catch (err) {
      res.json({
        ok: false,
        status: 0,
        latencyMs: Date.now() - started,
        error: err instanceof Error ? err.message : 'Connection failed.',
      });
    }
  });

  // Category CRUD
  app.post('/api/admin/categories', requireAdmin, (req, res) => {
    const db = getDb();
    const name = sanitizeText(req.body?.name, 60);
    const icon = sanitizeText(req.body?.icon, 40) || 'Tv';
    const displayOrder = Number(req.body?.display_order) || db.categories.length + 1;
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = slugify(name);
    if (db.categories.some((c) => c.slug === slug)) {
      res.status(409).json({ error: 'A category with that name already exists.' });
      return;
    }
    const category = {
      id: db.nextIds.category++,
      name,
      slug,
      icon,
      display_order: displayOrder,
    };
    db.categories.push(category);
    saveDb(db);
    res.status(201).json({ category });
  });

  app.put('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    const idx = db.categories.findIndex((c) => c.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const name = sanitizeText(req.body?.name, 60) || db.categories[idx].name;
    const icon = sanitizeText(req.body?.icon, 40) || db.categories[idx].icon;
    const displayOrder =
      req.body?.display_order !== undefined ? Number(req.body.display_order) : db.categories[idx].display_order;

    db.categories[idx] = {
      ...db.categories[idx],
      name,
      slug: slugify(name),
      icon,
      display_order: displayOrder,
    };
    saveDb(db);
    res.json({ category: db.categories[idx] });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const db = getDb();
    if (db.categories.length <= 1) {
      res.status(400).json({ error: 'At least one category must remain.' });
      return;
    }
    const fallback = db.categories.find((c) => c.id !== id);
    if (!fallback) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    db.categories = db.categories.filter((c) => c.id !== id);
    for (const ch of db.channels) {
      if (ch.category_id === id) ch.category_id = fallback.id;
    }
    saveDb(db);
    res.json({ deleted: true });
  });

  // M3U Preview (from SSRF-checked URL, uploaded file, or pasted raw text)
  app.post('/api/admin/playlists/preview-url', requireAdmin, async (req, res) => {
    try {
      const playlistUrl = sanitizeText(req.body?.playlist_url, 1000);
      if (!playlistUrl) {
        res.status(400).json({ error: 'Playlist URL is required.' });
        return;
      }
      const content = await fetchRemotePlaylistSafely(playlistUrl);
      const entries = parseM3UContent(content);
      res.json({ entries, source_url: playlistUrl });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse remote playlist.' });
    }
  });

  app.post('/api/admin/playlists/preview-file', requireAdmin, playlistUpload.single('file'), (req, res) => {
    try {
      let text = '';
      if (req.file) {
        text = req.file.buffer.toString('utf8');
      } else if (typeof req.body?.raw_text === 'string') {
        text = req.body.raw_text;
      } else {
        res.status(400).json({ error: 'Upload an M3U/M3U8 file or paste playlist content.' });
        return;
      }
      const entries = parseM3UContent(text);
      res.json({ entries });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse playlist file.' });
    }
  });

  // Commit selected M3U entries to database
  app.post('/api/admin/playlists/commit', requireAdmin, (req, res) => {
    try {
      const db = getDb();
      const playlistName = sanitizeText(req.body?.playlist_name, 100) || 'Imported M3U Playlist';
      const playlistUrl = sanitizeText(req.body?.playlist_url, 1000) || 'Uploaded M3U File';
      const sourceType: 'url' | 'file' | 'manual' =
        req.body?.source_type === 'url'
          ? 'url'
          : req.body?.source_type === 'file'
          ? 'file'
          : 'manual';
      const defaultCountry = sanitizeText(req.body?.country, 80) || 'International';
      const rawEntries = Array.isArray(req.body?.entries) ? (req.body.entries as ParsedM3UEntry[]) : [];

      if (rawEntries.length === 0) {
        res.status(400).json({ error: 'Select at least one channel to import.' });
        return;
      }

      const now = new Date().toISOString();
      const playlistId = db.nextIds.playlist++;
      let importedCount = 0;

      for (const item of rawEntries) {
        const streamUrl = sanitizeText(item.stream_url, 1000);
        if (!isValidStreamUrl(streamUrl)) continue;

        const groupTitle = sanitizeText(item.group_title, 60) || 'International';
        const slug = slugify(groupTitle);
        let category = db.categories.find(
          (c) => c.slug === slug || c.name.toLowerCase() === groupTitle.toLowerCase(),
        );
        if (!category) {
          category = {
            id: db.nextIds.category++,
            name: groupTitle,
            slug,
            icon: 'Tv',
            display_order: db.categories.length + 1,
          };
          db.categories.push(category);
        }

        const logo = item.tvg_logo && isValidStreamUrl(item.tvg_logo) ? item.tvg_logo : '';
        const name = sanitizeText(item.name || item.tvg_name, 120) || 'Imported Channel';

        db.channels.push({
          id: db.nextIds.channel++,
          name,
          logo,
          stream_url: streamUrl,
          category_id: category.id,
          country: defaultCountry,
          description: `Imported from ${playlistName}`,
          status: 'active',
          featured: false,
          display_order: db.channels.length + 1,
          playlist_id: playlistId,
          views: 0,
          created_at: now,
          updated_at: now,
        });
        importedCount++;
      }

      const playlist = {
        id: playlistId,
        playlist_name: playlistName,
        playlist_url: playlistUrl,
        source_type: sourceType,
        channel_count: importedCount,
        last_imported: now,
        status: 'active' as const,
      };
      db.playlists.push(playlist);
      saveDb(db);
      res.status(201).json({ playlist, imported_count: importedCount });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save imported playlist.' });
    }
  });

  // Refresh URL playlist
  app.post('/api/admin/playlists/:id/refresh', requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      const playlist = db.playlists.find((p) => p.id === id);
      if (!playlist) {
        res.status(404).json({ error: 'Playlist not found.' });
        return;
      }
      if (playlist.source_type !== 'url' || !isValidStreamUrl(playlist.playlist_url)) {
        res.status(400).json({ error: 'Only URL-based playlists can be refreshed remotely.' });
        return;
      }

      const content = await fetchRemotePlaylistSafely(playlist.playlist_url);
      const entries = parseM3UContent(content);
      const now = new Date().toISOString();

      // Remove old channels belonging to this playlist and re-populate
      db.channels = db.channels.filter((c) => c.playlist_id !== id);
      let importedCount = 0;

      for (const item of entries) {
        if (!isValidStreamUrl(item.stream_url)) continue;
        const groupTitle = sanitizeText(item.group_title, 60) || 'International';
        const slug = slugify(groupTitle);
        let category = db.categories.find((c) => c.slug === slug);
        if (!category) {
          category = {
            id: db.nextIds.category++,
            name: groupTitle,
            slug,
            icon: 'Tv',
            display_order: db.categories.length + 1,
          };
          db.categories.push(category);
        }
        db.channels.push({
          id: db.nextIds.channel++,
          name: sanitizeText(item.name || item.tvg_name, 120) || 'Channel',
          logo: item.tvg_logo && isValidStreamUrl(item.tvg_logo) ? item.tvg_logo : '',
          stream_url: item.stream_url,
          category_id: category.id,
          country: 'International',
          description: `Imported from ${playlist.playlist_name}`,
          status: 'active',
          featured: false,
          display_order: db.channels.length + 1,
          playlist_id: playlist.id,
          views: 0,
          created_at: now,
          updated_at: now,
        });
        importedCount++;
      }

      playlist.channel_count = importedCount;
      playlist.last_imported = now;
      saveDb(db);
      res.json({ playlist, imported_count: importedCount });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Refresh failed.' });
    }
  });

  app.delete('/api/admin/playlists/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const removeChannels = req.query.removeChannels === 'true';
    const db = getDb();
    const before = db.playlists.length;
    db.playlists = db.playlists.filter((p) => p.id !== id);
    if (db.playlists.length === before) {
      res.status(404).json({ error: 'Playlist not found.' });
      return;
    }
    if (removeChannels) {
      db.channels = db.channels.filter((c) => c.playlist_id !== id);
    } else {
      for (const c of db.channels) {
        if (c.playlist_id === id) c.playlist_id = null;
      }
    }
    saveDb(db);
    res.json({ deleted: true });
  });

  // Website Settings
  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    try {
      const db = getDb();
      const s = req.body || {};
      db.settings = {
        site_name: sanitizeText(s.site_name, 80) || db.settings.site_name,
        site_logo: s.site_logo !== undefined ? sanitizeOptionalUrl(s.site_logo) : db.settings.site_logo,
        favicon: s.favicon !== undefined ? sanitizeOptionalUrl(s.favicon) : db.settings.favicon,
        site_description: sanitizeText(s.site_description, 400),
        homepage_title: sanitizeText(s.homepage_title, 120) || db.settings.homepage_title,
        footer_text: sanitizeText(s.footer_text, 240),
        default_theme: s.default_theme === 'light' ? 'light' : 'dark',
        maintenance_mode: Boolean(s.maintenance_mode),
      };
      saveDb(db);
      res.json({ settings: db.settings });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid settings payload.' });
    }
  });

  // Vite Dev Middleware or Static Production Build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AetherStream Live TV server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
