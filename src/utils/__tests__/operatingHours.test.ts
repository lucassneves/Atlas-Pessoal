import { describe, expect, it } from 'vitest';
import { calculateDistanceKm, formatDistanceFromHome } from '@/config/mapSources';
import { evaluateOperatingHours } from '@/utils/operatingHours';

describe('Horários de funcionamento e distância geodésica', () => {
  it('avalia funcionamento normal, horário específico por dia e dia fechado', () => {
    const wedOpen = evaluateOperatingHours('2026-10-07', { geral: '10:00–15:30' }, []);
    expect(wedOpen.status).toBe('open');
    expect(wedOpen.label).toBe('Funciona quarta ✓ 10:00–15:30');

    const thuClosed = evaluateOperatingHours('2026-10-08', { geral: '09:00–18:00' }, ['qui']);
    expect(thuClosed.status).toBe('closed');
    expect(thuClosed.label).toBe('Fechado neste dia (quinta)');

    const sunCustom = evaluateOperatingHours(
      '2026-10-11',
      { geral: '10:00–18:00', porDia: { dom: '08:00–14:00' } },
      [],
    );
    expect(sunCustom.status).toBe('open');
    expect(sunCustom.label).toBe('Funciona domingo ✓ 08:00–14:00');
  });

  it('calcula distância geodésica via @turf/distance entre Rio e Quito', () => {
    const km = calculateDistanceKm(
      { lat: -22.9068, lon: -43.1729 },
      { lat: -0.1922, lon: -78.5186 },
    );
    expect(km).toBeGreaterThan(4550);
    expect(km).toBeLessThan(4600);
    expect(formatDistanceFromHome(km)).toMatch(/km de casa$/);
  });
});
