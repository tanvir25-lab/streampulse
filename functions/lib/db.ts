import type { Category, Channel, Playlist, SiteSettings } from '../../src/types.ts';
import type { D1Database } from '../types.ts';

export const FALLBACK_CATEGORIES: Category[] = [
  { id: 1, name: 'Sports', slug: 'sports', icon: 'Trophy', display_order: 1 },
  { id: 2, name: 'News', slug: 'news', icon: 'Newspaper', display_order: 2 },
  { id: 3, name: 'Entertainment', slug: 'entertainment', icon: 'Sparkles', display_order: 3 },
  { id: 4, name: 'Movies', slug: 'movies', icon: 'Film', display_order: 4 },
  { id: 5, name: 'Music', slug: 'music', icon: 'Music', display_order: 5 },
  { id: 6, name: 'Kids', slug: 'kids', icon: 'Smile', display_order: 6 },
  { id: 7, name: 'Religious', slug: 'religious', icon: 'Sun', display_order: 7 },
  { id: 8, name: 'Documentary', slug: 'documentary', icon: 'Globe', display_order: 8 },
  { id: 9, name: 'International', slug: 'international', icon: 'Radio', display_order: 9 },
];

const nowIso = new Date().toISOString();

export const FALLBACK_CHANNELS: Channel[] = [
  {
    id: 1,
    name: 'Aether Documentary Earth',
    logo: '/src/assets/images/banner_documentary_earth_1797516811807.jpg',
    banner: '/src/assets/images/hero_broadcast_studio_1797516811860.jpg',
    stream_url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    category_id: 8,
    country: 'International',
    description: 'High-bitrate adaptive HLS showcase featuring open-source cinema and environmental broadcast feeds.',
    status: 'active',
    featured: true,
    display_order: 1,
    playlist_id: 1,
    views: 14820,
    created_at: nowIso,
    updated_at: nowIso,
  },
  {
    id: 2,
    name: 'Global News Studio',
    logo: '/src/assets/images/banner_news_desk_1797516813704.jpg',
    banner: '/src/assets/images/banner_news_desk_1797516813704.jpg',
    stream_url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
    category_id: 2,
    country: 'United States',
    description: 'Continuous multi-bitrate broadcast test feed demonstrating low-latency fMP4 HLS delivery and audio switching.',
    status: 'active',
    featured: true,
    display_order: 2,
    playlist_id: 1,
    views: 11240,
    created_at: nowIso,
    updated_at: nowIso,
  },
  {
    id: 3,
    name: 'Arena Sports Live',
    logo: '/src/assets/images/banner_sports_arena_1797516812035.jpg',
    banner: '/src/assets/images/banner_sports_arena_1797516812035.jpg',
    stream_url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
    category_id: 1,
    country: 'Netherlands',
    description: 'Public Creative Commons Tears of Steel adaptive HLS stream hosted via Unified Streaming.',
    status: 'active',
    featured: true,
    display_order: 3,
    playlist_id: 1,
    views: 9850,
    created_at: nowIso,
    updated_at: nowIso,
  },
  {
    id: 4,
    name: 'Cinema Open Premiere',
    logo: '/src/assets/images/hero_broadcast_studio_1797516811860.jpg',
    banner: '/src/assets/images/hero_broadcast_studio_1797516811860.jpg',
    stream_url: 'https://test-streams.mux.dev/tos_ismc/main.m3u8',
    category_id: 4,
    country: 'International',
    description: 'Blender Foundation Tears of Steel 1080p adaptive HLS showcase with multi-language audio.',
    status: 'active',
    featured: false,
    display_order: 4,
    playlist_id: 1,
    views: 8310,
    created_at: nowIso,
    updated_at: nowIso,
  },
  {
    id: 5,
    name: 'Metro Entertainment HD',
    logo: '/src/assets/images/brand_site_emblem_1797516812698.jpg',
    stream_url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/bipbop_16x9/bipbop_16x9_variant.m3u8',
    category_id: 3,
    country: 'United Kingdom',
    description: '16:9 widescreen multi-variant HLS reference broadcast stream for adaptive bandwidth verification.',
    status: 'active',
    featured: false,
    display_order: 5,
    playlist_id: 1,
    views: 6120,
    created_at: nowIso,
    updated_at: nowIso,
  },
  {
    id: 6,
    name: 'Pulse Music & Culture',
    logo: '/src/assets/images/banner_documentary_earth_1797516811807.jpg',
    stream_url: 'https://test-streams.mux.dev/pts_shift/master.m3u8',
    category_id: 5,
    country: 'Canada',
    description: 'Multi-bitrate adaptive live HLS test broadcast feed.',
    status: 'active',
    featured: false,
    display_order: 6,
    playlist_id: 1,
    views: 4910,
    created_at: nowIso,
    updated_at: nowIso,
  },
  {
    id: 7,
    name: 'Classic Broadcast 4:3',
    logo: '/src/assets/images/brand_site_emblem_1797516812698.jpg',
    stream_url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/bipbop_4x3/bipbop_4x3_variant.m3u8',
    category_id: 9,
    country: 'United States',
    description: 'Standard-definition reference HLS test broadcast stream.',
    status: 'active',
    featured: false,
    display_order: 7,
    playlist_id: 1,
    views: 3420,
    created_at: nowIso,
    updated_at: nowIso,
  },
  {
    id: 8,
    name: 'Kids & Family Stream',
    logo: '/src/assets/images/hero_broadcast_studio_1797516811860.jpg',
    stream_url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_ts/master.m3u8',
    category_id: 6,
    country: 'International',
    description: 'MPEG-TS adaptive HLS broadcast test stream compatible across all browsers.',
    status: 'active',
    featured: false,
    display_order: 8,
    playlist_id: 1,
    views: 2890,
    created_at: nowIso,
    updated_at: nowIso,
  },
];

export const FALLBACK_SETTINGS: SiteSettings = {
  site_name: 'AetherStream',
  site_logo: '/src/assets/images/brand_site_emblem_1797516812698.jpg',
  favicon: '/src/assets/images/brand_site_emblem_1797516812698.jpg',
  site_description: 'Watch live public television streams, curated broadcast channels, and M3U8 feeds in crystal-clear adaptive HLS.',
  homepage_title: 'AetherStream — Live TV Broadcast Platform',
  footer_text: 'AetherStream Live Broadcast Platform. Authorized public & open-source test streams only.',
  default_theme: 'dark',
  maintenance_mode: false,
};

export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'category'
  );
}

let schemaInitialized = false;

export async function ensureD1Schema(db: D1Database): Promise<void> {
  if (schemaInitialized) return;

  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      icon TEXT NOT NULL DEFAULT 'Tv',
      display_order INTEGER NOT NULL DEFAULT 1
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS playlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      playlist_name TEXT NOT NULL,
      playlist_url TEXT NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'url',
      channel_count INTEGER NOT NULL DEFAULT 0,
      last_imported TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active'
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      logo TEXT NOT NULL DEFAULT '',
      banner TEXT NOT NULL DEFAULT '',
      stream_url TEXT NOT NULL,
      category_id INTEGER NOT NULL,
      country TEXT NOT NULL DEFAULT 'International',
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      featured INTEGER NOT NULL DEFAULT 0,
      display_order INTEGER NOT NULL DEFAULT 1,
      playlist_id INTEGER DEFAULT NULL,
      views INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS login_attempts (
      ip_address TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL DEFAULT 1,
      reset_at INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS uploaded_logos (
      filename TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`),
  ]);

  const catCount = await db.prepare('SELECT COUNT(*) AS cnt FROM categories').first<{ cnt: number }>();
  if (!catCount || catCount.cnt === 0) {
    const stmts = [
      ...FALLBACK_CATEGORIES.map((c) =>
        db
          .prepare('INSERT OR IGNORE INTO categories (id, name, slug, icon, display_order) VALUES (?, ?, ?, ?, ?)')
          .bind(c.id, c.name, c.slug, c.icon, c.display_order),
      ),
      db
        .prepare(
          'INSERT OR IGNORE INTO playlists (id, playlist_name, playlist_url, source_type, channel_count, last_imported, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .bind(
          1,
          'Open Public HLS Showcase',
          'Built-in authorized open-source test streams',
          'manual',
          FALLBACK_CHANNELS.length,
          nowIso,
          'active',
        ),
      ...FALLBACK_CHANNELS.map((ch) =>
        db
          .prepare(
            `INSERT OR IGNORE INTO channels (id, name, logo, banner, stream_url, category_id, country, description, status, featured, display_order, playlist_id, views, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            ch.id,
            ch.name,
            ch.logo,
            ch.banner || '',
            ch.stream_url,
            ch.category_id,
            ch.country,
            ch.description,
            ch.status,
            ch.featured ? 1 : 0,
            ch.display_order,
            ch.playlist_id ?? null,
            ch.views || 0,
            ch.created_at,
            ch.updated_at,
          ),
      ),
      db
        .prepare('INSERT OR IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)')
        .bind('site_name', FALLBACK_SETTINGS.site_name),
      db
        .prepare('INSERT OR IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)')
        .bind('site_logo', FALLBACK_SETTINGS.site_logo),
      db
        .prepare('INSERT OR IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)')
        .bind('favicon', FALLBACK_SETTINGS.favicon),
      db
        .prepare('INSERT OR IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)')
        .bind('site_description', FALLBACK_SETTINGS.site_description),
      db
        .prepare('INSERT OR IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)')
        .bind('homepage_title', FALLBACK_SETTINGS.homepage_title),
      db
        .prepare('INSERT OR IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)')
        .bind('footer_text', FALLBACK_SETTINGS.footer_text),
      db
        .prepare('INSERT OR IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)')
        .bind('default_theme', FALLBACK_SETTINGS.default_theme),
      db
        .prepare('INSERT OR IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)')
        .bind('maintenance_mode', 'false'),
    ];
    await db.batch(stmts);
  }

  schemaInitialized = true;
}

export function mapChannelRow(row: Record<string, unknown>): Channel {
  return {
    id: Number(row.id),
    name: String(row.name || ''),
    logo: String(row.logo || ''),
    banner: row.banner ? String(row.banner) : undefined,
    stream_url: String(row.stream_url || ''),
    category_id: Number(row.category_id),
    country: String(row.country || 'International'),
    description: String(row.description || ''),
    status: row.status === 'inactive' ? 'inactive' : 'active',
    featured: Boolean(row.featured),
    display_order: Number(row.display_order || 1),
    playlist_id: row.playlist_id != null ? Number(row.playlist_id) : null,
    views: Number(row.views || 0),
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
  };
}

export async function readSettingsFromD1(db: D1Database): Promise<SiteSettings> {
  const { results } = await db
    .prepare('SELECT setting_key, setting_value FROM settings WHERE setting_key NOT LIKE ?')
    .bind('\\_%')
    .all<{ setting_key: string; setting_value: string }>();
  const map = new Map(results.map((r) => [r.setting_key, r.setting_value]));
  return {
    site_name: map.get('site_name') || FALLBACK_SETTINGS.site_name,
    site_logo: map.get('site_logo') ?? FALLBACK_SETTINGS.site_logo,
    favicon: map.get('favicon') ?? FALLBACK_SETTINGS.favicon,
    site_description: map.get('site_description') ?? FALLBACK_SETTINGS.site_description,
    homepage_title: map.get('homepage_title') || FALLBACK_SETTINGS.homepage_title,
    footer_text: map.get('footer_text') ?? FALLBACK_SETTINGS.footer_text,
    default_theme: map.get('default_theme') === 'light' ? 'light' : 'dark',
    maintenance_mode: map.get('maintenance_mode') === 'true',
  };
}

export async function readPlaylistsFromD1(db: D1Database): Promise<Playlist[]> {
  const { results } = await db
    .prepare('SELECT * FROM playlists ORDER BY id DESC')
    .all<Record<string, unknown>>();
  return results.map((r) => ({
    id: Number(r.id),
    playlist_name: String(r.playlist_name),
    playlist_url: String(r.playlist_url),
    source_type: r.source_type === 'url' ? 'url' : r.source_type === 'file' ? 'file' : 'manual',
    channel_count: Number(r.channel_count || 0),
    last_imported: String(r.last_imported || ''),
    status: r.status === 'inactive' ? 'inactive' : 'active',
  }));
}
