import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  Play,
  Search,
  Tv,
  Wrench,
} from 'lucide-react';
import type { Category, Channel, SiteSettings } from '../types.ts';
import type { WatchProgressEntry } from '../lib/storage.ts';
import { ChannelCard } from './ChannelCard.tsx';
import { CategoryIcon } from './ChannelLogo.tsx';

const HERO_FALLBACK_IMG = '/src/assets/images/hero_broadcast_studio_1797516811860.jpg';
const PAGE_SIZE = 12;

interface SharedViewProps {
  channels: Channel[];
  categories: Category[];
  settings: SiteSettings;
  favoriteIds: number[];
  recentIds: number[];
  progressMap: Record<number, WatchProgressEntry>;
  onWatch: (channelId: number) => void;
  onToggleFavorite: (channelId: number) => void;
  onNavigateSearch: (initialQuery?: string, categoryId?: number | null) => void;
}

export function HomeView({
  channels,
  categories,
  settings,
  favoriteIds,
  recentIds,
  progressMap,
  onWatch,
  onToggleFavorite,
  onNavigateSearch,
}: SharedViewProps) {
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const featuredChannels = useMemo(
    () => channels.filter((c) => c.featured),
    [channels],
  );
  const [heroIndex, setHeroIndex] = useState(0);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [quickQuery, setQuickQuery] = useState('');
  const [page, setPage] = useState(1);

  const heroPool = featuredChannels.length > 0 ? featuredChannels : channels;
  const activeHero = heroPool[heroIndex % Math.max(1, heroPool.length)] || null;

  const continueWatching = useMemo(() => {
    return recentIds
      .map((id) => channels.find((c) => c.id === id))
      .filter((c): c is Channel => Boolean(c))
      .slice(0, 4);
  }, [recentIds, channels]);

  const popularChannels = useMemo(() => {
    return [...channels]
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 4);
  }, [channels]);

  const recentlyAdded = useMemo(() => {
    return [...channels]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 4);
  }, [channels]);

  const filteredChannels = useMemo(() => {
    return channels.filter((c) => {
      if (selectedCategoryId !== null && c.category_id !== selectedCategoryId) return false;
      if (quickQuery.trim()) {
        const q = quickQuery.trim().toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [channels, selectedCategoryId, quickQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredChannels.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedChannels = filteredChannels.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const getProgressPercent = (channelId: number): number | undefined => {
    const entry = progressMap[channelId];
    if (!entry || entry.durationSec <= 0) return undefined;
    return (entry.positionSec / entry.durationSec) * 100;
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-12">
      {/* Featured Channel Hero Banner */}
      {activeHero ? (
        <section className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-[#0F131B] min-h-[380px] sm:min-h-[440px] flex items-end">
          <img
            src={activeHero.banner || activeHero.logo || HERO_FALLBACK_IMG}
            alt={activeHero.name}
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = HERO_FALLBACK_IMG;
            }}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-[#0B0D12]/65 to-black/25" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D12]/90 via-[#0B0D12]/45 to-transparent" />

          <div className="relative z-10 w-full p-6 sm:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="max-w-2xl space-y-4">
              <div className="flex items-center gap-3 text-xs font-medium text-slate-300">
                <span className="inline-flex items-center gap-1.5 text-white font-semibold tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-red-500" aria-hidden="true" />
                  <span>LIVE</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>Featured Broadcast</span>
                <span aria-hidden="true">·</span>
                <span>{categoryMap.get(activeHero.category_id)?.name || 'Live TV'}</span>
                <span aria-hidden="true">·</span>
                <span>{activeHero.country}</span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight leading-[1.1] [text-wrap:balance]">
                {activeHero.name}
              </h1>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                {activeHero.description || settings.site_description}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onWatch(activeHero.id)}
                  className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Watch Live Stream</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleFavorite(activeHero.id)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-medium bg-white/10 hover:bg-white/20 text-white backdrop-blur-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Heart
                    className={`w-4 h-4 ${favoriteIds.includes(activeHero.id) ? 'fill-amber-400 text-amber-400' : ''}`}
                  />
                  <span>{favoriteIds.includes(activeHero.id) ? 'Saved in Favorites' : 'Save Channel'}</span>
                </button>
              </div>
            </div>

            {/* Hero Channel Switcher */}
            {heroPool.length > 1 && (
              <div className="flex flex-col gap-2 lg:w-72 shrink-0">
                <span className="text-xs font-medium text-slate-400">Up Next in Featured</span>
                <div className="space-y-1.5">
                  {heroPool.slice(0, 3).map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setHeroIndex(idx)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                        activeHero.id === item.id
                          ? 'bg-white/15 border-amber-500/60 text-white'
                          : 'bg-black/40 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span className="text-sm font-medium truncate">{item.name}</span>
                      <span className="text-xs text-slate-400 shrink-0">
                        {categoryMap.get(item.category_id)?.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] p-10 text-center space-y-3">
          <Tv className="w-10 h-10 text-amber-500 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {settings.homepage_title}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
            No active channels are published yet. Administrators can add streams or import M3U playlists from the Admin Panel.
          </p>
        </section>
      )}

      {/* Search & Category Filter Toolbar */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0">
          <button
            type="button"
            onClick={() => {
              setSelectedCategoryId(null);
              setPage(1);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategoryId === null
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-200/70 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
            }`}
          >
            All Channels
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCategoryId(cat.id);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategoryId === cat.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-200/70 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
              }`}
            >
              <CategoryIcon name={cat.icon} className="w-3.5 h-3.5" />
              <span>{cat.name}</span>
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (quickQuery.trim()) {
              onNavigateSearch(quickQuery, selectedCategoryId);
            }
          }}
          className="relative w-full md:w-72 shrink-0"
        >
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={quickQuery}
            onChange={(e) => {
              setQuickQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Filter channels by name..."
            className="w-full pl-9 pr-3 py-2 rounded-lg text-sm bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
          />
        </form>
      </section>

      {/* Continue Watching / Recently Watched */}
      {continueWatching.length > 0 && selectedCategoryId === null && !quickQuery && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-500" />
              <span>Continue Watching</span>
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {continueWatching.map((channel) => (
              <ChannelCard
                key={channel.id}
                channel={channel}
                category={categoryMap.get(channel.category_id)}
                isFavorite={favoriteIds.includes(channel.id)}
                progressPercent={getProgressPercent(channel.id)}
                onWatch={onWatch}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        </section>
      )}

      {/* Featured & Popular Row when unfiltered */}
      {selectedCategoryId === null && !quickQuery && popularChannels.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Popular TV Channels
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">Most watched live feeds</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {popularChannels.map((channel) => (
              <ChannelCard
                key={channel.id}
                channel={channel}
                category={categoryMap.get(channel.category_id)}
                isFavorite={favoriteIds.includes(channel.id)}
                progressPercent={getProgressPercent(channel.id)}
                onWatch={onWatch}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        </section>
      )}

      {/* All / Filtered Channels Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            {selectedCategoryId
              ? `${categoryMap.get(selectedCategoryId)?.name || 'Category'} Channels`
              : quickQuery
              ? 'Matching Channels'
              : 'All Live Channels'}
          </h2>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {filteredChannels.length} channels
          </span>
        </div>

        {pagedChannels.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] p-10 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No channels matched your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId(null);
                setQuickQuery('');
              }}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {pagedChannels.map((channel) => (
              <ChannelCard
                key={channel.id}
                channel={channel}
                category={categoryMap.get(channel.category_id)}
                isFavorite={favoriteIds.includes(channel.id)}
                progressPercent={getProgressPercent(channel.id)}
                onWatch={onWatch}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="pt-4 flex items-center justify-center gap-3">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>

      {/* Recently Added Section */}
      {selectedCategoryId === null && !quickQuery && recentlyAdded.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Recently Added
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">Newest streams on the platform</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {recentlyAdded.map((channel) => (
              <ChannelCard
                key={`recent-${channel.id}`}
                channel={channel}
                category={categoryMap.get(channel.category_id)}
                isFavorite={favoriteIds.includes(channel.id)}
                progressPercent={getProgressPercent(channel.id)}
                onWatch={onWatch}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function CategoriesView({
  channels,
  categories,
  favoriteIds,
  progressMap,
  onWatch,
  onToggleFavorite,
}: SharedViewProps) {
  const [activeCategoryId, setActiveCategoryId] = useState<number | null>(null);
  const [countryFilter, setCountryFilter] = useState<string>('ALL');

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const countries = useMemo(() => {
    const set = new Set(channels.map((c) => c.country).filter(Boolean));
    return ['ALL', ...Array.from(set).sort()];
  }, [channels]);

  const countsByCategory = useMemo(() => {
    const map = new Map<number, number>();
    for (const c of channels) {
      map.set(c.category_id, (map.get(c.category_id) || 0) + 1);
    }
    return map;
  }, [channels]);

  const filtered = useMemo(() => {
    return channels.filter((c) => {
      if (activeCategoryId !== null && c.category_id !== activeCategoryId) return false;
      if (countryFilter !== 'ALL' && c.country !== countryFilter) return false;
      return true;
    });
  }, [channels, activeCategoryId, countryFilter]);

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
            Channel Categories
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Browse live television streams organized by broadcast genre and region.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="country-select" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Country
          </label>
          <select
            id="country-select"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
          >
            {countries.map((country) => (
              <option key={country} value={country}>
                {country === 'ALL' ? 'All Countries' : country}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <button
          type="button"
          onClick={() => setActiveCategoryId(null)}
          className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
            activeCategoryId === null
              ? 'bg-amber-500 border-amber-500 text-slate-950'
              : 'bg-white dark:bg-[#131720] border-slate-200 dark:border-white/10 text-slate-900 dark:text-white hover:border-amber-500/50'
          }`}
        >
          <div className="flex items-center justify-between">
            <Tv className="w-5 h-5" />
            <span className="font-mono text-xs tabular-nums">{channels.length}</span>
          </div>
          <div className="mt-3 font-display font-semibold text-sm">All Categories</div>
        </button>

        {categories.map((cat) => {
          const isActive = activeCategoryId === cat.id;
          const count = countsByCategory.get(cat.id) || 0;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategoryId(cat.id)}
              className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                isActive
                  ? 'bg-amber-500 border-amber-500 text-slate-950'
                  : 'bg-white dark:bg-[#131720] border-slate-200 dark:border-white/10 text-slate-900 dark:text-white hover:border-amber-500/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <CategoryIcon name={cat.icon} className="w-5 h-5" />
                <span className="font-mono text-xs tabular-nums">{count}</span>
              </div>
              <div className="mt-3 font-display font-semibold text-sm truncate">{cat.name}</div>
            </button>
          );
        })}
      </div>

      {/* Filtered Results */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {filtered.map((channel) => (
          <ChannelCard
            key={channel.id}
            channel={channel}
            category={categoryMap.get(channel.category_id)}
            isFavorite={favoriteIds.includes(channel.id)}
            progressPercent={
              progressMap[channel.id]
                ? (progressMap[channel.id].positionSec / progressMap[channel.id].durationSec) * 100
                : undefined
            }
            onWatch={onWatch}
            onToggleFavorite={onToggleFavorite}
          />
        ))}
      </div>
    </div>
  );
}

export function SearchView({
  channels,
  categories,
  favoriteIds,
  onWatch,
  onToggleFavorite,
  initialQuery = '',
  initialCategoryId = null,
}: SharedViewProps & { initialQuery?: string; initialCategoryId?: number | null }) {
  const [query, setQuery] = useState(initialQuery);
  const [categoryId, setCategoryId] = useState<number | null>(initialCategoryId);
  const [country, setCountry] = useState('ALL');
  const [page, setPage] = useState(1);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const countries = useMemo(
    () => ['ALL', ...Array.from(new Set(channels.map((c) => c.country).filter(Boolean))).sort()],
    [channels],
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return channels.filter((c) => {
      if (categoryId !== null && c.category_id !== categoryId) return false;
      if (country !== 'ALL' && c.country !== country) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (categoryMap.get(c.category_id)?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [channels, query, categoryId, country, categoryMap]);

  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paged = results.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Search Live Channels
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Find streams by channel name, category, or broadcast country.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 p-4 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search channel name, genre, or keyword..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
          />
        </div>

        <div className="md:col-span-3">
          <select
            value={categoryId ?? ''}
            onChange={(e) => {
              setCategoryId(e.target.value ? Number(e.target.value) : null);
              setPage(1);
            }}
            aria-label="Filter by category"
            className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by country"
            className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
          >
            {countries.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Countries' : c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {paged.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] p-12 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No live TV channels match your search criteria.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {paged.map((channel) => (
            <ChannelCard
              key={channel.id}
              channel={channel}
              category={categoryMap.get(channel.category_id)}
              isFavorite={favoriteIds.includes(channel.id)}
              onWatch={onWatch}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
          >
            Previous
          </button>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export function FavoritesView({
  channels,
  categories,
  favoriteIds,
  recentIds,
  onWatch,
  onToggleFavorite,
  onBrowseHome,
}: SharedViewProps & { onBrowseHome: () => void }) {
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const favoriteChannels = useMemo(
    () => favoriteIds.map((id) => channels.find((c) => c.id === id)).filter((c): c is Channel => Boolean(c)),
    [favoriteIds, channels],
  );

  const recentChannels = useMemo(
    () => recentIds.map((id) => channels.find((c) => c.id === id)).filter((c): c is Channel => Boolean(c)),
    [recentIds, channels],
  );

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-8 space-y-12">
      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
              Your Favorite Channels
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Saved locally in your browser for instant access.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {favoriteChannels.length} saved
          </span>
        </div>

        {favoriteChannels.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] p-12 text-center space-y-4">
            <Heart className="w-9 h-9 text-amber-500 mx-auto" />
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              You have not saved any favorite channels yet. Click the heart icon on any channel card to bookmark it here.
            </p>
            <button
              type="button"
              onClick={onBrowseHome}
              className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
            >
              Browse Live Channels
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {favoriteChannels.map((channel) => (
              <ChannelCard
                key={channel.id}
                channel={channel}
                category={categoryMap.get(channel.category_id)}
                isFavorite
                onWatch={onWatch}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          Recently Watched
        </h2>
        {recentChannels.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Channels you watch will appear here automatically.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {recentChannels.map((channel) => (
              <ChannelCard
                key={`hist-${channel.id}`}
                channel={channel}
                category={categoryMap.get(channel.category_id)}
                isFavorite={favoriteIds.includes(channel.id)}
                onWatch={onWatch}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function MaintenanceView({
  siteName,
  onOpenAdmin,
}: {
  siteName: string;
  onOpenAdmin: () => void;
}) {
  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] p-8 text-center space-y-4">
        <Wrench className="w-10 h-10 text-amber-500 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          {siteName} is Under Maintenance
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Our broadcast engineering team is performing scheduled updates. Please check back shortly.
        </p>
        <button
          type="button"
          onClick={onOpenAdmin}
          className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-amber-500 cursor-pointer"
        >
          Administrator Login
        </button>
      </div>
    </div>
  );
}
