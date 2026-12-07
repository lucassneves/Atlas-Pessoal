import { describe, expect, it } from 'vitest';
import type { City, Country, Place, Trip } from '@/types/models';
import { searchAtlasRecords } from '@/utils/globalSearch';

const france: Country = {
  iso2: 'FR',
  nome: 'França',
  regiao: 'Europa Ocidental',
  continente: 'Europa',
  isTerritorio: false,
  status: 'visitado',
  createdAt: '',
  updatedAt: '',
};

const paris: City = {
  id: 'city-paris',
  countryIso2: 'FR',
  nome: 'Paris',
  tipo: 'Cidade',
  status: 'visitado',
  lat: 48.8566,
  lon: 2.3522,
  createdAt: '',
  updatedAt: '',
};

const tripParis: Trip = {
  id: 'trip-paris',
  nome: 'Roteiro França e Luz',
  status: 'concluida',
  inicio: '2026-05-01',
  fim: '2026-05-07',
  interesses: ['Arte'],
  caminhada: 'moderada',
  participantes: ['Eu'],
  createdAt: '',
  updatedAt: '',
};

const louvre: Place = {
  id: 'place-louvre',
  nome: 'Museu do Louvre',
  countryIso2: 'FR',
  cityId: 'city-paris',
  lat: 48.8606,
  lon: 2.3376,
  categoria: 'museu',
  situacao: 'visitado',
  prioridade: 'alta',
  diasFecha: ['ter'],
  links: [],
  grupo: 'Renascimento',
  createdAt: '',
  updatedAt: '',
};

describe('globalSearch (Fuse.js, sem acento, tolerância a erro e múltiplos termos)', () => {
  const baseRecords = {
    trips: [tripParis],
    countries: [france],
    cities: [paris],
    places: [louvre],
    docs: [],
    tasks: [],
    memories: [],
    wishes: [],
  };

  it('encontra registros ignorando acentuação e maiúsculas', () => {
    const res = searchAtlasRecords('franca', baseRecords);
    expect(res.some((g) => g.key === 'countries' && g.items[0]?.id === 'country-FR')).toBe(true);
    expect(res.some((g) => g.key === 'trips' && g.items[0]?.id === 'trip-trip-paris')).toBe(true);
  });

  it('tolera pequenos erros de digitação (fuzzy matching)', () => {
    const res = searchAtlasRecords('Luvre', baseRecords);
    const placeGroup = res.find((g) => g.key === 'places');
    expect(placeGroup?.items.some((i) => i.id === 'place-place-louvre')).toBe(true);
  });

  it('exige interseção de múltiplos termos na consulta', () => {
    const res = searchAtlasRecords('paris franca', baseRecords);
    // "Paris" está no nome/subtítulo e "França" está no país associado
    expect(res.some((g) => g.key === 'cities' && g.items[0]?.id === 'city-city-paris')).toBe(true);
    const noMatch = searchAtlasRecords('paris japao', baseRecords);
    expect(noMatch).toEqual([]);
  });

  it('lida com arrays vazios ou consulta vazia sem erro', () => {
    expect(searchAtlasRecords('   ', baseRecords)).toEqual([]);
    expect(
      searchAtlasRecords('paris', {
        trips: [],
        countries: [],
        cities: [],
        places: [],
        docs: [],
        tasks: [],
        memories: [],
        wishes: [],
      }),
    ).toEqual([]);
  });
});
