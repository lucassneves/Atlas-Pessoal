import { DateTime } from 'luxon';
import type { Trip, TripDestination, TripStatus } from '@/types/models';

export function formatMoney(valor: number, moeda = 'BRL'): string {
  const safeVal = Number.isFinite(valor) ? valor : 0;
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: moeda,
    })
      .format(safeVal)
      .replace(/\u00a0/g, ' ');
  } catch {
    return `${moeda} ${safeVal.toFixed(2)}`;
  }
}

export function formatShortMonth(dt: DateTime): string {
  return dt.setLocale('pt-BR').toFormat('LLL').replace('.', '').toLowerCase();
}

export function calculateInclusiveDays(inicio?: string, fim?: string): number | null {
  if (!inicio || !fim) return null;
  const start = DateTime.fromISO(inicio).startOf('day');
  const end = DateTime.fromISO(fim).startOf('day');
  if (!start.isValid || !end.isValid || end < start) return null;
  return Math.max(1, Math.round(end.diff(start, 'days').days) + 1);
}

export function formatShortDate(isoDate?: string): string {
  if (!isoDate) return '';
  const dt = DateTime.fromISO(isoDate).setLocale('pt-BR');
  if (!dt.isValid) return isoDate;
  return `${dt.day} ${formatShortMonth(dt)} ${dt.year}`;
}

export function formatPeriodRange(inicio?: string, fim?: string, dataEmAberto?: string): string {
  if (!inicio || !fim) {
    return dataEmAberto || 'Data em aberto';
  }
  const start = DateTime.fromISO(inicio).setLocale('pt-BR');
  const end = DateTime.fromISO(fim).setLocale('pt-BR');
  if (!start.isValid || !end.isValid) {
    return dataEmAberto || 'Data em aberto';
  }

  const startMonth = formatShortMonth(start);
  const endMonth = formatShortMonth(end);
  const totalDays = calculateInclusiveDays(inicio, fim) ?? 1;

  if (start.year === end.year) {
    return `${start.day} ${startMonth} – ${end.day} ${endMonth} ${end.year} · ${totalDays} ${
      totalDays === 1 ? 'dia' : 'dias'
    }`;
  }
  return `${start.day} ${startMonth} ${start.year} – ${end.day} ${endMonth} ${end.year} · ${totalDays} ${
    totalDays === 1 ? 'dia' : 'dias'
  }`;
}

export function formatPeriodWithoutDuration(
  inicio?: string,
  fim?: string,
  dataEmAberto?: string,
): string {
  if (!inicio || !fim) {
    return dataEmAberto || 'Data em aberto';
  }
  const start = DateTime.fromISO(inicio).setLocale('pt-BR');
  const end = DateTime.fromISO(fim).setLocale('pt-BR');
  if (!start.isValid || !end.isValid) {
    return dataEmAberto || 'Data em aberto';
  }
  const startMonth = formatShortMonth(start);
  const endMonth = formatShortMonth(end);
  if (start.year === end.year) {
    return `${start.day} ${startMonth} – ${end.day} ${endMonth} ${end.year}`;
  }
  return `${start.day} ${startMonth} ${start.year} – ${end.day} ${endMonth} ${end.year}`;
}

export function formatPeriodWithNights(
  inicio?: string,
  fim?: string,
  dataEmAberto?: string,
): string {
  if (!inicio || !fim) {
    return dataEmAberto || 'Data em aberto';
  }
  const days = calculateInclusiveDays(inicio, fim);
  if (days === null) {
    return dataEmAberto || 'Data em aberto';
  }
  const nights = Math.max(0, days - 1);
  const base = formatPeriodWithoutDuration(inicio, fim, dataEmAberto);
  return `${base} · ${days} ${days === 1 ? 'dia' : 'dias'}, ${nights} ${
    nights === 1 ? 'noite' : 'noites'
  }`;
}

export function formatDateTime(iso?: string, zone?: string): string {
  if (!iso) return '—';
  const dt = (zone ? DateTime.fromISO(iso, { zone }) : DateTime.fromISO(iso)).setLocale('pt-BR');
  if (!dt.isValid) return iso;
  return dt.toFormat('dd/MM/yyyy, HH:mm');
}

export function formatLongDate(isoDate: string): string {
  const dt = DateTime.fromISO(isoDate).setLocale('pt-BR');
  if (!dt.isValid) return isoDate;
  const raw = dt.toLocaleString({
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function calculateFlightDurationMinutes(
  partidaISO: string,
  origemTz: string,
  chegadaISO: string,
  destinoTz: string,
): number | null {
  const departure = DateTime.fromISO(partidaISO, { zone: origemTz });
  const arrival = DateTime.fromISO(chegadaISO, { zone: destinoTz });
  if (!departure.isValid || !arrival.isValid) return null;
  const diffMin = Math.round(arrival.diff(departure, 'minutes').minutes);
  return diffMin >= 0 ? diffMin : null;
}

export function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null || minutes < 0) return '—';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours} h`;
  return `${hours} h ${mins} min`;
}

export function daysUntil(isoDate?: string, referenceDate: DateTime = DateTime.now()): number | null {
  if (!isoDate) return null;
  const target = DateTime.fromISO(isoDate).startOf('day');
  const base = referenceDate.startOf('day');
  if (!target.isValid) return null;
  return Math.round(target.diff(base, 'days').days);
}

export function formatCountdownLabel(
  inicio?: string,
  dataEmAberto?: string,
  referenceDate: DateTime = DateTime.now(),
): string {
  const diff = daysUntil(inicio, referenceDate);
  if (diff === null) {
    return dataEmAberto ? 'data em aberto' : 'sem data';
  }
  if (diff === 0) return 'hoje';
  if (diff === 1) return 'amanhã';
  if (diff > 1 && diff < 60) return `em ${diff} dias`;
  if (diff >= 60) {
    const months = Math.round(diff / 30);
    return `em ${months} ${months === 1 ? 'mês' : 'meses'}`;
  }
  const absDays = Math.abs(diff);
  if (absDays >= 30) {
    const months = Math.round(absDays / 30);
    return `há ${months} ${months === 1 ? 'mês' : 'meses'}`;
  }
  return `há ${absDays} ${absDays === 1 ? 'dia' : 'dias'}`;
}

export interface BasicSheetChecklist {
  datas: boolean;
  destinos: boolean;
  orcamento: boolean;
  objetivos: boolean;
  score: number;
}

export function calculateTripBasicSheet(
  trip: Trip,
  destinations: Pick<TripDestination, 'tripId'>[],
): BasicSheetChecklist {
  const datas = Boolean(trip.inicio && trip.fim);
  const destinos = destinations.some((d) => d.tripId === trip.id);
  const orcamento = Boolean(trip.orcamento && trip.orcamento.valor > 0);
  const objetivos = Boolean(trip.objetivos && trip.objetivos.trim().length > 0);
  const score = [datas, destinos, orcamento, objetivos].filter(Boolean).length;
  return { datas, destinos, orcamento, objetivos, score };
}

export const TRIP_STATUS_META: Record<
  TripStatus,
  { label: string; badgeVariant: 'planning' | 'idea' | 'reserved' | 'ongoing' | 'done' | 'cancelled' }
> = {
  ideia: { label: 'Ideia', badgeVariant: 'idea' },
  planejamento: { label: 'Em planejamento', badgeVariant: 'planning' },
  reservada: { label: 'Reservada', badgeVariant: 'reserved' },
  andamento: { label: 'Em andamento', badgeVariant: 'ongoing' },
  concluida: { label: 'Concluída', badgeVariant: 'done' },
  cancelada: { label: 'Cancelada', badgeVariant: 'cancelled' },
};
