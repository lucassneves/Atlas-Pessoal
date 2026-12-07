import { resolvePlacePinStyle } from '@/config/pinCatalog';
import type { PinIconKey, Place, PlaceCategory } from '@/types/models';
import { cn } from '@/utils/cn';

type BadgeSize = 'xs' | 'sm' | 'md' | 'lg';

interface PlacePinBadgeProps {
  place?: Pick<Place, 'categoria' | 'pinColor' | 'pinIcon'>;
  categoria?: PlaceCategory;
  pinColor?: string;
  pinIcon?: PinIconKey;
  size?: BadgeSize;
  className?: string;
  title?: string;
}

const CONTAINER_SIZES: Record<BadgeSize, string> = {
  xs: 'h-5 w-5 border',
  sm: 'h-6 w-6 border',
  md: 'h-8 w-8 border-2',
  lg: 'h-10 w-10 border-2',
};

const ICON_SIZES: Record<BadgeSize, string> = {
  xs: 'h-2.5 w-2.5',
  sm: 'h-3 w-3',
  md: 'h-4 w-4',
  lg: 'h-5 w-5',
};

export function PlacePinBadge({
  place,
  categoria,
  pinColor,
  pinIcon,
  size = 'sm',
  className,
  title,
}: PlacePinBadgeProps) {
  const style = resolvePlacePinStyle(
    place ?? {
      categoria: categoria ?? 'outro',
      pinColor,
      pinIcon,
    },
  );
  const Icon = style.Icon;

  return (
    <span
      title={title ?? style.categoryLabel}
      aria-hidden="true"
      style={{ backgroundColor: style.color }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border-white text-white shadow-xs',
        CONTAINER_SIZES[size],
        className,
      )}
    >
      <Icon className={ICON_SIZES[size]} strokeWidth={2.25} />
    </span>
  );
}
