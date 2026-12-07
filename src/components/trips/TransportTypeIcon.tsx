import { Bus, Car, Navigation, Plane, Ship, Train } from 'lucide-react';
import type { TransportType } from '@/types/models';

interface TransportTypeIconProps {
  tipo: TransportType;
  className?: string;
}

export function TransportTypeIcon({
  tipo,
  className = 'h-4 w-4 text-[var(--primary)]',
}: TransportTypeIconProps) {
  switch (tipo) {
    case 'voo':
      return <Plane className={className} aria-hidden="true" />;
    case 'onibus':
      return <Bus className={className} aria-hidden="true" />;
    case 'trem':
      return <Train className={className} aria-hidden="true" />;
    case 'carro':
      return <Car className={className} aria-hidden="true" />;
    case 'barco':
      return <Ship className={className} aria-hidden="true" />;
    default:
      return <Navigation className={className} aria-hidden="true" />;
  }
}
