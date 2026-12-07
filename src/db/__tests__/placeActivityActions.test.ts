import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import {
  addSuggestionToItinerary,
  deletePlace,
  restorePlace,
  savePlace,
  setHomeLocation,
} from '@/db/placeActivityActions';
import { seedTestFixtures } from '@/test/fixtures';
import { createTrip } from '@/db/tripActions';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const testDb = createDatabase(`test-place-act-${crypto.randomUUID()}`);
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

describe('placeActivityActions (Pin ↔ Roteiro ↔ Despesa)', () => {
  it('cria pin com custo e dia do roteiro gerando Activity e Expense prevista em BRL', async () => {
    const testDb = await makeSeededDb();

    const saved = await savePlace(
      {
        nome: 'Parque La Carolina',
        lat: -0.184,
        lon: -78.485,
        countryIso2: 'EC',
        cityId: 'city-quito',
        categoria: 'parque_natureza',
        situacao: 'planejada',
        prioridade: 'alta',
        tripId: 'trip-equador-colombia',
        itineraryDate: '2026-10-07',
        custo: { valor: 10, moeda: 'USD' },
        horario: { geral: '08:00–18:00' },
        diasFecha: ['seg'],
        links: [],
      },
      testDb,
    );

    expect(saved.activityId).toBeDefined();
    const act = await testDb.activities.get(saved.activityId!);
    expect(act?.titulo).toBe('Parque La Carolina');
    expect(act?.data).toBe('2026-10-07');
    expect(act?.diasFecha).toEqual(['seg']);

    const expenses = await testDb.expenses.where('origemPlaceId').equals(saved.id).toArray();
    expect(expenses).toHaveLength(1);
    expect(expenses[0]?.status).toBe('previsto');
    // Seed USD rate = 5.6164 -> 10 * 5.6164 = 56.16
    expect(expenses[0]?.valorBRL).toBeCloseTo(56.16, 1);

    // Editar pin sincroniza despesa prevista e atividade
    await savePlace(
      {
        id: saved.id,
        nome: 'Parque La Carolina Atualizado',
        lat: saved.lat,
        lon: saved.lon,
        countryIso2: 'EC',
        cityId: 'city-quito',
        categoria: 'parque_natureza',
        situacao: 'planejada',
        prioridade: 'alta',
        tripId: 'trip-equador-colombia',
        itineraryDate: '2026-10-08',
        custo: { valor: 20, moeda: 'USD' },
        diasFecha: [],
        links: [],
      },
      testDb,
    );

    const updatedAct = await testDb.activities.get(saved.activityId!);
    expect(updatedAct?.titulo).toBe('Parque La Carolina Atualizado');
    expect(updatedAct?.data).toBe('2026-10-08');

    const updatedExp = await testDb.expenses.where('origemPlaceId').equals(saved.id).toArray();
    expect(updatedExp[0]?.valorBRL).toBeCloseTo(112.33, 1);
  });

  it('reaproveita atividade não realizada de viagem anterior com origemSugestaoId', async () => {
    const testDb = await makeSeededDb();

    const futureTrip = await createTrip(
      {
        nome: 'Retorno ao Equador',
        status: 'planejamento',
        inicio: '2027-07-10',
        fim: '2027-07-15',
        interesses: [],
        caminhada: 'moderada',
        participantes: ['Viajante'],
      },
      testDb,
    );

    const basilica = await testDb.activities.get('act-basilica-voto');
    expect(basilica?.situacao).toBe('nao_realizada');

    const created = await addSuggestionToItinerary(
      futureTrip.id,
      { kind: 'activity', activity: basilica! },
      '2027-07-11',
      testDb,
    );

    expect(created.origemSugestaoId).toBe(basilica!.id);
    expect(created.situacao).toBe('planejada');
    expect(created.data).toBe('2027-07-11');
  });

  it('atualiza minha casa e suporta exclusão + restauração de lugar', async () => {
    const testDb = await makeSeededDb();

    await setHomeLocation(-23.5505, -46.6333, 'São Paulo', testDb);
    const settings = await testDb.settings.get('singleton');
    expect(settings?.casa.nome).toBe('São Paulo');
    expect(settings?.casa.lat).toBe(-23.5505);

    const snapshot = await deletePlace('place-teleferico-quito', testDb);
    expect(snapshot).not.toBeNull();
    expect(await testDb.places.get('place-teleferico-quito')).toBeUndefined();

    await restorePlace(snapshot!, testDb);
    expect((await testDb.places.get('place-teleferico-quito'))?.nome).toBe('Teleférico Cable Car');
  });

  it('persiste pinColor, pinIcon, grupo e novas categorias como cafe_bar e trilha_aventura', async () => {
    const testDb = await makeSeededDb();

    const saved = await savePlace(
      {
        nome: 'Café Galletti Quito',
        lat: -0.205,
        lon: -78.491,
        countryIso2: 'EC',
        cityId: 'city-quito',
        categoria: 'cafe_bar',
        situacao: 'quero_conhecer',
        prioridade: 'alta',
        tripId: 'trip-equador-colombia',
        itineraryDate: '__none__',
        diasFecha: [],
        links: [],
        pinColor: '#0e86a8',
        pinIcon: 'star',
        grupo: 'Gastronomia',
      },
      testDb,
    );

    expect(saved.categoria).toBe('cafe_bar');
    expect(saved.pinColor).toBe('#0E86A8');
    expect(saved.pinIcon).toBe('star');
    expect(saved.grupo).toBe('Gastronomia');

    const reloaded = await testDb.places.get(saved.id);
    expect(reloaded?.pinColor).toBe('#0E86A8');
    expect(reloaded?.pinIcon).toBe('star');
    expect(reloaded?.grupo).toBe('Gastronomia');
  });

  it('ao excluir lugar, desvincula gastos reais (origemPlaceId) sem apagar e restaura vínculo no Desfazer', async () => {
    const testDb = await makeSeededDb();

    const saved = await savePlace(
      {
        nome: 'Restaurante Histórico',
        lat: -0.21,
        lon: -78.5,
        countryIso2: 'EC',
        cityId: 'city-quito',
        categoria: 'restaurante',
        situacao: 'visitado',
        prioridade: 'alta',
        tripId: 'trip-equador-colombia',
        itineraryDate: '2026-10-08',
        diasFecha: [],
        links: [],
      },
      testDb,
    );

    const realExpId = 'exp-real-place';
    await testDb.expenses.put({
      id: realExpId,
      tripId: 'trip-equador-colombia',
      origemPlaceId: saved.id,
      status: 'pago',
      categoria: 'alimentacao',
      descricao: 'Jantar no Restaurante Histórico',
      valorOriginal: { valor: 95, moeda: 'BRL' },
      valorBRL: 95,
      data: '2026-10-08',
      createdAt: '',
      updatedAt: '',
    });

    const snapshot = await deletePlace(saved.id, testDb);
    expect(snapshot).not.toBeNull();
    expect(snapshot?.unlinkedRealExpenseIds).toContain(realExpId);
    expect(await testDb.places.get(saved.id)).toBeUndefined();

    const unlinkedReal = await testDb.expenses.get(realExpId);
    expect(unlinkedReal).toBeDefined();
    expect(unlinkedReal?.origemPlaceId).toBeUndefined();

    await restorePlace(snapshot!, testDb);
    expect(await testDb.places.get(saved.id)).toBeDefined();
    expect((await testDb.expenses.get(realExpId))?.origemPlaceId).toBe(saved.id);
  });

  it('sincroniza cidade como visitada ao salvar local marcado como visitado (sem promover quando quero_conhecer)', async () => {
    const testDb = await makeSeededDb();

    await savePlace(
      {
        nome: 'Museu Frida Kahlo',
        lat: 19.3551,
        lon: -99.1625,
        countryIso2: 'MX',
        cityId: 'city-cdmx',
        categoria: 'museu',
        situacao: 'quero_conhecer',
        prioridade: 'alta',
        diasFecha: [],
        links: [],
      },
      testDb,
    );
    expect((await testDb.cities.get('city-cdmx'))?.status).toBe('desejo');

    await savePlace(
      {
        nome: 'Cataratas do Iguaçu',
        lat: -25.6953,
        lon: -54.4367,
        countryIso2: 'BR',
        cityName: 'Foz do Iguaçu',
        categoria: 'parque_natureza',
        situacao: 'visitado',
        prioridade: 'imperdivel',
        diasFecha: [],
        links: [],
      },
      testDb,
    );

    const foz = (await testDb.cities.toArray()).find((c) => c.nome === 'Foz do Iguaçu');
    expect(foz?.status).toBe('visitado');

    // Cidade já 'explorado' (Rio de Janeiro) não é rebaixada para 'visitado'
    await savePlace(
      {
        nome: 'Cristo Redentor',
        lat: -22.9519,
        lon: -43.2105,
        countryIso2: 'BR',
        cityId: 'city-rio',
        categoria: 'monumento',
        situacao: 'visitado',
        prioridade: 'imperdivel',
        diasFecha: [],
        links: [],
      },
      testDb,
    );
    expect((await testDb.cities.get('city-rio'))?.status).toBe('explorado');
  });
});
