import { getInitials } from '../../utils/format';

const SIZES = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-7 w-7 text-xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-16 w-16 text-lg',
};

const BG_PALETTE = [
  'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300',
];

export function Avatar({ name, src, size = 'md', className = '' }) {
  const colorIndex = name
    ? name.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % BG_PALETTE.length
    : 0;

  if (src) {
    return (
      <img
        src={src}
        alt={name || 'User avatar'}
        className={`shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700 ${SIZES[size]} ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name || 'User avatar'}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${SIZES[size]} ${BG_PALETTE[colorIndex]} ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}
