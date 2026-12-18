import { useState } from 'react';
import {
  Film,
  Globe,
  Music,
  Newspaper,
  Radio,
  Smile,
  Sparkles,
  Sun,
  Trophy,
  Tv,
} from 'lucide-react';

export function CategoryIcon({ name, className = 'w-4 h-4' }: { name: string; className?: string }) {
  switch (name) {
    case 'Trophy':
      return <Trophy className={className} />;
    case 'Newspaper':
      return <Newspaper className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'Film':
      return <Film className={className} />;
    case 'Music':
      return <Music className={className} />;
    case 'Smile':
      return <Smile className={className} />;
    case 'Sun':
      return <Sun className={className} />;
    case 'Globe':
      return <Globe className={className} />;
    case 'Radio':
      return <Radio className={className} />;
    default:
      return <Tv className={className} />;
  }
}

interface ChannelLogoProps {
  src?: string;
  name: string;
  className?: string;
  lazy?: boolean;
}

export function ChannelLogo({ src, name, className = 'w-full h-full', lazy = true }: ChannelLogoProps) {
  const [failed, setFailed] = useState(false);

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || '')
    .join('') || 'TV';

  if (!src || failed) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center bg-gradient-to-br from-slate-200 to-slate-300 dark:from-[#1A202C] dark:to-[#10141C] text-slate-700 dark:text-slate-200 select-none`}
      >
        <Tv className="w-6 h-6 text-amber-500/80 mb-1.5" />
        <span className="font-display text-sm font-semibold tracking-wider">{initials}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      loading={lazy ? 'lazy' : 'eager'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover`}
    />
  );
}
