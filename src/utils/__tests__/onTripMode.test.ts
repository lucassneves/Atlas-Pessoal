import { describe, expect, it } from 'vitest';
import type { Activity, Settings, Trip } from '@/types/models';
import { findNextUpcomingActivity, resolveActiveOnTrip } from '@/utils/onTripMode';

const baseSettings: Settings = {
  id: 'singleton',
  casa: { lat: 0, lon: 0, nome: 'Casa' },
  moedaBase: 'BRL',
  tema: 'auto',
  rateCache: {},
  schemaVersion: 2,
  limiteDiaCargaH: 10,
  raioSugestaoKm: 3,
  modoEmViagem: 'auto',
  createdAt: '',
  updatedAt: '',
};

const tripScheduled: Trip = {
  id: 'trip-sched',
  nome: 'Viagem Programada',
  status: 'reservada',
  inicio: '2026-10-10',
  fim: '2026-10-15',
  interesses: [],
  caminhada: 'moderada',
  participantes: ['Eu'],
  createdAt: '',
  updatedAt: '',
};

const tripCancelled: Trip = {
  ...tripScheduled,
  id: 'trip-canc',
  nome: 'Cancelada',
  status: 'cancelada',
};

const tripRunning: Trip = {
  ...tripScheduled,
  id: 'trip-run',
  nome: 'Em andamento',
  status: 'andamento',
  inicio: '2026-09-01',
  fim: '2026-09-05',
};

describe('onTripMode (resolveActiveOnTrip e findNextUpcomingActivity)', () => {
  it('resolve viagem ativa no modo auto, off e manual ignorando canceladas no auto', () => {
    expect(resolveActiveOnTrip([tripCancelled], baseSettings, '2026-10-12')).toBeNull();
    expect(
      resolveActiveOnTrip([tripCancelled, tripRunning, tripScheduled], baseSettings, '2026-10-12')?.id,
    ).toBe('trip-sched');
    expect(
      resolveActiveOnTrip([tripRunning, tripScheduled], baseSettings, '2026-10-20')?.id,
    ).toBe('trip-run');
    expect(
      resolveActiveOnTrip(
        [tripRunning, tripScheduled],
        { ...baseSettings, modoEmViagem: 'off' },
        '2026-10-12',
      ),
    ).toBeNull();
    expect(
      resolveActiveOnTrip(
        [tripRunning, tripScheduled],
        { ...baseSettings, modoEmViagem: 'trip-run' },
        '2026-10-12',
      )?.id,
    ).toBe('trip-run');
  });

  it('ordena atividades pendentes por horário e retorna null quando todas as com horário já passaram', () => {
    const acts: Activity[] = [
      {
        id: 'a-late',
        tripId: 'trip-sched',
        titulo: 'Jantar',
        categoria: 'restaurante',
        prioridade: 'alta',
        situacao: 'planejada',
        inicio: '19:30',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'a-mid',
        tripId: 'trip-sched',
        titulo: 'Museu',
        categoria: 'museu',
        prioridade: 'alta',
        situacao: 'reservada',
        inicio: '14:00',
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'a-flex',
        tripId: 'trip-sched',
        titulo: 'Passeio flexível',
        categoria: 'parque_natureza',
        prioridade: 'opcional',
        situacao: 'planejada',
        createdAt: '',
        updatedAt: '',
      },
    ];

    expect(findNextUpcomingActivity(acts, '13:00')?.id).toBe('a-mid');
    expect(findNextUpcomingActivity(acts, '15:00')?.id).toBe('a-late');
    // Quando restam apenas atividades sem horário após as com horário passarem, sugere a flexível
    expect(findNextUpcomingActivity(acts, '21:00')?.id).toBe('a-flex');
    // Quando todas as atividades pendentes são com horário e já passaram, retorna null
    expect(findNextUpcomingActivity([acts[0]!, acts[1]!], '21:00')).toBeNull();
    expect(
      findNextUpcomingActivity(
        [{ ...acts[2]! }],
        '21:00',
      )?.id,
    ).toBe('a-flex');
  });
});
