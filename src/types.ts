export type ThemeMode = 'dark' | 'light';

export interface Category {
  id: number;
  name: string;
  slug: string;
  icon: string;
  display_order: number;
}

export interface Channel {
  id: number;
  name: string;
  logo: string;
  banner?: string;
  stream_url: string;
  category_id: number;
  country: string;
  description: string;
  status: 'active' | 'inactive';
  featured: boolean;
  display_order: number;
  playlist_id?: number | null;
  views?: number;
  created_at: string;
  updated_at: string;
}

export interface Playlist {
  id: number;
  playlist_name: string;
  playlist_url: string;
  source_type: 'url' | 'file' | 'manual';
  channel_count: number;
  last_imported: string;
  status: 'active' | 'inactive';
}

export interface SiteSettings {
  site_name: string;
  site_logo: string;
  favicon: string;
  site_description: string;
  homepage_title: string;
  footer_text: string;
  default_theme: ThemeMode;
  maintenance_mode: boolean;
}

export interface ParsedM3UEntry {
  tvg_id: string;
  tvg_name: string;
  tvg_logo: string;
  group_title: string;
  name: string;
  stream_url: string;
}

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  created_at: string;
}

export interface AdminStats {
  total_channels: number;
  active_channels: number;
  inactive_channels: number;
  featured_channels: number;
  total_categories: number;
  total_playlists: number;
}
