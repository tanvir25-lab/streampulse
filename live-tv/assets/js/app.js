(function () {
  const FAV_KEY = 'livetv_favorites_v1';
  const RECENT_KEY = 'livetv_recent_v1';

  function getIds(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveIds(key, ids) {
    try {
      localStorage.setItem(key, JSON.stringify(ids));
    } catch {}
  }

  // Theme Toggle
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      document.documentElement.classList.toggle('dark');
    });
  }

  // Favorite Buttons
  function syncFavButtons() {
    const favs = getIds(FAV_KEY);
    document.querySelectorAll('[data-fav-btn]').forEach(function (btn) {
      const id = Number(btn.getAttribute('data-fav-btn'));
      if (favs.includes(id)) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }

  document.addEventListener('click', function (e) {
    const btn = e.target.closest('[data-fav-btn]');
    if (!btn) return;
    e.preventDefault();
    const id = Number(btn.getAttribute('data-fav-btn'));
    const favs = getIds(FAV_KEY);
    const next = favs.includes(id) ? favs.filter((x) => x !== id) : [id, ...favs];
    saveIds(FAV_KEY, next);
    syncFavButtons();
  });
  syncFavButtons();

  // HLS.js Player Setup
  const videoEl = document.getElementById('live-video');
  if (videoEl) {
    const streamUrl = videoEl.getAttribute('data-stream-url') || '';
    const channelId = Number(videoEl.getAttribute('data-channel-id') || '0');
    const statusBox = document.getElementById('player-status');
    const statusText = document.getElementById('player-status-text');
    const retryBtn = document.getElementById('player-retry');

    if (channelId > 0) {
      const recent = getIds(RECENT_KEY).filter((x) => x !== channelId);
      saveIds(RECENT_KEY, [channelId, ...recent].slice(0, 12));
    }

    function showError(msg) {
      if (statusBox) statusBox.classList.remove('hidden');
      if (statusText) statusText.textContent = msg;
      if (retryBtn) retryBtn.classList.remove('hidden');
    }

    function hideStatus() {
      if (statusBox) statusBox.classList.add('hidden');
    }

    function initStream() {
      if (statusBox) statusBox.classList.remove('hidden');
      if (statusText) statusText.textContent = 'Connecting to stream...';
      if (retryBtn) retryBtn.classList.add('hidden');

      if (window.Hls && window.Hls.isSupported() && streamUrl.toLowerCase().includes('.m3u8')) {
        const hls = new window.Hls({ lowLatencyMode: true });
        hls.loadSource(streamUrl);
        hls.attachMedia(videoEl);
        hls.on(window.Hls.Events.MANIFEST_PARSED, function () {
          hideStatus();
          videoEl.play().catch(function () {});
        });
        hls.on(window.Hls.Events.ERROR, function (_e, data) {
          if (data.fatal) {
            showError('Stream playback interrupted or unavailable.');
          }
        });
      } else {
        videoEl.src = streamUrl;
        videoEl.addEventListener('canplay', hideStatus, { once: true });
        videoEl.addEventListener('error', function () {
          showError('Unable to load stream URL.');
        });
      }
    }

    if (retryBtn) {
      retryBtn.addEventListener('click', initStream);
    }
    initStream();
  }
})();
