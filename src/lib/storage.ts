const FAVORITES_KEY = 'aetherstream_favorites_v1';
const RECENT_KEY = 'aetherstream_recent_v1';
const PROGRESS_KEY = 'aetherstream_progress_v1';

export interface WatchProgressEntry {
  channelId: number;
  positionSec: number;
  durationSec: number;
  updatedAt: number;
}

export function getFavoriteIds(): number[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteId(channelId: number): number[] {
  const current = getFavoriteIds();
  const exists = current.includes(channelId);
  const next = exists ? current.filter((id) => id !== channelId) : [channelId, ...current];
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function getRecentlyWatchedIds(): number[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

export function recordRecentlyWatched(channelId: number): number[] {
  const current = getRecentlyWatchedIds().filter((id) => id !== channelId);
  const next = [channelId, ...current].slice(0, 12);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function getWatchProgressMap(): Record<number, WatchProgressEntry> {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveWatchProgress(channelId: number, positionSec: number, durationSec: number): void {
  if (!Number.isFinite(positionSec) || !Number.isFinite(durationSec) || durationSec <= 0) return;
  try {
    const map = getWatchProgressMap();
    map[channelId] = {
      channelId,
      positionSec,
      durationSec,
      updatedAt: Date.now(),
    };
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}
