import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import {
  deleteTravelDoc,
  evaluateTravelDocAlerts,
  parseApprovalLeadDays,
  restoreTravelDoc,
  saveTravelDoc,
  updateTravelDocStatus,
} from '@/db/documentActions';
import { seedTestFixtures } from '@/test/fixtures';
import type { TravelDoc, Trip } from '@/types/models';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const testDb = createDatabase(`test-docs-${crypto.randomUUID()}`);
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

describe('documentActions (Privacidade, Despesa vinculada, Undo e Prazos)', () => {
  it('bloqueia números completos de documento e aceita apenas os 4 últimos caracteres', async () => {
    const testDb = await makeSeededDb();

    await expect(
      saveTravelDoc(
        {
          tipo: 'passaporte',
          escopo: 'pessoal',
          situacao: 'obtido',
          descricao: 'Passaporte AB123456',
        },
        testDb,
      ),
    ).rejects.toThrow(/números completos/i);

    await expect(
      saveTravelDoc(
        {
          tipo: 'outro',
          escopo: 'pessoal',
          situacao: 'obtido',
          descricao: 'Documento pessoal',
          ondeGuardado: 'CPF 123.456.789-00 no cofre',
        },
        testDb,
      ),
    ).rejects.toThrow(/números completos/i);

    const saved = await saveTravelDoc(
      {
        tipo: 'passaporte',
        escopo: 'pessoal',
        situacao: 'obtido',
        descricao: 'Passaporte brasileiro válido até 2030-05-10',
        ultimos4: '9876',
        ondeGuardado: 'Gaveta do escritório',
      },
      testDb,
    );

    expect(saved.ultimos4).toBe('9876');
  });

  it('sincroniza Expense prevista -> paga ao atualizar status e suporta Undo na exclusão', async () => {
    const testDb = await makeSeededDb();

    const doc = await saveTravelDoc(
      {
        tipo: 'autorizacao_eletronica',
        escopo: 'viagem',
        tripId: 'trip-mexico',
        situacao: 'pendente',
        descricao: 'Autorização eletrônica do México',
        custo: { valor: 25, moeda: 'USD' },
        emissao: '2026-09-10',
      },
      testDb,
    );

    let linked = (await testDb.expenses.toArray()).filter((e) => e.origemDocId === doc.id);
    expect(linked).toHaveLength(1);
    expect(linked[0]?.status).toBe('previsto');
    expect(linked[0]?.categoria).toBe('Documentos');
    expect(linked[0]?.valorBRL).toBeCloseTo(140.41, 1);

    await updateTravelDocStatus(doc.id, 'obtido', testDb);
    linked = (await testDb.expenses.toArray()).filter((e) => e.origemDocId === doc.id);
    expect(linked[0]?.status).toBe('pago');

    // Agora testamos exclusão + restauração com documento com despesa prevista
    const draftDoc = await saveTravelDoc(
      {
        tipo: 'seguro_viagem',
        escopo: 'viagem',
        tripId: 'trip-mexico',
        situacao: 'pendente',
        descricao: 'Seguro Assist Card',
        custo: { valor: 300, moeda: 'BRL' },
      },
      testDb,
    );

    const snapshot = await deleteTravelDoc(draftDoc.id, testDb);
    expect(snapshot).not.toBeNull();
    expect(await testDb.travelDocs.get(draftDoc.id)).toBeUndefined();
    expect((await testDb.expenses.toArray()).filter((e) => e.origemDocId === draftDoc.id)).toHaveLength(0);

    await restoreTravelDoc(snapshot!, testDb);
    expect(await testDb.travelDocs.get(draftDoc.id)).toBeDefined();
    expect((await testDb.expenses.toArray()).filter((e) => e.origemDocId === draftDoc.id)).toHaveLength(1);
  });

  it('avalia regra dos 6 meses do passaporte, vencimento e prazo de aprovação', () => {
    expect(parseApprovalLeadDays('até 72 h')).toBe(3);
    expect(parseApprovalLeadDays('15 dias úteis')).toBe(15);
    expect(parseApprovalLeadDays('2 semanas')).toBe(14);

    const trip: Pick<Trip, 'nome' | 'inicio' | 'fim'> = {
      nome: 'Europa',
      inicio: '2027-06-01',
      fim: '2027-06-15',
    };

    const passportNearExpiry: TravelDoc = {
      id: 'p-1',
      tipo: 'passaporte',
      escopo: 'pessoal',
      situacao: 'obtido',
      descricao: 'Passaporte brasileiro',
      validade: '2027-10-01', // < 6 meses após 2027-06-15 (precisaria >= 2027-12-15)
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };

    const alerts = evaluateTravelDocAlerts(passportNearExpiry, trip, '2027-01-01');
    expect(alerts.some((a) => a.code === 'passport_six_months')).toBe(true);

    const etaSoon: TravelDoc = {
      id: 'd-2',
      tipo: 'autorizacao_eletronica',
      escopo: 'viagem',
      tripId: 't-1',
      situacao: 'pendente',
      descricao: 'ETIAS',
      prazoAprovacao: '10 dias',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };

    // Viagem inicia 2027-06-01; 10 dias antes = 2027-05-22; hoje = 2027-05-20 (<= 7 dias)
    const leadAlerts = evaluateTravelDocAlerts(etaSoon, trip, '2027-05-20');
    expect(leadAlerts.some((a) => a.code === 'approval_lead')).toBe(true);

    const expiredDoc: TravelDoc = {
      id: 'd-3',
      tipo: 'seguro_viagem',
      escopo: 'pessoal',
      situacao: 'obtido',
      descricao: 'Seguro antigo',
      validade: '2026-12-01',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    const expiredAlerts = evaluateTravelDocAlerts(expiredDoc, undefined, '2026-12-06');
    expect(expiredAlerts.some((a) => a.code === 'expired')).toBe(true);
  });
});
