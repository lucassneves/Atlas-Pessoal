import { describe, expect, it } from 'vitest';
import type { City, Trip, TripDestination } from '@/types/models';
import { calculateInclusiveDays } from '@/utils/format';
import { buildTripDayOptions } from '@/utils/tripDays';

const cities: City[] = [
  {
    id: 'c-lisboa',
    countryIso2: 'PT',
    nome: 'Lisboa',
    tipo: 'Cidade',
    status: 'desejo',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'c-porto',
    countryIso2: 'PT',
    nome: 'Porto',
    tipo: 'Cidade',
    status: 'desejo',
    createdAt: '',
    updatedAt: '',
  },
];

const tripBase: Trip = {
  id: 'trip-pt',
  nome: 'Portugal',
  status: 'planejamento',
  inicio: '2026-07-01',
  fim: '2026-07-04',
  interesses: [],
  caminhada: 'moderada',
  participantes: ['Eu'],
  createdAt: '',
  updatedAt: '',
};

const destinations: TripDestination[] = [
  {
    id: 'td-1',
    tripId: 'trip-pt',
    cityId: 'c-lisboa',
    ordem: 1,
    inicio: '2026-07-01',
    fim: '2026-07-02',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'td-2',
    tripId: 'trip-pt',
    cityId: 'c-porto',
    ordem: 2,
    inicio: '2026-07-03',
    fim: '2026-07-04',
    createdAt: '',
    updatedAt: '',
  },
];

describe('tripDays (calculateInclusiveDays e buildTripDayOptions)', () => {
  it('calcula dias inclusivos corretamente e rejeita intervalos inválidos', () => {
    expect(calculateInclusiveDays('2026-07-01', '2026-07-01')).toBe(1);
    expect(calculateInclusiveDays('2026-07-01', '2026-07-04')).toBe(4);
    expect(calculateInclusiveDays('2026-07-05', '2026-07-04')).toBeNull();
    expect(calculateInclusiveDays(undefined, '2026-07-04')).toBeNull();
  });

  it('gera dias associados às cidades dos destinos e lida com viagem sem datas', () => {
    const days = buildTripDayOptions(tripBase, destinations, cities);
    expect(days).toHaveLength(4);
    expect(days[0]?.cityName).toBe('Lisboa');
    expect(days[2]?.cityName).toBe('Porto');
    expect(days[0]?.shortLabel).toContain('Dia 1 · 1');

    expect(buildTripDayOptions({ ...tripBase, inicio: undefined, fim: undefined }, destinations, cities)).toEqual(
      [],
    );
    const noDestDays = buildTripDayOptions(tripBase, [], cities);
    expect(noDestDays).toHaveLength(4);
    expect(noDestDays[0]?.cityName).toBeUndefined();
  });
});
