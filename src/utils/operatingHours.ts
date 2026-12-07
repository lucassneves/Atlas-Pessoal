import { DateTime } from 'luxon';
import type { DiaSemana, OperatingHours } from '@/types/models';

const LUXON_WEEKDAY_TO_DIA: Record<number, DiaSemana> = {
  1: 'seg',
  2: 'ter',
  3: 'qua',
  4: 'qui',
  5: 'sex',
  6: 'sab',
  7: 'dom',
};

export const DIA_SEMANA_ORDER: DiaSemana[] = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];

export const DIA_SEMANA_SHORT: Record<DiaSemana, string> = {
  seg: 'Seg',
  ter: 'Ter',
  qua: 'Qua',
  qui: 'Qui',
  sex: 'Sex',
  sab: 'Sáb',
  dom: 'Dom',
};

export const DIA_SEMANA_LONG: Record<DiaSemana, string> = {
  seg: 'segunda',
  ter: 'terça',
  qua: 'quarta',
  qui: 'quinta',
  sex: 'sexta',
  sab: 'sábado',
  dom: 'domingo',
};

export interface OperatingEvaluation {
  status: 'open' | 'closed' | 'unknown';
  label: string;
  hours?: string;
}

export function evaluateOperatingHours(
  dateISO?: string,
  horario?: OperatingHours,
  diasFecha: DiaSemana[] = [],
): OperatingEvaluation {
  if (!dateISO) {
    return { status: 'unknown', label: '' };
  }

  const dt = DateTime.fromISO(dateISO);
  if (!dt.isValid) {
    return { status: 'unknown', label: '' };
  }

  const diaKey = LUXON_WEEKDAY_TO_DIA[dt.weekday];
  if (!diaKey) {
    return { status: 'unknown', label: '' };
  }
  const dayLabel = DIA_SEMANA_LONG[diaKey];

  if (diasFecha.includes(diaKey)) {
    return {
      status: 'closed',
      label: `Fechado neste dia (${dayLabel})`,
    };
  }

  const dayHours = horario?.porDia?.[diaKey]?.trim();
  const generalHours = horario?.geral?.trim();
  const effectiveHours = dayHours || generalHours;

  if (!effectiveHours) {
    return { status: 'unknown', label: '' };
  }

  const normalized = effectiveHours.toLowerCase();
  if (normalized === 'fechado' || normalized === 'closed') {
    return {
      status: 'closed',
      label: `Fechado neste dia (${dayLabel})`,
    };
  }

  return {
    status: 'open',
    hours: effectiveHours,
    label: `Funciona ${dayLabel} ✓ ${effectiveHours}`,
  };
}
