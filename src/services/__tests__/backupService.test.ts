import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, SCHEMA_VERSION, type AtlasPessoalDB } from '@/db/database';
import { seedTestFixtures } from '@/test/fixtures';
import { createTrip } from '@/db/tripActions';
import {
  clearAllUserData,
  exportDatabaseToBackupJson,
  importBackupData,
  inspectBackupJson,
  isBackupReminderDue,
  markBackupCompleted,
  MIN_PBKDF2_ITERATIONS,
  type EncryptedBackupEnvelope,
} from '@/services/backupService';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const testDb = createDatabase(`test-bk-${crypto.randomUUID()}`);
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

describe('backupService (JSON, AES-GCM, Mesclar/Substituir e Migração)', () => {
  it('exporta JSON em claro, apaga dados e restaura em modo replace e merge', async () => {
    const testDb = await makeSeededDb();

    const exported = await exportDatabaseToBackupJson({ database: testDb });
    expect(exported.encrypted).toBe(false);
    expect(exported.counts.trips).toBe(3);
    expect(exported.filename).toContain('.json');

    await clearAllUserData(testDb);
    expect(await testDb.trips.count()).toBe(0);
    expect(await testDb.countries.count()).toBeGreaterThanOrEqual(197);

    // Importar modo replace
    const inspected = await inspectBackupJson(exported.json);
    expect(inspected.status).toBe('ready');
    if (inspected.status === 'ready') {
      await importBackupData(inspected.data, 'replace', testDb);
    }
    expect(await testDb.trips.count()).toBe(3);

    // Criar viagem extra local e importar novamente em modo merge (não perde viagem local)
    const extraTrip = await createTrip(
      {
        nome: 'Patagônia Extra Local',
        status: 'ideia',
        interesses: [],
        caminhada: 'intensa',
        participantes: ['Viajante'],
      },
      testDb,
    );

    if (inspected.status === 'ready') {
      await importBackupData(inspected.data, 'merge', testDb);
    }
    expect(await testDb.trips.get(extraTrip.id)).toBeDefined();
    expect(await testDb.trips.count()).toBe(4);
  });

  it('criptografa com AES-GCM + PBKDF2, bloqueia senha incorreta e restaura com senha correta', async () => {
    const testDb = await makeSeededDb();

    const encrypted = await exportDatabaseToBackupJson({
      password: 'MinhaSenhaForte!2026',
      database: testDb,
    });
    expect(encrypted.encrypted).toBe(true);
    expect(encrypted.json).toContain('"cipher": "AES-GCM"');
    expect(encrypted.json).not.toContain('Equador e Colômbia');

    // Inspeção sem senha retorna needs_password
    const locked = await inspectBackupJson(encrypted.json);
    expect(locked.status).toBe('needs_password');

    // Senha errada falha
    await expect(inspectBackupJson(encrypted.json, 'SenhaErrada')).rejects.toThrow(
      /Senha incorreta/i,
    );

    // Senha correta desbloqueia e restaura após limpeza
    await clearAllUserData(testDb);
    expect(await testDb.trips.count()).toBe(0);

    const unlocked = await inspectBackupJson(encrypted.json, 'MinhaSenhaForte!2026');
    expect(unlocked.status).toBe('ready');
    if (unlocked.status === 'ready') {
      expect(unlocked.encrypted).toBe(true);
      await importBackupData(unlocked.data, 'replace', testDb);
    }

    expect(await testDb.trips.get('trip-equador-colombia')).toBeDefined();
  });

  it('migra backup de versão anterior (v0) corretamente e calcula lembrete de backup (> 30 dias)', async () => {
    const legacyBackup = JSON.stringify({
      schemaVersion: 0,
      trips: [
        {
          id: 'trip-legacy-1',
          nome: 'Viagem Antiga v0',
          status: 'concluida',
          createdAt: '2025-01-01T00:00:00.000Z',
          updatedAt: '2025-01-01T00:00:00.000Z',
        },
      ],
      places: [
        {
          id: 'place-legacy-1',
          nome: 'Praça Antiga',
          lat: -16.6869,
          lon: -49.2648,
          countryIso2: 'BR',
          categoria: 'atracao',
          situacao: 'visitado',
          prioridade: 'opcional',
          createdAt: '2025-01-01T00:00:00.000Z',
          updatedAt: '2025-01-01T00:00:00.000Z',
        },
      ],
    });

    const res = await inspectBackupJson(legacyBackup);
    expect(res.status).toBe('ready');
    if (res.status === 'ready') {
      expect(res.migratedFromVersion).toBe(0);
      expect(res.schemaVersion).toBe(SCHEMA_VERSION);
      expect(res.data.trips[0]?.participantes).toEqual(['Eu']);
      expect(res.data.places[0]?.diasFecha).toEqual([]);
      expect(res.data.memories).toEqual([]);
    }

    const oldSettings = {
      id: 'singleton' as const,
      casa: { lat: -22.9, lon: -43.1, nome: 'Rio' },
      moedaBase: 'BRL',
      tema: 'auto' as const,
      ultimoBackup: '2026-10-01T10:00:00.000Z',
      rateCache: {},
      schemaVersion: 1,
      limiteDiaCargaH: 10,
      raioSugestaoKm: 3,
      modoEmViagem: 'auto' as const,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-10-01T10:00:00.000Z',
    };

    expect(isBackupReminderDue(oldSettings, '2026-12-06')).toEqual({
      due: true,
      daysSince: 66,
    });
    expect(isBackupReminderDue(oldSettings, '2026-10-15')).toEqual({
      due: false,
      daysSince: 14,
    });
  });

  it('rejeita ciphertext, IV ou salt adulterados e limites inválidos de PBKDF2', async () => {
    const testDb = await makeSeededDb();
    const exported = await exportDatabaseToBackupJson({
      password: '  senha com espacos  ',
      iterations: MIN_PBKDF2_ITERATIONS,
      database: testDb,
    });

    // Preserva espaços na senha sem .trim()
    await expect(inspectBackupJson(exported.json, 'senha com espacos')).rejects.toThrow(
      /Senha incorreta/i,
    );
    const unlocked = await inspectBackupJson(exported.json, '  senha com espacos  ');
    expect(unlocked.status).toBe('ready');

    const envelope = JSON.parse(exported.json) as EncryptedBackupEnvelope;

    const flipChar = (b64: string) => {
      const idx = 4;
      const alt = b64[idx] === 'A' ? 'B' : 'A';
      return b64.slice(0, idx) + alt + b64.slice(idx + 1);
    };

    await expect(
      inspectBackupJson(
        JSON.stringify({ ...envelope, ciphertext: flipChar(envelope.ciphertext) }),
        '  senha com espacos  ',
      ),
    ).rejects.toThrow(/Senha incorreta ou falha ao descriptografar/i);

    await expect(
      inspectBackupJson(
        JSON.stringify({ ...envelope, iv: flipChar(envelope.iv) }),
        '  senha com espacos  ',
      ),
    ).rejects.toThrow(/Senha incorreta ou falha ao descriptografar/i);

    await expect(
      inspectBackupJson(
        JSON.stringify({ ...envelope, salt: flipChar(envelope.salt) }),
        '  senha com espacos  ',
      ),
    ).rejects.toThrow(/Senha incorreta ou falha ao descriptografar/i);

    await expect(
      inspectBackupJson(JSON.stringify({ ...envelope, iterations: 1_000_000_000 }), '  senha com espacos  '),
    ).rejects.toThrow(/iterations.*inválidos ou fora do limite/i);

    await expect(
      inspectBackupJson(JSON.stringify({ ...envelope, iterations: 100 }), '  senha com espacos  '),
    ).rejects.toThrow(/iterations.*inválidos ou fora do limite/i);
  });

  it('rejeita payload vazio, versão futura e registros malformados pelo Zod; markBackupCompleted atualiza settings', async () => {
    const testDb = await makeSeededDb();

    await expect(inspectBackupJson('{}')).rejects.toThrow(/não reconhecido/i);
    await expect(inspectBackupJson(JSON.stringify({ schemaVersion: 99, data: {} }))).rejects.toThrow(
      /mais recente/i,
    );
    await expect(
      inspectBackupJson(
        JSON.stringify({
          schemaVersion: SCHEMA_VERSION,
          data: { trips: [{ id: 123 }] },
        }),
      ),
    ).rejects.toThrow(/Backup inválido na tabela "trips"/i);

    const before = await testDb.settings.get('singleton');
    const exported = await exportDatabaseToBackupJson({
      password: 'MinhaSenhaDeTeste123',
      iterations: MIN_PBKDF2_ITERATIONS,
      database: testDb,
    });
    const afterExportOnly = await testDb.settings.get('singleton');
    expect(afterExportOnly?.ultimoBackup).toBe(before?.ultimoBackup);

    await markBackupCompleted(exported.exportedAt, exported.encrypted, testDb);
    const afterConfirm = await testDb.settings.get('singleton');
    expect(afterConfirm?.ultimoBackup).toBe(exported.exportedAt);
    expect(afterConfirm?.backupProtegido).toBe(true);
  });
});
