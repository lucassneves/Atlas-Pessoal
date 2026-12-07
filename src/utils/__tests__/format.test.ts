import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import type { Trip } from '@/types/models';
import {
  calculateFlightDurationMinutes,
  calculateTripBasicSheet,
  daysUntil,
  formatDurationMinutes,
  formatMoney,
  formatPeriodRange,
} from '@/utils/format';

describe('Utilitários pt-BR e regras de viagem', () => {
  it('formata moedas BRL e USD no padrão brasileiro', () => {
    expect(formatMoney(6427.58, 'BRL')).toBe('R$ 6.427,58');
    expect(formatMoney(1144.43, 'USD')).toBe('US$ 1.144,43');
  });

  it('calcula duração real de voo considerando fusos IANA distintos (GIG → UIO)', () => {
    const minutes = calculateFlightDurationMinutes(
      '2026-10-06T16:40:00',
      'America/Sao_Paulo',
      '2026-10-07T01:15:00',
      'America/Guayaquil',
    );
    expect(minutes).toBe(635);
    expect(formatDurationMinutes(minutes)).toBe('10 h 35 min');
  });

  it('formata período de viagem e contagem regressiva', () => {
    expect(formatPeriodRange('2026-10-06', '2026-10-16')).toBe('6 out – 16 out 2026 · 11 dias');
    expect(formatPeriodRange(undefined, undefined, 'Outubro–Novembro (data em aberto)')).toBe(
      'Outubro–Novembro (data em aberto)',
    );

    const ref = DateTime.fromISO('2026-12-04');
    expect(daysUntil('2026-12-26', ref)).toBe(22);
  });

  it('calcula Ficha Básica de 0 a 4 pontos', () => {
    const baseTrip: Trip = {
      id: 't1',
      nome: 'Teste',
      status: 'planejamento',
      interesses: [],
      caminhada: 'leve',
      participantes: ['Viajante'],
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    expect(calculateTripBasicSheet(baseTrip, []).score).toBe(0);

    const partial: Trip = {
      ...baseTrip,
      inicio: '2026-12-26',
      fim: '2026-12-28',
      objetivos: 'Descansar',
    };
    expect(calculateTripBasicSheet(partial, []).score).toBe(2);

    const full: Trip = {
      ...partial,
      orcamento: { valor: 1000, moeda: 'BRL' },
    };
    expect(calculateTripBasicSheet(full, [{ tripId: 't1' }]).score).toBe(4);
  });
});
