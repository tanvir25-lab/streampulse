import { useCallback, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { HlsPlayer } from './components/HlsPlayer.tsx';
import { ToastContainer, type ToastItem } from './components/Toast.tsx';
import { TopNav, type PublicPage } from './components/TopNav.tsx';
import {
  CategoriesView,
  FavoritesView,
  HomeView,
  MaintenanceView,
  SearchView,
} from './components/UserViews.tsx';
import {
  getFavoriteIds,
  getRecentlyWatchedIds,
  getWatchProgressMap,
  recordRecentlyWatched,
  toggleFavoriteId,
  type WatchProgressEntry,
} from './lib/storage.ts';
import type { Category, Channel, SiteSettings } from './types.ts';

const DEFAULT_SETTINGS: SiteSettings = {
  site_name: 'AetherStream',
  site_logo: '',
  favicon: '',
  site_description: 'Live TV streaming platform.',
  homepage_title: 'AetherStream Live TV',
  footer_text: 'AetherStream Live Broadcast Platform. Authorized public & open-source test streams only.',
  default_theme: 'dark',
  maintenance_mode: false,
};

export default function App() {
  const [page, setPage] = useState<PublicPage>('home');
  const [activeChannelId, setActiveChannelId] = useState<number | null>(null);
  const [searchInitQuery, setSearchInitQuery] = useState('');
  const [searchInitCat, setSearchInitCat] = useState<number | null>(null);

  const [channels, setChannels] = useState<Channel[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  // Auth token stored strictly in React memory (never localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);

  // User localStorage preferences
  const [favoriteIds, setFavoriteIds] = useState<number[]>(() => getFavoriteIds());
  const [recentIds, setRecentIds] = useState<number[]>(() => getRecentlyWatchedIds());
  const [progressMap, setProgressMap] = useState<Record<number, WatchProgressEntry>>(() =>
    getWatchProgressMap(),
  );
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap');
      if (!res.ok) throw new Error('Failed to load channels');
      const data = await res.json();
      setChannels(data.channels || []);
      setCategories(data.categories || []);
      if (data.settings) {
        setSettings(data.settings);
        setTheme(data.settings.default_theme === 'light' ? 'light' : 'dark');
        document.title = data.settings.homepage_title || data.settings.site_name;
      }
    } catch {
      addToast('error', 'Failed to load live TV channels.');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Sync URL path cleanly without full page reload
  useEffect(() => {
    const path = window.location.pathname;
    if (path.startsWith('/admin')) {
      setPage('admin');
    } else if (path.startsWith('/watch')) {
      const params = new URLSearchParams(window.location.search);
      const id = Number(params.get('id'));
      if (id > 0) {
        setActiveChannelId(id);
        setPage('watch');
      }
    }
  }, []);

  const navigateTo = (nextPage: PublicPage) => {
    setPage(nextPage);
    if (nextPage === 'admin') {
      window.history.pushState({}, '', '/admin');
    } else if (nextPage !== 'watch') {
      window.history.pushState({}, '', nextPage === 'home' ? '/' : `/${nextPage}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleWatchChannel = async (channelId: number) => {
    setActiveChannelId(channelId);
    setPage('watch');
    window.history.pushState({}, '', `/watch?id=${channelId}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    const nextRecent = recordRecentlyWatched(channelId);
    setRecentIds(nextRecent);
    setProgressMap(getWatchProgressMap());

    // Record view count on server
    try {
      await fetch(`/api/channels/${channelId}`);
    } catch {
      // non-fatal
    }
  };

  const handleToggleFavorite = (channelId: number) => {
    const next = toggleFavoriteId(channelId);
    setFavoriteIds(next);
    const added = next.includes(channelId);
    addToast('success', added ? 'Channel saved to Favorites.' : 'Channel removed from Favorites.');
  };

  const handleNavigateSearch = (query = '', catId: number | null = null) => {
    setSearchInitQuery(query);
    setSearchInitCat(catId);
    navigateTo('search');
  };

  if (page === 'admin') {
    return (
      <>
        <AdminDashboard
          authToken={authToken}
          onSetAuthToken={setAuthToken}
          onBackToSite={() => navigateTo('home')}
          onDataMutated={fetchBootstrap}
          onToast={addToast}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (settings.maintenance_mode) {
    return (
      <>
        <MaintenanceView siteName={settings.site_name} onOpenAdmin={() => navigateTo('admin')} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const activeChannel =
    activeChannelId !== null ? channels.find((c) => c.id === activeChannelId) || null : null;

  const relatedChannels = activeChannel
    ? channels
        .filter((c) => c.id !== activeChannel.id && c.category_id === activeChannel.category_id)
        .slice(0, 4)
    : [];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B0D12] dark:text-slate-100">
      <TopNav siteName={settings.site_name} activePage={page} onNavigate={navigateTo} />

      <main className="flex-1">
        {loading ? (
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-8 space-y-8">
            <div className="h-[400px] rounded-2xl bg-slate-200 dark:bg-[#131720] animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-64 rounded-xl bg-slate-200 dark:bg-[#131720] animate-pulse"
                />
              ))}
            </div>
          </div>
        ) : page === 'watch' && activeChannel ? (
          <HlsPlayer
            channel={activeChannel}
            categories={categories}
            relatedChannels={
              relatedChannels.length > 0
                ? relatedChannels
                : channels.filter((c) => c.id !== activeChannel.id).slice(0, 4)
            }
            favoriteIds={favoriteIds}
            onToggleFavorite={handleToggleFavorite}
            onSelectChannel={handleWatchChannel}
            onBackHome={() => navigateTo('home')}
          />
        ) : page === 'categories' ? (
          <CategoriesView
            channels={channels}
            categories={categories}
            settings={settings}
            favoriteIds={favoriteIds}
            recentIds={recentIds}
            progressMap={progressMap}
            onWatch={handleWatchChannel}
            onToggleFavorite={handleToggleFavorite}
            onNavigateSearch={handleNavigateSearch}
          />
        ) : page === 'search' ? (
          <SearchView
            channels={channels}
            categories={categories}
            settings={settings}
            favoriteIds={favoriteIds}
            recentIds={recentIds}
            progressMap={progressMap}
            initialQuery={searchInitQuery}
            initialCategoryId={searchInitCat}
            onWatch={handleWatchChannel}
            onToggleFavorite={handleToggleFavorite}
            onNavigateSearch={handleNavigateSearch}
          />
        ) : page === 'favorites' ? (
          <FavoritesView
            channels={channels}
            categories={categories}
            settings={settings}
            favoriteIds={favoriteIds}
            recentIds={recentIds}
            progressMap={progressMap}
            onWatch={handleWatchChannel}
            onToggleFavorite={handleToggleFavorite}
            onNavigateSearch={handleNavigateSearch}
            onBrowseHome={() => navigateTo('home')}
          />
        ) : (
          <HomeView
            channels={channels}
            categories={categories}
            settings={settings}
            favoriteIds={favoriteIds}
            recentIds={recentIds}
            progressMap={progressMap}
            onWatch={handleWatchChannel}
            onToggleFavorite={handleToggleFavorite}
            onNavigateSearch={handleNavigateSearch}
          />
        )}
      </main>

      {/* Clean Quiet Footer */}
      <footer className="mt-16 border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B0D12]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p>
            © {new Date().getFullYear()} {settings.site_name}. {settings.footer_text}
          </p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => navigateTo('categories')}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Categories
            </button>
            <button
              type="button"
              onClick={() => navigateTo('favorites')}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Favorites
            </button>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Light Theme' : 'Dark Theme'}</span>
            </button>
          </div>
        </div>
      </footer>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
