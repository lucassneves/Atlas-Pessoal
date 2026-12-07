import { afterEach, describe, expect, it } from 'vitest';
import { CHECKLIST_TEMPLATES } from '@/config/checklistTemplates';
import {
  applyPackingTemplate,
  applyTaskTemplate,
  copyPackingFromTrip,
  copyTasksFromTrip,
  deletePackingItem,
  deleteTask,
  restorePackingItem,
  restoreTask,
  savePackingItem,
  saveTask,
  togglePackingItem,
  toggleTaskDone,
} from '@/db/checklistActions';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import {
  deletePracticalInfo,
  restorePracticalInfo,
  savePracticalInfo,
} from '@/db/practicalInfoActions';
import { seedTestFixtures } from '@/test/fixtures';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const testDb = createDatabase(`test-chk-${crypto.randomUUID()}`);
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

describe('checklistActions e practicalInfoActions', () => {
  it('suporta CRUD e Undo para tarefas, mala e informações práticas', async () => {
    const testDb = await makeSeededDb();

    const task = await saveTask(
      {
        tripId: 'trip-mexico',
        titulo: 'Reservar museu Frida Kahlo',
        prazo: '2027-02-01',
        prioridade: 'alta',
        feita: false,
      },
      testDb,
    );
    await toggleTaskDone(task.id, true, testDb);
    expect((await testDb.tasks.get(task.id))?.feita).toBe(true);

    const taskSnap = await deleteTask(task.id, testDb);
    expect(await testDb.tasks.get(task.id)).toBeUndefined();
    await restoreTask(taskSnap!, testDb);
    expect((await testDb.tasks.get(task.id))?.titulo).toBe('Reservar museu Frida Kahlo');

    const pack = await savePackingItem(
      {
        tripId: 'trip-mexico',
        nome: 'Protetor solar',
        categoria: 'Higiene e saúde',
        qtd: 2,
        ok: false,
      },
      testDb,
    );
    await togglePackingItem(pack.id, true, testDb);
    expect((await testDb.packingItems.get(pack.id))?.ok).toBe(true);

    const packSnap = await deletePackingItem(pack.id, testDb);
    expect(await testDb.packingItems.get(pack.id)).toBeUndefined();
    await restorePackingItem(packSnap!, testDb);
    expect((await testDb.packingItems.get(pack.id))?.qtd).toBe(2);

    const info = await savePracticalInfo(
      {
        tripId: 'trip-equador-colombia',
        categoria: 'tomada',
        titulo: 'Tomadas no Equador',
        conteudo: 'Tipo A e B, 120 V, 60 Hz.',
        countryIso2: 'EC',
      },
      testDb,
    );
    const infoSnap = await deletePracticalInfo(info.id, testDb);
    expect(await testDb.practicalInfos.get(info.id)).toBeUndefined();
    await restorePracticalInfo(infoSnap!, testDb);
    expect((await testDb.practicalInfos.get(info.id))?.titulo).toBe('Tomadas no Equador');
  });

  it('aplica templates sem menção a mergulho e copia de outra viagem sem duplicar', async () => {
    const testDb = await makeSeededDb();

    for (const tpl of CHECKLIST_TEMPLATES) {
      expect(JSON.stringify(tpl).toLowerCase()).not.toContain('mergulh');
    }

    const addedTasks = await applyTaskTemplate(
      'trip-fim-de-semana',
      'viagem_curta',
      '2026-12-26',
      testDb,
    );
    expect(addedTasks).toBe(2);

    // Reaplicar não duplica
    const addedTasksAgain = await applyTaskTemplate(
      'trip-fim-de-semana',
      'viagem_curta',
      '2026-12-26',
      testDb,
    );
    expect(addedTasksAgain).toBe(0);

    const addedPack = await applyPackingTemplate('trip-fim-de-semana', 'viagem_curta', testDb);
    expect(addedPack).toBeGreaterThan(0);

    const copiedTasks = await copyTasksFromTrip('trip-mexico', 'trip-fim-de-semana', testDb);
    expect(copiedTasks).toBe(2);

    const copiedPack = await copyPackingFromTrip('trip-mexico', 'trip-fim-de-semana', testDb);
    expect(copiedPack).toBe(addedPack);
  });
});
