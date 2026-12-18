import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Check,
  Edit3,
  FolderKanban,
  LayoutDashboard,
  ListVideo,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Settings as SettingsIcon,
  ShieldCheck,
  Star,
  Trash2,
  Tv,
  Upload,
} from 'lucide-react';
import type {
  AdminStats,
  AdminUser,
  Category,
  Channel,
  ParsedM3UEntry,
  Playlist,
  SiteSettings,
} from '../types.ts';
import { CategoryIcon, ChannelLogo } from './ChannelLogo.tsx';

type AdminTab = 'overview' | 'channels' | 'playlists' | 'categories' | 'settings';

const AVAILABLE_ICONS = [
  'Tv',
  'Trophy',
  'Newspaper',
  'Sparkles',
  'Film',
  'Music',
  'Smile',
  'Sun',
  'Globe',
  'Radio',
];

interface AdminDashboardProps {
  authToken: string | null;
  onSetAuthToken: (token: string | null) => void;
  onBackToSite: () => void;
  onDataMutated: () => void;
  onToast: (type: 'success' | 'error', message: string) => void;
}

export function AdminDashboard({
  authToken,
  onSetAuthToken,
  onBackToSite,
  onDataMutated,
  onToast,
}: AdminDashboardProps) {
  const [authLoading, setAuthLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);

  // Setup & Login form state
  const [setupUsername, setSetupUsername] = useState('admin');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupSiteName, setSetupSiteName] = useState('AetherStream');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Admin Data
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [settingsForm, setSettingsForm] = useState<SiteSettings | null>(null);
  const [dataLoading, setDataLoading] = useState(false);

  // Channel Editor Modal
  const [channelSearch, setChannelSearch] = useState('');
  const [editingChannel, setEditingChannel] = useState<Partial<Channel> | null>(null);
  const [channelSaving, setChannelSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [streamHealth, setStreamHealth] = useState<Record<number, { ok: boolean; label: string }>>({});

  // M3U Importer state
  const [importMode, setImportMode] = useState<'url' | 'file'>('url');
  const [playlistName, setPlaylistName] = useState('');
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [playlistCountry, setPlaylistCountry] = useState('International');
  const [rawM3uText, setRawM3uText] = useState('');
  const [previewEntries, setPreviewEntries] = useState<ParsedM3UEntry[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [importerBusy, setImporterBusy] = useState(false);
  const [importerError, setImporterError] = useState<string | null>(null);

  // Category Form state
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState('Tv');
  const [catOrder, setCatOrder] = useState(1);
  const [editingCatId, setEditingCatId] = useState<number | null>(null);

  const authHeaders = useCallback(
    (extra?: Record<string, string>) => {
      const headers: Record<string, string> = {
        'X-Requested-With': 'AetherStream',
        ...extra,
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      return headers;
    },
    [authToken],
  );

  const checkAuthStatus = useCallback(async () => {
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/status', { headers: authHeaders() });
      const data = await res.json();
      setNeedsSetup(Boolean(data.needsSetup));
      setAdminUser(data.admin || null);
      if (!data.admin && authToken) {
        onSetAuthToken(null);
      }
    } catch {
      setAuthError('Unable to reach server.');
    } finally {
      setAuthLoading(false);
    }
  }, [authHeaders, authToken, onSetAuthToken]);

  const loadOverview = useCallback(async () => {
    if (!authToken) return;
    setDataLoading(true);
    try {
      const res = await fetch('/api/admin/overview', { headers: authHeaders() });
      if (res.status === 401) {
        onSetAuthToken(null);
        setAdminUser(null);
        return;
      }
      const data = await res.json();
      setStats(data.stats);
      setChannels(data.channels || []);
      setCategories(data.categories || []);
      setPlaylists(data.playlists || []);
      setSettingsForm(data.settings || null);
    } catch {
      onToast('error', 'Failed to load admin overview.');
    } finally {
      setDataLoading(false);
    }
  }, [authToken, authHeaders, onSetAuthToken, onToast]);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  useEffect(() => {
    if (authToken && adminUser) {
      loadOverview();
    }
  }, [authToken, adminUser, loadOverview]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'AetherStream' },
        body: JSON.stringify({
          username: setupUsername,
          email: setupEmail,
          password: setupPassword,
          site_name: setupSiteName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Setup failed.');
        return;
      }
      onSetAuthToken(data.token);
      setAdminUser(data.admin);
      setNeedsSetup(false);
      onDataMutated();
      onToast('success', 'Administrator account created and signed in.');
    } catch {
      setAuthError('Network error during setup.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'AetherStream' },
        body: JSON.stringify({
          username: loginIdentifier,
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Invalid credentials.');
        return;
      }
      onSetAuthToken(data.token);
      setAdminUser(data.admin);
      setLoginPassword('');
      onToast('success', 'Signed in to Administrator Console.');
    } catch {
      setAuthError('Network error during sign in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = () => {
    onSetAuthToken(null);
    setAdminUser(null);
    onToast('success', 'Signed out.');
  };

  const handleLogoFileUpload = async (file: File, onUrlReady: (url: string) => void) => {
    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append('logo', file);
      const res = await fetch('/api/admin/upload-logo', {
        method: 'POST',
        headers: authHeaders(),
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        onToast('error', data.error || 'Logo upload failed.');
        return;
      }
      onUrlReady(data.url);
      onToast('success', 'Logo image uploaded.');
    } catch {
      onToast('error', 'Failed to upload logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChannel) return;
    setChannelSaving(true);
    try {
      const isEdit = Boolean(editingChannel.id);
      const endpoint = isEdit ? `/api/admin/channels/${editingChannel.id}` : '/api/admin/channels';
      const res = await fetch(endpoint, {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(editingChannel),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast('error', data.error || 'Failed to save channel.');
        return;
      }
      setEditingChannel(null);
      await loadOverview();
      onDataMutated();
      onToast('success', isEdit ? 'Channel updated.' : 'Channel created.');
    } catch {
      onToast('error', 'Network error while saving channel.');
    } finally {
      setChannelSaving(false);
    }
  };

  const handleQuickChannelUpdate = async (channel: Channel, patch: Partial<Channel>) => {
    try {
      const res = await fetch(`/api/admin/channels/${channel.id}`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const d = await res.json();
        onToast('error', d.error || 'Update failed.');
        return;
      }
      await loadOverview();
      onDataMutated();
    } catch {
      onToast('error', 'Failed to update channel.');
    }
  };

  const handleDeleteChannel = async (id: number) => {
    try {
      const res = await fetch(`/api/admin/channels/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) {
        onToast('error', 'Failed to delete channel.');
        return;
      }
      await loadOverview();
      onDataMutated();
      onToast('success', 'Channel deleted.');
    } catch {
      onToast('error', 'Delete failed.');
    }
  };

  const handleCheckChannel = async (ch: Channel) => {
    setStreamHealth((prev) => ({ ...prev, [ch.id]: { ok: true, label: 'Checking...' } }));
    try {
      const res = await fetch(`/api/admin/channels/${ch.id}/check`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (data.ok) {
        setStreamHealth((prev) => ({
          ...prev,
          [ch.id]: { ok: true, label: `OK (${data.latencyMs}ms)` },
        }));
      } else {
        setStreamHealth((prev) => ({
          ...prev,
          [ch.id]: { ok: false, label: data.status ? `HTTP ${data.status}` : 'Unreachable' },
        }));
      }
    } catch {
      setStreamHealth((prev) => ({ ...prev, [ch.id]: { ok: false, label: 'Failed' } }));
    }
  };

  const handlePreviewUrl = async () => {
    setImporterBusy(true);
    setImporterError(null);
    try {
      const res = await fetch('/api/admin/playlists/preview-url', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ playlist_url: playlistUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImporterError(data.error || 'Failed to fetch playlist.');
        return;
      }
      const entries: ParsedM3UEntry[] = data.entries || [];
      setPreviewEntries(entries);
      setSelectedIndices(new Set(entries.map((_, i) => i)));
      if (!playlistName) {
        setPlaylistName('Remote M3U Import');
      }
    } catch {
      setImporterError('Network error while previewing remote playlist.');
    } finally {
      setImporterBusy(false);
    }
  };

  const handlePreviewFileUpload = async (file?: File) => {
    setImporterBusy(true);
    setImporterError(null);
    try {
      let res: Response;
      if (file) {
        const fd = new FormData();
        fd.append('file', file);
        res = await fetch('/api/admin/playlists/preview-file', {
          method: 'POST',
          headers: authHeaders(),
          body: fd,
        });
        if (!playlistName) setPlaylistName(file.name.replace(/\.(m3u8?|txt)$/i, ''));
      } else {
        res = await fetch('/api/admin/playlists/preview-file', {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ raw_text: rawM3uText }),
        });
      }
      const data = await res.json();
      if (!res.ok) {
        setImporterError(data.error || 'Failed to parse M3U content.');
        return;
      }
      const entries: ParsedM3UEntry[] = data.entries || [];
      setPreviewEntries(entries);
      setSelectedIndices(new Set(entries.map((_, i) => i)));
    } catch {
      setImporterError('Failed to parse playlist.');
    } finally {
      setImporterBusy(false);
    }
  };

  const handleCommitPlaylist = async () => {
    const selected = previewEntries.filter((_, i) => selectedIndices.has(i));
    if (selected.length === 0) {
      setImporterError('Select at least one channel to import.');
      return;
    }
    setImporterBusy(true);
    setImporterError(null);
    try {
      const res = await fetch('/api/admin/playlists/commit', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          playlist_name: playlistName || 'Imported M3U Playlist',
          playlist_url: importMode === 'url' ? playlistUrl : 'Uploaded M3U Playlist',
          source_type: importMode,
          country: playlistCountry,
          entries: selected,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImporterError(data.error || 'Failed to commit playlist.');
        return;
      }
      setPreviewEntries([]);
      setSelectedIndices(new Set());
      setPlaylistName('');
      setPlaylistUrl('');
      setRawM3uText('');
      await loadOverview();
      onDataMutated();
      onToast('success', `Imported ${data.imported_count} channels successfully.`);
    } catch {
      setImporterError('Failed to save imported channels.');
    } finally {
      setImporterBusy(false);
    }
  };

  const handleRefreshPlaylist = async (id: number) => {
    try {
      const res = await fetch(`/api/admin/playlists/${id}/refresh`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast('error', data.error || 'Playlist refresh failed.');
        return;
      }
      await loadOverview();
      onDataMutated();
      onToast('success', `Playlist refreshed (${data.imported_count} channels).`);
    } catch {
      onToast('error', 'Failed to refresh playlist.');
    }
  };

  const handleDeletePlaylist = async (id: number, removeChannels: boolean) => {
    try {
      const res = await fetch(
        `/api/admin/playlists/${id}?removeChannels=${removeChannels ? 'true' : 'false'}`,
        {
          method: 'DELETE',
          headers: authHeaders(),
        },
      );
      if (!res.ok) {
        onToast('error', 'Failed to delete playlist.');
        return;
      }
      await loadOverview();
      onDataMutated();
      onToast('success', 'Playlist removed.');
    } catch {
      onToast('error', 'Delete playlist failed.');
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const isEdit = editingCatId !== null;
      const endpoint = isEdit ? `/api/admin/categories/${editingCatId}` : '/api/admin/categories';
      const res = await fetch(endpoint, {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ name: catName, icon: catIcon, display_order: catOrder }),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast('error', data.error || 'Category save failed.');
        return;
      }
      setCatName('');
      setCatIcon('Tv');
      setCatOrder(categories.length + 1);
      setEditingCatId(null);
      await loadOverview();
      onDataMutated();
      onToast('success', isEdit ? 'Category updated.' : 'Category created.');
    } catch {
      onToast('error', 'Failed to save category.');
    }
  };

  const handleDeleteCategory = async (id: number) => {
    try {
      const res = await fetch(`/api/admin/categories/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast('error', data.error || 'Cannot delete category.');
        return;
      }
      await loadOverview();
      onDataMutated();
      onToast('success', 'Category deleted.');
    } catch {
      onToast('error', 'Failed to delete category.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(settingsForm),
      });
      const data = await res.json();
      if (!res.ok) {
        onToast('error', data.error || 'Settings save failed.');
        return;
      }
      setSettingsForm(data.settings);
      onDataMutated();
      onToast('success', 'Website settings saved.');
    } catch {
      onToast('error', 'Failed to save settings.');
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B0D12]">
        <div className="text-sm text-slate-500">Checking administrator session...</div>
      </div>
    );
  }

  // First-Run Setup Wizard
  if (needsSetup && !adminUser) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-slate-50 dark:bg-[#0B0D12]">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-500">
              <ShieldCheck className="w-4 h-4" />
              <span>Initial Installation Setup</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Create Administrator Account
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Claim your administrator credentials to unlock channel management, M3U playlist imports, and site settings.
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
              {authError}
            </div>
          )}

          <form onSubmit={handleSetupSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Website Name
              </label>
              <input
                type="text"
                required
                value={setupSiteName}
                onChange={(e) => setSetupSiteName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Admin Username
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={setupUsername}
                onChange={(e) => setSetupUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={setupEmail}
                onChange={(e) => setSetupEmail(e.target.value)}
                placeholder="admin@yourdomain.com"
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Password (min 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-2.5 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-50 cursor-pointer"
            >
              {authBusy ? 'Completing Setup...' : 'Complete Installation'}
            </button>
          </form>

          <button
            type="button"
            onClick={onBackToSite}
            className="w-full inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Live TV Storefront</span>
          </button>
        </div>
      </div>
    );
  }

  // Admin Login Screen
  if (!adminUser || !authToken) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-slate-50 dark:bg-[#0B0D12]">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-500">
              <Lock className="w-4 h-4" />
              <span>Broadcast Control Panel</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Administrator Sign In
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Enter your administrator credentials to manage channels, playlists, and site configuration.
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
              {authError}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Username or Email
              </label>
              <input
                type="text"
                required
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-2.5 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-50 cursor-pointer"
            >
              {authBusy ? 'Signing In...' : 'Sign In'}
            </button>
          </form>

          <button
            type="button"
            onClick={onBackToSite}
            className="w-full inline-flex items-center justify-center gap-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Live TV Storefront</span>
          </button>
        </div>
      </div>
    );
  }

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const filteredAdminChannels = channels.filter((c) => {
    const q = channelSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.country.toLowerCase().includes(q) ||
      (categoryMap.get(c.category_id)?.name.toLowerCase().includes(q) ?? false)
    );
  });

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'channels', label: 'Channels', icon: <Tv className="w-4 h-4" /> },
    { id: 'playlists', label: 'M3U Playlists', icon: <ListVideo className="w-4 h-4" /> },
    { id: 'categories', label: 'Categories', icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'settings', label: 'Site Settings', icon: <SettingsIcon className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0D12] flex flex-col lg:flex-row">
      {/* Sidebar Navigation (260px on desktop) */}
      <aside className="lg:w-[260px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-white/10 bg-white dark:bg-[#131720] flex flex-col justify-between">
        <div className="p-5 space-y-6">
          <div className="flex items-center justify-between lg:block">
            <div>
              <div className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Admin Console
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {adminUser.username} · {adminUser.email}
              </div>
            </div>
            <button
              type="button"
              onClick={onBackToSite}
              className="lg:hidden px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200"
            >
              Public Site
            </button>
          </div>

          <nav className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:flex flex-col gap-2 p-5 border-t border-slate-200 dark:border-white/10">
          <button
            type="button"
            onClick={onBackToSite}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-amber-500 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Open Public Website</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs font-medium text-red-500 hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <main className="flex-1 min-w-0 p-5 sm:p-8 space-y-8">
        {/* Top Breadcrumb Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-white/10">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Admin / {navItems.find((n) => n.id === activeTab)?.label}
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setActiveTab('channels');
                setEditingChannel({
                  name: '',
                  logo: '',
                  stream_url: '',
                  category_id: categories[0]?.id || 1,
                  country: 'International',
                  description: '',
                  status: 'active',
                  featured: false,
                  display_order: channels.length + 1,
                });
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Channel</span>
            </button>
          </div>
        </div>

        {dataLoading && !stats ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="h-24 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 animate-pulse"
              />
            ))}
          </div>
        ) : null}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && stats && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {[
                { label: 'Total Channels', value: stats.total_channels },
                { label: 'Active Channels', value: stats.active_channels },
                { label: 'Inactive Channels', value: stats.inactive_channels },
                { label: 'Total Categories', value: stats.total_categories },
                { label: 'M3U Playlists', value: stats.total_playlists },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10"
                >
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </div>
                  <div className="mt-2 font-mono text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Category Distribution
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('categories')}
                    className="text-xs text-amber-500 hover:underline cursor-pointer"
                  >
                    Manage Categories
                  </button>
                </div>
                <div className="divide-y divide-slate-200 dark:divide-white/10">
                  {categories.map((cat) => {
                    const count = channels.filter((c) => c.category_id === cat.id).length;
                    return (
                      <div key={cat.id} className="py-2.5 flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2.5 text-slate-800 dark:text-slate-200">
                          <CategoryIcon name={cat.icon} className="w-4 h-4 text-amber-500" />
                          <span>{cat.name}</span>
                        </div>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Recent M3U Playlists
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('playlists')}
                    className="text-xs text-amber-500 hover:underline cursor-pointer"
                  >
                    Import Playlist
                  </button>
                </div>
                {playlists.length === 0 ? (
                  <p className="text-sm text-slate-500">No playlists imported yet.</p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-white/10">
                    {playlists.slice(0, 6).map((pl) => (
                      <div key={pl.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-white truncate">
                            {pl.playlist_name}
                          </div>
                          <div className="text-xs text-slate-500 truncate">{pl.playlist_url}</div>
                        </div>
                        <span className="font-mono text-xs text-slate-500 shrink-0 tabular-nums">
                          {pl.channel_count} ch
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* CHANNELS TAB */}
        {activeTab === 'channels' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <input
                type="search"
                value={channelSearch}
                onChange={(e) => setChannelSearch(e.target.value)}
                placeholder="Search channels by name, category, or country..."
                className="w-full sm:w-80 px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                Showing {filteredAdminChannels.length} of {channels.length} channels
              </span>
            </div>

            <div className="rounded-xl overflow-hidden bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3 px-4 font-medium">Channel</th>
                      <th className="py-3 px-4 font-medium">Category</th>
                      <th className="py-3 px-4 font-medium">Country</th>
                      <th className="py-3 px-4 font-medium text-right">Order</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium">Featured</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                    {filteredAdminChannels.map((ch) => (
                      <tr key={ch.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-8 rounded overflow-hidden shrink-0 border border-slate-200 dark:border-white/10">
                              <ChannelLogo src={ch.logo} name={ch.name} />
                            </div>
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 dark:text-white truncate max-w-[220px]">
                                {ch.name}
                              </div>
                              <div className="text-xs text-slate-500 truncate max-w-[220px] font-mono">
                                {ch.stream_url}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                          {categoryMap.get(ch.category_id)?.name || 'Uncategorized'}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{ch.country}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                          {ch.display_order}
                        </td>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() =>
                              handleQuickChannelUpdate(ch, {
                                status: ch.status === 'active' ? 'inactive' : 'active',
                              })
                            }
                            className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                              ch.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {ch.status === 'active' ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => handleQuickChannelUpdate(ch, { featured: !ch.featured })}
                            aria-label="Toggle featured"
                            className={`p-1.5 rounded cursor-pointer ${
                              ch.featured ? 'text-amber-500' : 'text-slate-400 hover:text-slate-600'
                            }`}
                          >
                            <Star className={`w-4 h-4 ${ch.featured ? 'fill-current' : ''}`} />
                          </button>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {streamHealth[ch.id] && (
                              <span
                                className={`font-mono text-[11px] mr-1 ${
                                  streamHealth[ch.id].ok ? 'text-emerald-500' : 'text-red-500'
                                }`}
                              >
                                {streamHealth[ch.id].label}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCheckChannel(ch)}
                              title="Test stream availability"
                              aria-label={`Test stream for ${ch.name}`}
                              className="p-1.5 rounded text-slate-500 hover:text-amber-500 cursor-pointer"
                            >
                              <Activity className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingChannel(ch)}
                              aria-label={`Edit ${ch.name}`}
                              className="p-1.5 rounded text-slate-500 hover:text-amber-500 cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteChannel(ch.id)}
                              aria-label={`Delete ${ch.name}`}
                              className="p-1.5 rounded text-slate-500 hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* M3U PLAYLISTS TAB */}
        {activeTab === 'playlists' && (
          <div className="space-y-8">
            {/* Import Box */}
            <div className="rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Import M3U / M3U8 Playlist
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Supports #EXTM3U, #EXTINF, tvg-id, tvg-name, tvg-logo, and group-title metadata with preview before saving.
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0D12]">
                  <button
                    type="button"
                    onClick={() => setImportMode('url')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      importMode === 'url'
                        ? 'bg-white dark:bg-[#1A202C] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Import from URL
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('file')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      importMode === 'file'
                        ? 'bg-white dark:bg-[#1A202C] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Upload M3U File / Paste
                  </button>
                </div>
              </div>

              {importerError && (
                <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500">
                  {importerError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Playlist Name
                  </label>
                  <input
                    type="text"
                    value={playlistName}
                    onChange={(e) => setPlaylistName(e.target.value)}
                    placeholder="e.g., Public Open Streams"
                    className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Default Country
                  </label>
                  <input
                    type="text"
                    value={playlistCountry}
                    onChange={(e) => setPlaylistCountry(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {importMode === 'url' ? (
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="url"
                    value={playlistUrl}
                    onChange={(e) => setPlaylistUrl(e.target.value)}
                    placeholder="https://example.com/playlist.m3u8"
                    className="flex-1 px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 font-mono"
                  />
                  <button
                    type="button"
                    disabled={importerBusy || !playlistUrl.trim()}
                    onClick={handlePreviewUrl}
                    className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    {importerBusy ? 'Fetching & Parsing...' : 'Fetch & Preview Channels'}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-amber-500 cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>Choose .m3u / .m3u8 File</span>
                      <input
                        type="file"
                        accept=".m3u,.m3u8,.txt"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handlePreviewFileUpload(file);
                        }}
                      />
                    </label>
                    <span className="text-xs text-slate-500">or paste #EXTM3U playlist text below</span>
                  </div>

                  <textarea
                    rows={5}
                    value={rawM3uText}
                    onChange={(e) => setRawM3uText(e.target.value)}
                    placeholder={`#EXTM3U\n#EXTINF:-1 tvg-id="demo" tvg-name="Demo Stream" group-title="Documentary",Demo Stream\nhttps://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8`}
                    className="w-full p-3.5 rounded-lg text-xs font-mono bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />

                  <button
                    type="button"
                    disabled={importerBusy || !rawM3uText.trim()}
                    onClick={() => handlePreviewFileUpload()}
                    className="px-5 py-2.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-50 cursor-pointer"
                  >
                    Parse & Preview Channels
                  </button>
                </div>
              )}

              {/* Preview Table */}
              {previewEntries.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-white/10 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Preview Parsed Channels ({selectedIndices.size} / {previewEntries.length} selected)
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedIndices(new Set(previewEntries.map((_, i) => i)))}
                        className="px-3 py-1.5 rounded text-xs border border-slate-200 dark:border-white/10 cursor-pointer"
                      >
                        Select All
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedIndices(new Set())}
                        className="px-3 py-1.5 rounded text-xs border border-slate-200 dark:border-white/10 cursor-pointer"
                      >
                        Deselect All
                      </button>
                      <button
                        type="button"
                        disabled={importerBusy || selectedIndices.size === 0}
                        onClick={handleCommitPlaylist}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Import Selected Channels</span>
                      </button>
                    </div>
                  </div>

                  <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 dark:border-white/10">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-slate-100 dark:bg-[#0B0D12] border-b border-slate-200 dark:border-white/10">
                        <tr>
                          <th className="p-2.5 w-10">Pick</th>
                          <th className="p-2.5">Channel Name</th>
                          <th className="p-2.5">Group / Category</th>
                          <th className="p-2.5">Stream URL</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                        {previewEntries.map((entry, idx) => {
                          const checked = selectedIndices.has(idx);
                          return (
                            <tr key={`${entry.stream_url}-${idx}`}>
                              <td className="p-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    setSelectedIndices((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(idx)) next.delete(idx);
                                      else next.add(idx);
                                      return next;
                                    });
                                  }}
                                />
                              </td>
                              <td className="p-2.5 font-medium text-slate-900 dark:text-white">
                                {entry.name}
                              </td>
                              <td className="p-2.5 text-slate-500">{entry.group_title}</td>
                              <td className="p-2.5 font-mono text-slate-500 truncate max-w-xs">
                                {entry.stream_url}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Existing Playlists Table */}
            <div className="rounded-xl overflow-hidden bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10">
              <div className="p-5 border-b border-slate-200 dark:border-white/10">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Managed Playlists
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-4 font-medium">Playlist Name</th>
                      <th className="py-3 px-4 font-medium">Source</th>
                      <th className="py-3 px-4 font-medium text-right">Channels</th>
                      <th className="py-3 px-4 font-medium">Last Imported</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                    {playlists.map((pl) => (
                      <tr key={pl.id}>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                          {pl.playlist_name}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-500 truncate max-w-xs">
                          {pl.playlist_url}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{pl.channel_count}</td>
                        <td className="py-3 px-4 text-xs text-slate-500 font-mono">
                          {new Date(pl.last_imported).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            {pl.source_type === 'url' && (
                              <button
                                type="button"
                                onClick={() => handleRefreshPlaylist(pl.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border border-slate-200 dark:border-white/10 hover:border-amber-500 cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>Refresh</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeletePlaylist(pl.id, true)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium text-red-500 hover:bg-red-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* CATEGORIES TAB */}
        {activeTab === 'categories' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveCategory}
              className="lg:col-span-4 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 p-5 space-y-4 h-fit"
            >
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {editingCatId !== null ? 'Edit Category' : 'Add New Category'}
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Name</label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Icon</label>
                <select
                  value={catIcon}
                  onChange={(e) => setCatIcon(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                >
                  {AVAILABLE_ICONS.map((icon) => (
                    <option key={icon} value={icon}>
                      {icon}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Display Order</label>
                <input
                  type="number"
                  min={1}
                  value={catOrder}
                  onChange={(e) => setCatOrder(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
                >
                  {editingCatId !== null ? 'Update Category' : 'Create Category'}
                </button>
                {editingCatId !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCatId(null);
                      setCatName('');
                      setCatIcon('Tv');
                    }}
                    className="px-3 py-2 rounded-lg text-xs border border-slate-200 dark:border-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-8 rounded-xl overflow-hidden bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500">
                  <tr>
                    <th className="py-3 px-4 font-medium">Category</th>
                    <th className="py-3 px-4 font-medium">Slug</th>
                    <th className="py-3 px-4 font-medium text-right">Order</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                  {categories.map((cat) => (
                    <tr key={cat.id}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5 font-medium text-slate-900 dark:text-white">
                          <CategoryIcon name={cat.icon} className="w-4 h-4 text-amber-500" />
                          <span>{cat.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500">{cat.slug}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                        {cat.display_order}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCatId(cat.id);
                              setCatName(cat.name);
                              setCatIcon(cat.icon);
                              setCatOrder(cat.display_order);
                            }}
                            className="p-1.5 rounded text-slate-500 hover:text-amber-500 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(cat.id)}
                            className="p-1.5 rounded text-slate-500 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && settingsForm && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-3xl rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 p-6 space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Website Name</label>
                <input
                  type="text"
                  required
                  value={settingsForm.site_name}
                  onChange={(e) => setSettingsForm({ ...settingsForm, site_name: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Homepage Title</label>
                <input
                  type="text"
                  required
                  value={settingsForm.homepage_title}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, homepage_title: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Website Logo URL</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={settingsForm.site_logo}
                    onChange={(e) => setSettingsForm({ ...settingsForm, site_logo: e.target.value })}
                    className="flex-1 px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                  />
                  <label className="px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 cursor-pointer flex items-center">
                    Upload
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          handleLogoFileUpload(f, (url) =>
                            setSettingsForm((prev) => (prev ? { ...prev, site_logo: url } : prev)),
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Favicon URL</label>
                <input
                  type="text"
                  value={settingsForm.favicon}
                  onChange={(e) => setSettingsForm({ ...settingsForm, favicon: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Website Description</label>
              <textarea
                rows={3}
                value={settingsForm.site_description}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, site_description: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Footer Text</label>
              <input
                type="text"
                value={settingsForm.footer_text}
                onChange={(e) => setSettingsForm({ ...settingsForm, footer_text: e.target.value })}
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Default Theme</label>
                <select
                  value={settingsForm.default_theme}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      default_theme: e.target.value === 'light' ? 'light' : 'dark',
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                >
                  <option value="dark">Dark (Default)</option>
                  <option value="light">Light</option>
                </select>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-lg bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10">
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white">
                    Maintenance Mode
                  </div>
                  <div className="text-xs text-slate-500">Pause public access during updates</div>
                </div>
                <input
                  type="checkbox"
                  checked={settingsForm.maintenance_mode}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, maintenance_mode: e.target.checked })
                  }
                  className="w-4 h-4 accent-amber-500 cursor-pointer"
                />
              </div>
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
            >
              Save Settings
            </button>
          </form>
        )}
      </main>

      {/* Channel Add / Edit Modal */}
      {editingChannel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="max-w-xl w-full rounded-2xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {editingChannel.id ? 'Edit TV Channel' : 'Add New TV Channel'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingChannel(null)}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSaveChannel} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Channel Name</label>
                  <input
                    type="text"
                    required
                    value={editingChannel.name || ''}
                    onChange={(e) => setEditingChannel({ ...editingChannel, name: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Category</label>
                  <select
                    value={editingChannel.category_id || categories[0]?.id || 1}
                    onChange={(e) =>
                      setEditingChannel({ ...editingChannel, category_id: Number(e.target.value) })
                    }
                    className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  M3U / M3U8 Streaming URL
                </label>
                <input
                  type="url"
                  required
                  value={editingChannel.stream_url || ''}
                  onChange={(e) =>
                    setEditingChannel({ ...editingChannel, stream_url: e.target.value })
                  }
                  placeholder="https://example.com/live/stream.m3u8"
                  className="w-full px-3.5 py-2 rounded-lg text-sm font-mono bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">
                  Channel Logo URL or Upload
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editingChannel.logo || ''}
                    onChange={(e) => setEditingChannel({ ...editingChannel, logo: e.target.value })}
                    placeholder="https://... or upload image"
                    className="flex-1 px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                  />
                  <label className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 cursor-pointer flex items-center">
                    {uploadingLogo ? 'Uploading...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          handleLogoFileUpload(file, (url) =>
                            setEditingChannel((prev) => (prev ? { ...prev, logo: url } : prev)),
                          );
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Country</label>
                  <input
                    type="text"
                    value={editingChannel.country || ''}
                    onChange={(e) =>
                      setEditingChannel({ ...editingChannel, country: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Status</label>
                  <select
                    value={editingChannel.status || 'active'}
                    onChange={(e) =>
                      setEditingChannel({
                        ...editingChannel,
                        status: e.target.value === 'inactive' ? 'inactive' : 'active',
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Display Order</label>
                  <input
                    type="number"
                    min={1}
                    value={editingChannel.display_order || 1}
                    onChange={(e) =>
                      setEditingChannel({
                        ...editingChannel,
                        display_order: Number(e.target.value),
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-lg text-sm font-mono bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editingChannel.description || ''}
                  onChange={(e) =>
                    setEditingChannel({ ...editingChannel, description: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#0B0D12] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingChannel.featured)}
                  onChange={(e) =>
                    setEditingChannel({ ...editingChannel, featured: e.target.checked })
                  }
                  className="w-4 h-4 accent-amber-500"
                />
                <span>Feature this channel on the homepage banner</span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingChannel(null)}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={channelSaving}
                  className="px-5 py-2 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-50 cursor-pointer"
                >
                  {channelSaving ? 'Saving...' : 'Save Channel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
