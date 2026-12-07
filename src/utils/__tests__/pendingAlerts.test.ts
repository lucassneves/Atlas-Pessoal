import { afterEach, describe, expect, it } from 'vitest';
import { saveTransitNights, saveTransportLeg } from '@/db/bookingActions';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import { saveTravelDoc, updateTravelDocStatus } from '@/db/documentActions';
import { seedTestFixtures } from '@/test/fixtures';
import { computePendingAlerts } from '@/utils/pendingAlerts';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const testDb = createDatabase(`test-pending-${crypto.randomUUID()}`);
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

describe('pendingAlerts (Pendências calculadas)', () => {
  it('remove pendência do Dashboard quando documento pendente ou vacina exigida passa para Obtido', async () => {
    const testDb = await makeSeededDb();

    // Remover vacina pessoal do seed temporariamente e deixar uma viagem ativa ao Equador (visaBR exige febre amarela)
    await testDb.travelDocs.delete('doc-febre-amarela');
    await testDb.trips.update('trip-equador-colombia', { status: 'planejamento' });

    const loadAll = async () => ({
      trips: await testDb.trips.toArray(),
      destinations: await testDb.tripDestinations.toArray(),
      cities: await testDb.cities.toArray(),
      countries: await testDb.countries.toArray(),
      docs: await testDb.travelDocs.toArray(),
      tasks: await testDb.tasks.toArray(),
      transportLegs: await testDb.transportLegs.toArray(),
      lodgings: await testDb.lodgings.toArray(),
    });

    let alerts = computePendingAlerts(await loadAll(), '2026-10-01');
    expect(alerts.some((a) => /febre amarela/i.test(a.title))).toBe(true);
    expect(alerts.some((a) => /México: visto eletrônico/i.test(a.title))).toBe(true);

    // Criar e marcar vacina como Obtido + marcar visto eletrônico do México como Obtido
    await saveTravelDoc(
      {
        tipo: 'vacina',
        escopo: 'pessoal',
        situacao: 'obtido',
        descricao: 'Certificado de Febre Amarela',
      },
      testDb,
    );
    await updateTravelDocStatus('doc-mexico-visto', 'obtido', testDb);

    alerts = computePendingAlerts(await loadAll(), '2026-10-01');
    expect(alerts.some((a) => /febre amarela/i.test(a.title))).toBe(false);
    expect(alerts.some((a) => /México: visto eletrônico/i.test(a.title))).toBe(false);
  });

  it('sinaliza tarefa vencida, viagem sem destinos, passaporte < 6 meses e noites descobertas', async () => {
    const testDb = await makeSeededDb();

    await saveTravelDoc(
      {
        tipo: 'passaporte',
        escopo: 'pessoal',
        situacao: 'obtido',
        descricao: 'Passaporte Viajante',
        validade: '2027-01-01',
      },
      testDb,
    );
    await testDb.trips.update('trip-equador-colombia', { status: 'reservada' });
    await testDb.tasks.add({
      id: 'task-overdue',
      tripId: 'trip-equador-colombia',
      titulo: 'Pagar taxa de embarque',
      prazo: '2026-09-20',
      prioridade: 'alta',
      feita: false,
      createdAt: '2026-09-01',
      updatedAt: '2026-09-01',
    });

    const alerts = computePendingAlerts(
      {
        trips: await testDb.trips.toArray(),
        destinations: await testDb.tripDestinations.toArray(),
        cities: await testDb.cities.toArray(),
        countries: await testDb.countries.toArray(),
        docs: await testDb.travelDocs.toArray(),
        tasks: await testDb.tasks.toArray(),
        transportLegs: await testDb.transportLegs.toArray(),
        lodgings: await testDb.lodgings.toArray(),
      },
      '2026-10-01',
    );

    expect(alerts.some((a) => a.kind === 'missing_destinations')).toBe(true);
    expect(alerts.some((a) => a.kind === 'document_validity' && /6 meses/i.test(a.title))).toBe(
      true,
    );
    expect(alerts.some((a) => a.kind === 'task' && a.severity === 'high')).toBe(true);
    expect(alerts.some((a) => a.kind === 'uncovered_nights')).toBe(true);
    expect(alerts.some((a) => a.kind === 'booking_code')).toBe(true);
  });

  it('remove alerta de noites descobertas quando cobertas por trecho noturno ou trânsito manual', async () => {
    const testDb = await makeSeededDb();
    await testDb.trips.update('trip-equador-colombia', { status: 'reservada' });

    await saveTransportLeg(
      {
        tripId: 'trip-equador-colombia',
        tipo: 'onibus',
        companhia: 'Ecuador Hop',
        origem: { nome: 'Baños', tz: 'America/Guayaquil' },
        destino: { nome: 'Cuenca', tz: 'America/Guayaquil' },
        partidaISO: '2026-10-12T22:00:00',
        chegadaISO: '2026-10-13T06:00:00',
        localizador: 'EH123',
        situacao: 'confirmado_pago',
      },
      testDb,
    );
    await saveTransitNights(
      {
        tripId: 'trip-equador-colombia',
        data: '2026-10-13',
        noites: 1,
        meio: 'carro',
        nota: 'Deslocamento noturno',
      },
      testDb,
    );

    const alerts = computePendingAlerts(
      {
        trips: await testDb.trips.toArray(),
        destinations: await testDb.tripDestinations.toArray(),
        cities: await testDb.cities.toArray(),
        countries: await testDb.countries.toArray(),
        docs: await testDb.travelDocs.toArray(),
        tasks: await testDb.tasks.toArray(),
        transportLegs: await testDb.transportLegs.toArray(),
        lodgings: await testDb.lodgings.toArray(),
      },
      '2026-10-01',
    );

    expect(
      alerts.some(
        (a) => a.kind === 'uncovered_nights' && a.tripId === 'trip-equador-colombia',
      ),
    ).toBe(false);
  });
});
