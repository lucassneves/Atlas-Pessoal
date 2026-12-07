import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import { seedTestFixtures } from '@/test/fixtures';
import { buildExpensesCsv, buildTripIcs } from '@/services/exportService';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const testDb = createDatabase(`test-exp-${crypto.randomUUID()}`);
  dbs.push(testDb);
  await seedTestFixtures(testDb);
  return testDb;
}

afterEach(async () => {
  while (dbs.length > 0) {
    const instance = dbs.pop();
    if (instance) await instance.delete();
  }
});

describe('exportService (CSV de despesas e iCalendar .ics)', () => {
  it('gera CSV com BOM UTF-8 e escape RFC 4180 para despesas', async () => {
    const testDb = await makeSeededDb();
    const [trips, cities, expenses] = await Promise.all([
      testDb.trips.toArray(),
      testDb.cities.toArray(),
      testDb.expenses.toArray(),
    ]);

    expect(expenses[0]).toBeDefined();
    expenses[0]!.descricao = 'Museo "Templo", del Sol';
    const csv = buildExpensesCsv(expenses, trips, cities);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Data,Viagem,Cidade,Descrição,Categoria');
    expect(csv).toContain('"Museo ""Templo"", del Sol"');
    expect(csv).toContain('Equador e Colômbia');
    expect(csv).toContain('USD');
  });

  it('gera .ics válido com voos convertidos de fuso, hospedagens e atividades', async () => {
    const testDb = await makeSeededDb();
    const trip = await testDb.trips.get('trip-equador-colombia');
    const [activities, legs, lodgings, cities] = await Promise.all([
      testDb.activities.where('tripId').equals('trip-equador-colombia').toArray(),
      testDb.transportLegs.where('tripId').equals('trip-equador-colombia').toArray(),
      testDb.lodgings.where('tripId').equals('trip-equador-colombia').toArray(),
      testDb.cities.toArray(),
    ]);

    const ics = buildTripIcs(trip!, activities, legs, lodgings, cities);

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('END:VCALENDAR');
    // AV 146 parte 2026-10-06 16:40 America/Sao_Paulo (-03:00) -> 20261006T194000Z
    expect(ics).toContain('DTSTART:20261006T194000Z');
    // Chega 2026-10-07 01:15 America/Guayaquil (-05:00) -> 20261007T061500Z
    expect(ics).toContain('DTEND:20261007T061500Z');
    expect(ics).toContain('Check-in · Hostel Centro Quito');
    expect(ics).toContain('Jardín Botánico');
  });

  it('escapa vírgulas, ponto e vírgula, quebras de linha e preserva acentos no .ics via RFC 5545', async () => {
    const testDb = await makeSeededDb();
    const trip = await testDb.trips.get('trip-equador-colombia');
    const cities = await testDb.cities.toArray();

    const ics = buildTripIcs(
      trip!,
      [
        {
          id: 'act-ics-escape',
          tripId: trip!.id,
          titulo: 'Café, São João; manhã\nObservação',
          categoria: 'cafe_bar',
          prioridade: 'alta',
          situacao: 'planejada',
          data: '2026-10-08',
          inicio: '09:00',
          fim: '10:00',
          createdAt: '',
          updatedAt: '',
        },
      ],
      [
        {
          id: 'leg-ics-escape',
          tripId: trip!.id,
          tipo: 'voo',
          companhia: 'LATAM',
          numero: 'LA123',
          origem: { nome: 'São Paulo, Guarulhos; Terminal 3', tz: 'America/Sao_Paulo' },
          destino: { nome: 'Quito', tz: 'America/Guayaquil' },
          partidaISO: '2026-10-08T12:00:00',
          chegadaISO: '2026-10-08T16:00:00',
          situacao: 'reservada',
          localizador: 'ABC,123;XYZ',
          createdAt: '',
          updatedAt: '',
        },
      ],
      [],
      cities,
    );

    const unfolded = ics.replace(/\r?\n[ \t]/g, '');
    expect(unfolded).toContain('SUMMARY:Café\\, São João\\; manhã\\nObservação');
    expect(unfolded).toContain(
      'DESCRIPTION:Origem: São Paulo\\, Guarulhos\\; Terminal 3 (America/Sao_Paulo)\\nDestino: Quito (America/Guayaquil)\\nLocalizador: ABC\\,123\\;XYZ',
    );
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('END:VEVENT');
  });
});
