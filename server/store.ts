import fs from 'node:fs';
import path from 'node:path';
import type { Category, Channel, Playlist, SiteSettings } from '../src/types.ts';

export interface StoredAdmin {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  created_at: string;
}

export interface DatabaseState {
  admins: StoredAdmin[];
  categories: Category[];
  channels: Channel[];
  playlists: Playlist[];
  settings: SiteSettings;
  nextIds: {
    admin: number;
    category: number;
    channel: number;
    playlist: number;
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const DEFAULT_CATEGORIES: Category[] = [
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

// Strictly public, legally authorized open-source / test HLS streams
const DEFAULT_CHANNELS: Channel[] = [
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

const DEFAULT_PLAYLISTS: Playlist[] = [
  {
    id: 1,
    playlist_name: 'Open Public HLS Showcase',
    playlist_url: 'Built-in authorized open-source test streams',
    source_type: 'manual',
    channel_count: 6,
    last_imported: nowIso,
    status: 'active',
  },
];

const DEFAULT_SETTINGS: SiteSettings = {
  site_name: 'AetherStream',
  site_logo: '/src/assets/images/brand_site_emblem_1797516812698.jpg',
  favicon: '/src/assets/images/brand_site_emblem_1797516812698.jpg',
  site_description: 'Watch live public television streams, curated broadcast channels, and M3U8 feeds in crystal-clear adaptive HLS.',
  homepage_title: 'AetherStream — Live TV Broadcast Platform',
  footer_text: 'AetherStream Live Broadcast Platform. Authorized public & open-source test streams only.',
  default_theme: 'dark',
  maintenance_mode: false,
};

function createInitialState(): DatabaseState {
  return {
    admins: [],
    categories: DEFAULT_CATEGORIES,
    channels: DEFAULT_CHANNELS,
    playlists: DEFAULT_PLAYLISTS,
    settings: DEFAULT_SETTINGS,
    nextIds: {
      admin: 1,
      category: 10,
      channel: 7,
      playlist: 2,
    },
  };
}

let cachedState: DatabaseState | null = null;

export function getDb(): DatabaseState {
  if (cachedState) return cachedState;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      cachedState = JSON.parse(raw) as DatabaseState;
      return cachedState;
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }
  cachedState = createInitialState();
  saveDb(cachedState);
  return cachedState;
}

export function saveDb(state: DatabaseState): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tempFile, DB_FILE);
  cachedState = state;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'category';
}
