import { describe, expect, it } from 'vitest';
import type { Activity, City, Place, Trip } from '@/types/models';
import {
  detectItineraryConflicts,
  findNearbyPlaceSuggestions,
} from '@/utils/itineraryIntelligence';

const baseTrip: Trip = {
  id: 'trip-1',
  nome: 'Quito Express',
  status: 'planejamento',
  inicio: '2026-09-14',
  fim: '2026-09-16',
  interesses: [],
  caminhada: 'moderada',
  participantes: [],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const quitoCity: City = {
  id: 'city-quito',
  countryIso2: 'EC',
  nome: 'Quito',
  tipo: 'Cidade',
  status: 'visitado',
  lat: -0.22,
  lon: -78.51,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

function makePlace(overrides: Partial<Place>): Place {
  return {
    id: 'place-1',
    nome: 'Museu Central',
    lat: -0.22,
    lon: -78.51,
    cityId: 'city-quito',
    countryIso2: 'EC',
    categoria: 'museu',
    situacao: 'planejada',
    prioridade: 'alta',
    diasFecha: [],
    links: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeActivity(overrides: Partial<Activity>): Activity {
  return {
    id: 'act-1',
    tripId: 'trip-1',
    titulo: 'Museu Central',
    categoria: 'museu',
    prioridade: 'alta',
    situacao: 'planejada',
    data: '2026-09-14', // 2026-09-14 é segunda-feira
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('itineraryIntelligence', () => {
  it('detecta atividade em dia fechado, fora do horário, sobreposição, deslocamento apertado, dia intenso e sem data', () => {
    const placeClosedMon = makePlace({
      id: 'place-mon',
      diasFecha: ['seg'],
      horario: { geral: '09:00–17:00' },
    });
    const placeOpenWindow = makePlace({
      id: 'place-win',
      diasFecha: [],
      horario: { geral: '10:00–16:00' },
    });

    const actClosed = makeActivity({
      id: 'act-closed',
      placeId: 'place-mon',
      titulo: 'Museu fechado segunda',
      data: '2026-09-14',
      inicio: '10:00',
      duracaoMin: 120,
    });
    const actEarly = makeActivity({
      id: 'act-early',
      placeId: 'place-win',
      titulo: 'Palácio cedo',
      data: '2026-09-15',
      inicio: '08:30',
      fim: '10:00',
    });
    const actOverlap = makeActivity({
      id: 'act-overlap',
      titulo: 'Tour sobreposto',
      data: '2026-09-15',
      inicio: '09:30',
      fim: '11:00',
    });
    const actTightTransfer = makeActivity({
      id: 'act-tight',
      titulo: 'Almoço corrido',
      data: '2026-09-15',
      inicio: '11:10',
      fim: '12:30',
      deslocamento: { origem: 'Centro', meio: 'Táxi', minutos: 30 },
    });
    const actHeavyAfternoon = makeActivity({
      id: 'act-heavy',
      titulo: 'Trilha longa',
      data: '2026-09-15',
      inicio: '13:00',
      duracaoMin: 500,
    });
    const actUndated = makeActivity({
      id: 'act-undated',
      titulo: 'Passeio sem dia',
      data: undefined,
    });

    const result = detectItineraryConflicts({
      trip: baseTrip,
      activities: [
        actClosed,
        actEarly,
        actOverlap,
        actTightTransfer,
        actHeavyAfternoon,
        actUndated,
      ],
      places: [placeClosedMon, placeOpenWindow],
      limiteDiaCargaH: 10,
    });

    expect(result.all.some((c) => c.kind === 'closed_day' && c.activityId === 'act-closed')).toBe(
      true,
    );
    expect(result.all.some((c) => c.kind === 'outside_hours' && c.activityId === 'act-early')).toBe(
      true,
    );
    expect(result.all.some((c) => c.kind === 'time_overlap' && c.activityId === 'act-overlap')).toBe(
      true,
    );
    expect(result.all.some((c) => c.kind === 'tight_transfer' && c.activityId === 'act-tight')).toBe(
      true,
    );
    expect(result.all.some((c) => c.kind === 'overloaded_day' && c.dateISO === '2026-09-15')).toBe(
      true,
    );
    expect(
      result.all.some((c) => c.kind === 'undated_activity' && c.activityId === 'act-undated'),
    ).toBe(true);

    // Ignorar alerta remove-o da detecção
    const withIgnored = detectItineraryConflicts({
      trip: baseTrip,
      activities: [
        { ...actClosed, alertasIgnorados: ['closed_day:act-closed:2026-09-14'] },
      ],
      places: [placeClosedMon],
    });
    expect(withIgnored.all).toHaveLength(0);
  });

  it('sugere lugares "Quero conhecer" dentro de 3 km e exclui distantes ou já agendados', () => {
    const anchorPlace = makePlace({
      id: 'p-anchor',
      nome: 'Plaza Grande',
      lat: -0.2201,
      lon: -78.5124,
      situacao: 'planejada',
    });
    const nearbyPlace = makePlace({
      id: 'p-near',
      nome: 'Café Histórico',
      lat: -0.2225,
      lon: -78.514,
      situacao: 'quero_conhecer',
    });
    const alreadyScheduledPlace = makePlace({
      id: 'p-sched',
      nome: 'Igreja já agendada',
      lat: -0.221,
      lon: -78.513,
      situacao: 'quero_conhecer',
    });
    const farPlace = makePlace({
      id: 'p-far',
      nome: 'Mitad del Mundo',
      lat: -0.0022,
      lon: -78.4558,
      situacao: 'quero_conhecer',
    });

    const dayAct = makeActivity({ id: 'a1', placeId: 'p-anchor', data: '2026-09-14' });
    const otherDayAct = makeActivity({ id: 'a2', placeId: 'p-sched', data: '2026-09-15' });

    const suggestions = findNearbyPlaceSuggestions({
      dayActivities: [dayAct],
      tripActivities: [dayAct, otherDayAct],
      allPlaces: [anchorPlace, nearbyPlace, alreadyScheduledPlace, farPlace],
      cities: [quitoCity],
      radiusKm: 3,
    });

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]?.place.id).toBe('p-near');
    expect(suggestions[0]?.distanceKm).toBeLessThan(1);
    expect(suggestions[0]?.anchorTitle).toBe('Plaza Grande');
    expect(suggestions[0]?.cityName).toBe('Quito');
  });

  it('suporta múltiplas janelas de horário, virada de meia-noite e sobreposição não adjacente', () => {
    const placeSplitHours = makePlace({
      id: 'place-split',
      diasFecha: [],
      horario: { geral: '09:00-12:00, 14:00-18:00' },
    });
    const placeNightBar = makePlace({
      id: 'place-night',
      diasFecha: [],
      horario: { geral: '18:00-02:00' },
    });

    const actValidAfternoon = makeActivity({
      id: 'act-aft',
      placeId: 'place-split',
      data: '2026-09-15',
      inicio: '15:00',
      fim: '16:30',
    });
    const actLunchGap = makeActivity({
      id: 'act-gap',
      placeId: 'place-split',
      data: '2026-09-16',
      inicio: '12:30',
      fim: '13:30',
    });
    const actLateNight = makeActivity({
      id: 'act-night',
      placeId: 'place-night',
      data: '2026-09-15',
      inicio: '23:00',
      fim: '01:00',
    });

    const resHours = detectItineraryConflicts({
      trip: baseTrip,
      activities: [actValidAfternoon, actLunchGap, actLateNight],
      places: [placeSplitHours, placeNightBar],
    });

    expect(
      resHours.all.some((c) => c.kind === 'outside_hours' && c.activityId === 'act-aft'),
    ).toBe(false);
    expect(
      resHours.all.some((c) => c.kind === 'outside_hours' && c.activityId === 'act-night'),
    ).toBe(false);
    expect(
      resHours.all.some((c) => c.kind === 'outside_hours' && c.activityId === 'act-gap'),
    ).toBe(true);

    // Sobreposição não adjacente: A (09:00-12:00), B (10:00-10:30), C (11:00-11:30)
    const actA = makeActivity({ id: 'act-a', data: '2026-09-15', inicio: '09:00', fim: '12:00' });
    const actB = makeActivity({ id: 'act-b', data: '2026-09-15', inicio: '10:00', fim: '10:30' });
    const actC = makeActivity({ id: 'act-c', data: '2026-09-15', inicio: '11:00', fim: '11:30' });

    const resOverlap = detectItineraryConflicts({
      trip: baseTrip,
      activities: [actA, actB, actC],
      places: [],
    });

    expect(
      resOverlap.all.some((c) => c.kind === 'time_overlap' && c.activityId === 'act-b'),
    ).toBe(true);
    expect(
      resOverlap.all.some((c) => c.kind === 'time_overlap' && c.activityId === 'act-c'),
    ).toBe(true);
  });
});
