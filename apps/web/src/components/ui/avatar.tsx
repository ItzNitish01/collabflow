import * as React from 'react';
import { cn } from '@/lib/utils';

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeMap = {
  xs: 'h-5 w-5 text-[10px]',
  sm: 'h-7 w-7 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-12 w-12 text-base',
};

export function Avatar({ src, name, size = 'sm', className }: AvatarProps) {
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={cn(
          'rounded-full object-cover ring-2 ring-background',
          sizeMap[size],
          className,
        )}
      />
    );
  }

  return (
    <div
      title={name}
      className={cn(
        'inline-flex items-center justify-center rounded-full bg-primary/15 font-semibold text-primary ring-2 ring-background',
        sizeMap[size],
        className,
      )}
    >
      {initials || '?'}
    </div>
  );
}
