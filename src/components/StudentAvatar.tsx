import { useState } from 'react';
import { DEFAULT_STUDENT_AVATAR, isDefaultLogoAvatar } from '../types/student';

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

const LOGO_SIZE_CLASSES: Record<NonNullable<StudentAvatarProps['size']>, string> = {
  sm: 'w-7 h-7',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
  xl: 'w-14 h-14',
  card: 'w-24 h-24 sm:w-28 sm:h-28',
};

export function StudentAvatar({ src, name, size = 'md' }: StudentAvatarProps) {
  const [hasError, setHasError] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState(src);

  if (src !== loadedSrc) {
    setLoadedSrc(src);
    setHasError(false);
  }

  const sizeClass = SIZE_CLASSES[size];
  const logoSizeClass = LOGO_SIZE_CLASSES[size];
  const borderClass = size === 'card' ? 'border-b border-slate-100' : 'border border-slate-200';
  const imgPositionClass = size === 'card' ? 'object-cover object-top' : 'object-cover';

  if (hasError || isDefaultLogoAvatar(src)) {
    return (
      <div
        className={`${sizeClass} shrink-0 overflow-hidden bg-gradient-to-br from-slate-100 via-blue-50/70 to-indigo-50/80 ${borderClass} flex items-center justify-center select-none`}
      >
        <img
          src={DEFAULT_STUDENT_AVATAR.url}
          alt={`${name || 'Student'} — The Spark logo`}
          className={`${logoSizeClass} object-contain drop-shadow-xs`}
        />
      </div>
    );
  }

  return (
    <div className={`${sizeClass} shrink-0 overflow-hidden bg-slate-100 ${borderClass}`}>
      <img
        src={src}
        alt={`Profile photo of ${name || 'student'}`}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className={`w-full h-full ${imgPositionClass}`}
      />
    </div>
  );
}
