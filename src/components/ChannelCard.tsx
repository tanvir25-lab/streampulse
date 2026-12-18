import { Heart, Play } from 'lucide-react';
import type { Category, Channel } from '../types.ts';
import { ChannelLogo } from './ChannelLogo.tsx';

interface ChannelCardProps {
  channel: Channel;
  category?: Category;
  isFavorite: boolean;
  progressPercent?: number;
  onWatch: (channelId: number) => void;
  onToggleFavorite: (channelId: number) => void;
}

export function ChannelCard({
  channel,
  category,
  isFavorite,
  progressPercent,
  onWatch,
  onToggleFavorite,
}: ChannelCardProps) {
  return (
    <article className="group relative flex flex-col rounded-xl overflow-hidden bg-white dark:bg-[#131720] border border-slate-200/90 dark:border-white/10 transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:border-amber-500/40">
      {/* Thumbnail / Logo Stage */}
      <div
        onClick={() => onWatch(channel.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onWatch(channel.id);
          }
        }}
        className="relative aspect-video w-full overflow-hidden bg-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
      >
        <ChannelLogo
          src={channel.logo}
          name={channel.name}
          className="w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

        {/* Live Status Label (Paired dot + explicit LIVE text) */}
        <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-black/70 backdrop-blur-sm text-[11px] font-semibold tracking-wider text-white">
          <span className="w-1.5 h-1.5 rounded-full bg-red-500" aria-hidden="true" />
          <span>LIVE</span>
        </div>

        {/* Favorite Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(channel.id);
          }}
          aria-label={isFavorite ? `Remove ${channel.name} from favorites` : `Add ${channel.name} to favorites`}
          className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-lg flex items-center justify-center backdrop-blur-sm transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            isFavorite
              ? 'bg-amber-500 text-slate-950'
              : 'bg-black/55 text-white/85 hover:bg-black/80 hover:text-white'
          }`}
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
        </button>

        {/* Continue Watching Progress Bar if applicable */}
        {typeof progressPercent === 'number' && progressPercent > 0 && (
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
            <div
              className="h-full bg-amber-500"
              style={{ width: `${Math.min(100, Math.max(4, progressPercent))}%` }}
            />
          </div>
        )}
      </div>

      {/* Card Body - Zero-pill unboxed metadata */}
      <div className="flex flex-col flex-1 p-4 justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white leading-snug line-clamp-1">
            {channel.name}
          </h3>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">{category?.name || 'Broadcast'}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{channel.country || 'International'}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onWatch(channel.id)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-amber-500 hover:text-slate-950 dark:bg-white/10 dark:text-white dark:hover:bg-amber-500 dark:hover:text-slate-950 transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Watch Now</span>
        </button>
      </div>
    </article>
  );
}
