import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertTriangle,
  ArrowLeft,
  Heart,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Category, Channel } from '../types.ts';
import { getWatchProgressMap, saveWatchProgress } from '../lib/storage.ts';
import { ChannelLogo } from './ChannelLogo.tsx';
import { ChannelCard } from './ChannelCard.tsx';

interface HlsPlayerProps {
  channel: Channel;
  categories: Category[];
  relatedChannels: Channel[];
  favoriteIds: number[];
  onToggleFavorite: (channelId: number) => void;
  onSelectChannel: (channelId: number) => void;
  onBackHome: () => void;
}

interface QualityLevel {
  index: number;
  label: string;
}

export function HlsPlayer({
  channel,
  categories,
  relatedChannels,
  favoriteIds,
  onToggleFavorite,
  onSelectChannel,
  onBackHome,
}: HlsPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [needsInteraction, setNeedsInteraction] = useState(false);
  const [useProxy, setUseProxy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [levels, setLevels] = useState<QualityLevel[]>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const isFavorite = favoriteIds.includes(channel.id);

  // Reset proxy mode when switching channels
  useEffect(() => {
    const isMixedContent =
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      channel.stream_url.trim().toLowerCase().startsWith('http://');
    setUseProxy(isMixedContent);
    setRetryCount(0);
  }, [channel.id, channel.stream_url]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    setIsLoading(true);
    setErrorMessage(null);
    setNeedsInteraction(false);
    setIsPlaying(false);
    setLevels([]);
    setCurrentLevel(-1);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const rawUrl = channel.stream_url.trim();
    const playbackUrl = useProxy
      ? `/api/stream-proxy?url=${encodeURIComponent(rawUrl)}`
      : rawUrl;
    const isDirectVideoFile = /\.(mp4|webm|ogg)(\?|$)/i.test(rawUrl);

    const progressMap = getWatchProgressMap();
    const saved = progressMap[channel.id];
    let recoveredMedia = false;

    const attemptPlay = () => {
      video.play().catch(() => {
        setIsPlaying(false);
        setNeedsInteraction(true);
      });
    };

    const onCanPlay = () => {
      setIsLoading(false);
      if (saved && saved.positionSec > 5 && Number.isFinite(video.duration) && video.duration > 30) {
        if (saved.positionSec < video.duration - 10) {
          video.currentTime = saved.positionSec;
        }
      }
      attemptPlay();
    };

    const onPlay = () => {
      setIsPlaying(true);
      setNeedsInteraction(false);
      setIsLoading(false);
    };
    const onPause = () => setIsPlaying(false);
    const onWaiting = () => setIsLoading(true);
    const onPlaying = () => {
      setIsLoading(false);
      setNeedsInteraction(false);
    };
    const onTimeUpdate = () => {
      if (video.currentTime > 2 && Number.isFinite(video.duration) && video.duration > 15) {
        saveWatchProgress(channel.id, video.currentTime, video.duration);
      }
    };
    const onVideoError = () => {
      if (!useProxy) {
        setUseProxy(true);
        return;
      }
      setIsLoading(false);
      setErrorMessage('Stream could not be loaded. The broadcast server may be offline or unavailable.');
    };

    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('error', onVideoError);

    if (!isDirectVideoFile && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 60,
        manifestLoadingTimeOut: 12000,
        fragLoadingTimeOut: 15000,
      });
      hlsRef.current = hls;

      hls.loadSource(playbackUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        setIsLoading(false);
        const parsedLevels = data.levels.map((lvl, idx) => ({
          index: idx,
          label: lvl.height ? `${lvl.height}p` : `${Math.round(lvl.bitrate / 1000)} kbps`,
        }));
        setLevels(parsedLevels);
        attemptPlay();
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;

        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          // Automatically fall back to server compatibility proxy if CORS or network blocked direct XHR
          if (!useProxy) {
            hls.destroy();
            hlsRef.current = null;
            setUseProxy(true);
            return;
          }
          setIsLoading(false);
          setErrorMessage('Stream is currently unreachable or returned an error from the broadcast origin.');
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recoveredMedia) {
          recoveredMedia = true;
          hls.recoverMediaError();
        } else {
          setIsLoading(false);
          setErrorMessage('Playback failed due to an unsupported media format or broken stream.');
          hls.destroy();
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = playbackUrl;
    } else {
      video.src = playbackUrl;
    }

    return () => {
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('error', onVideoError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [channel.id, channel.stream_url, useProxy, retryCount]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = isMuted;
  }, [volume, isMuted]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {
        setErrorMessage('Unable to start playback. Click retry to reconnect.');
      });
    } else {
      video.pause();
    }
  };

  const toggleMute = () => {
    setIsMuted((prev) => !prev);
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleQualityChange = (levelIndex: number) => {
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
    setCurrentLevel(levelIndex);
    setShowQualityMenu(false);
  };

  const handleRetry = () => {
    setErrorMessage(null);
    setIsLoading(true);
    setRetryCount((c) => c + 1);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-10">
      {/* Top Breadcrumb Back Action */}
      <div>
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Channels</span>
        </button>
      </div>

      {/* Player Cinema Container */}
      <section className="space-y-5">
        <div
          ref={containerRef}
          className="relative aspect-video w-full rounded-xl overflow-hidden bg-black border border-slate-200 dark:border-white/10"
        >
          <video
            ref={videoRef}
            playsInline
            onClick={togglePlay}
            className="w-full h-full object-contain cursor-pointer"
          />

          {/* Loading Overlay */}
          {isLoading && !errorMessage && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-xs pointer-events-none">
              <Loader2 className="w-10 h-10 text-amber-500 animate-spin mb-3" />
              <p className="text-sm font-medium text-white">
                {useProxy ? 'Connecting via compatibility relay...' : 'Connecting to live broadcast...'}
              </p>
            </div>
          )}

          {/* Autoplay Blocked Interaction Prompt */}
          {!isLoading && !errorMessage && needsInteraction && !isPlaying && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/45">
              <button
                type="button"
                onClick={togglePlay}
                className="inline-flex items-center gap-3 px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm shadow-lg cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Start Broadcast</span>
              </button>
            </div>
          )}

          {/* Error State Overlay */}
          {errorMessage && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0D12]/95 px-6 text-center">
              <AlertTriangle className="w-11 h-11 text-amber-500 mb-3" />
              <h2 className="font-display text-lg font-semibold text-white mb-1">Stream Unavailable</h2>
              <p className="text-sm text-slate-300 max-w-md mb-5">{errorMessage}</p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Retry Playback</span>
                </button>
                {!useProxy && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setUseProxy(true);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                  >
                    <span>Try Compatibility Relay</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Bottom Control Bar */}
          <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 sm:px-5 pt-10 pb-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 sm:gap-4">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="w-10 h-10 rounded-lg bg-white/15 hover:bg-amber-500 text-white hover:text-slate-950 flex items-center justify-center transition-colors cursor-pointer"
              >
                {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
              </button>

              {/* Volume Control */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                  className="w-9 h-9 rounded-lg hover:bg-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const next = parseFloat(e.target.value);
                    setVolume(next);
                    if (next > 0 && isMuted) setIsMuted(false);
                  }}
                  aria-label="Volume"
                  className="hidden sm:block w-24 accent-amber-500 cursor-pointer"
                />
              </div>

              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-black/50 text-xs font-semibold tracking-wider text-white">
                <span className="w-2 h-2 rounded-full bg-red-500" aria-hidden="true" />
                <span>LIVE</span>
              </div>
            </div>

            <div className="flex items-center gap-2 relative">
              {levels.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowQualityMenu((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>
                      {currentLevel === -1
                        ? 'Auto'
                        : levels.find((l) => l.index === currentLevel)?.label || 'Quality'}
                    </span>
                  </button>
                  {showQualityMenu && (
                    <div className="absolute right-0 bottom-12 w-36 rounded-lg bg-[#131720] border border-white/15 py-1 shadow-xl z-20">
                      <button
                        type="button"
                        onClick={() => handleQualityChange(-1)}
                        className={`w-full text-left px-3 py-1.5 text-xs hover:bg-white/10 ${
                          currentLevel === -1 ? 'text-amber-400 font-semibold' : 'text-slate-200'
                        }`}
                      >
                        Auto (Adaptive)
                      </button>
                      {levels.map((lvl) => (
                        <button
                          key={lvl.index}
                          type="button"
                          onClick={() => handleQualityChange(lvl.index)}
                          className={`w-full text-left px-3 py-1.5 text-xs hover:bg-white/10 ${
                            currentLevel === lvl.index ? 'text-amber-400 font-semibold' : 'text-slate-200'
                          }`}
                        >
                          {lvl.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={handleRetry}
                aria-label="Reload stream"
                className="w-9 h-9 rounded-lg hover:bg-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className="w-9 h-9 rounded-lg hover:bg-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Channel Details Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl bg-white dark:bg-[#131720] border border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border border-slate-200 dark:border-white/10">
              <ChannelLogo src={channel.logo} name={channel.name} lazy={false} />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white truncate">
                {channel.name}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{categoryMap.get(channel.category_id)?.name || 'Broadcast'}</span>
                <span aria-hidden="true">·</span>
                <span>{channel.country || 'International'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{(channel.views || 0).toLocaleString()} views</span>
              </div>
              {channel.description && (
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-3xl">
                  {channel.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onToggleFavorite(channel.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                isFavorite
                  ? 'bg-amber-500 border-amber-500 text-slate-950'
                  : 'border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-amber-500'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
              <span>{isFavorite ? 'Favorited' : 'Add to Favorites'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Related Channels */}
      {relatedChannels.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Related Channels
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {relatedChannels.map((rel) => (
              <ChannelCard
                key={rel.id}
                channel={rel}
                category={categoryMap.get(rel.category_id)}
                isFavorite={favoriteIds.includes(rel.id)}
                onWatch={onSelectChannel}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
