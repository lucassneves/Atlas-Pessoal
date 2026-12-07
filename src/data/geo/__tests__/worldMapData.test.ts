import { describe, expect, it } from 'vitest';
import {
  BRAZIL_SUBDIVISION_FEATURES,
  UK_SUBDIVISION_FEATURES,
  WORLD_COUNTRY_FEATURES,
  getContinentViewportTransform,
  getCountryCentroid,
  getSubdivisionCentroid,
} from '@/data/geo/worldMapData';

describe('Dados geográficos do Atlas 2D', () => {
  it('mapeia países principais em WORLD_COUNTRY_FEATURES', () => {
    const isoSet = new Set(WORLD_COUNTRY_FEATURES.map((f) => f.iso2).filter(Boolean));
    expect(isoSet.has('BR')).toBe(true);
    expect(isoSet.has('GB')).toBe(true);
    expect(isoSet.has('EC')).toBe(true);
    expect(isoSet.has('CO')).toBe(true);
    expect(isoSet.has('AO')).toBe(true);
    expect(isoSet.has('US')).toBe(true);
    expect(isoSet.has('XK')).toBe(true);
  });

  it('carrega todas as 27 subdivisões do Brasil e as 4 nações do Reino Unido', () => {
    expect(BRAZIL_SUBDIVISION_FEATURES).toHaveLength(27);
    expect(BRAZIL_SUBDIVISION_FEATURES.some((s) => s.id === 'BR-RJ')).toBe(true);
    expect(BRAZIL_SUBDIVISION_FEATURES.some((s) => s.id === 'BR-SP')).toBe(true);

    expect(UK_SUBDIVISION_FEATURES).toHaveLength(4);
    expect(UK_SUBDIVISION_FEATURES.map((s) => s.id).sort()).toEqual([
      'GB-ENG',
      'GB-NIR',
      'GB-SCT',
      'GB-WLS',
    ]);
  });

  it('calcula transforms determinísticos para continentes e reset', () => {
    expect(getContinentViewportTransform('todos')).toEqual({ k: 1, x: 0, y: 0 });
    const sa = getContinentViewportTransform('América do Sul');
    const eu = getContinentViewportTransform('Europa');
    const af = getContinentViewportTransform('África');
    expect(sa.k).toBeGreaterThan(1.5);
    expect(eu.k).toBeGreaterThan(1.5);
    expect(af.k).toBeGreaterThan(1.5);
  });

  it('retorna centróides geográficos válidos para subdivisão (Goiás) e país (Brasil)', () => {
    const goias = getSubdivisionCentroid('BR-GO');
    expect(goias).not.toBeNull();
    expect(goias!.lat).toBeGreaterThan(-19.5);
    expect(goias!.lat).toBeLessThan(-12.5);
    expect(goias!.lon).toBeGreaterThan(-53.5);
    expect(goias!.lon).toBeLessThan(-45.5);

    const brasil = getCountryCentroid('BR');
    expect(brasil).not.toBeNull();
    expect(brasil!.lat).toBeLessThan(5);
    expect(brasil!.lat).toBeGreaterThan(-34);
  });
});
