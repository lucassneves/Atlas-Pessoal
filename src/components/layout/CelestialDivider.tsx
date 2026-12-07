import { cn } from '@/utils/cn';

interface CelestialDividerProps {
  className?: string;
  compact?: boolean;
}

export function CelestialDivider({ className, compact = false }: CelestialDividerProps) {
  return (
    <div
      className={cn(
        'flex items-center justify-center select-none pointer-events-none',
        compact ? 'py-2' : 'py-5',
        className,
      )}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 360 56"
        className={cn('text-[var(--accent-gold)] opacity-60', compact ? 'h-9 w-64' : 'h-12 w-80')}
        fill="none"
      >
        {/* Linhas horizontais sutis */}
        <line x1="8" y1="28" x2="90" y2="28" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.45" />
        <line x1="270" y1="28" x2="352" y2="28" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.45" />

        {/* Estrela de 4 pontas esquerda */}
        <path
          d="M116 14 L118.6 25.4 L130 28 L118.6 30.6 L116 42 L113.4 30.6 L102 28 L113.4 25.4 Z"
          stroke="currentColor"
          strokeWidth="1.15"
          strokeLinejoin="round"
        />

        {/* Sol central com raios */}
        <circle cx="180" cy="28" r="10.5" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="180" cy="28" r="3" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.6" />
        <path
          d="M180 6 V14 M180 42 V50 M158 28 H166 M194 28 H202 M164.5 12.5 L170.2 18.2 M189.8 37.8 L195.5 43.5 M195.5 12.5 L189.8 18.2 M170.2 37.8 L164.5 43.5"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
        />

        {/* Estrela de 4 pontas direita */}
        <path
          d="M244 14 L246.6 25.4 L258 28 L246.6 30.6 L244 42 L241.4 30.6 L230 28 L241.4 25.4 Z"
          stroke="currentColor"
          strokeWidth="1.15"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
