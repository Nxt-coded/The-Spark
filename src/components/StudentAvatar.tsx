import { useState } from 'react';
import { User } from 'lucide-react';

interface StudentAvatarProps {
  src: string;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'card';
}

const SIZE_CLASSES: Record<NonNullable<StudentAvatarProps['size']>, string> = {
  sm: 'w-9 h-9 rounded-lg text-xs',
  md: 'w-14 h-14 rounded-lg text-sm',
  lg: 'w-16 h-16 rounded-xl text-base',
  xl: 'w-20 h-20 rounded-xl text-lg',
  card: 'w-full aspect-[4/3] text-2xl',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function StudentAvatar({ src, name, size = 'md' }: StudentAvatarProps) {
  const [hasError, setHasError] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState(src);

  if (src !== loadedSrc) {
    setLoadedSrc(src);
    setHasError(false);
  }

  const initials = getInitials(name);
  const sizeClass = SIZE_CLASSES[size];
  const borderClass = size === 'card' ? 'border-b border-slate-100' : 'border border-slate-200';
  const imgPositionClass = size === 'card' ? 'object-cover object-top' : 'object-cover';

  if (!src || hasError) {
    return (
      <div
        className={`${sizeClass} shrink-0 bg-slate-100 ${borderClass} flex items-center justify-center font-display font-semibold text-slate-600 select-none`}
        aria-label={`${name || 'Student'} avatar placeholder`}
      >
        {initials || <User className="w-4 h-4 text-slate-400" />}
      </div>
    );
  }

  return (
    <div className={`${sizeClass} shrink-0 overflow-hidden bg-slate-100 ${borderClass}`}>
      <img
        src={src}
        alt={`System profile portrait of ${name || 'student'}`}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className={`w-full h-full ${imgPositionClass}`}
      />
    </div>
  );
}
