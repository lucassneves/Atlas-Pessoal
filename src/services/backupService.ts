import { DateTime } from 'luxon';
import { BRAZIL_STATES, DEFAULT_HOME, UK_NATIONS, buildCountriesCatalog } from '@/data/geoCatalog';
import { db, SCHEMA_VERSION, type AtlasPessoalDB } from '@/db/database';
import type {
  Activity,
  BudgetLine,
  City,
  Country,
  Expense,
  Lodging,
  Memory,
  PackingItem,
  Place,
  PracticalInfo,
  RouteLine,
  Settings,
  Subdivision,
  Task,
  TransportLeg,
  TravelDoc,
  Trip,
  TripDestination,
  Wish,
} from '@/types/models';

export interface BackupTableData {
  countries: Country[];
  subdivisions: Subdivision[];
  cities: City[];
  trips: Trip[];
  tripDestinations: TripDestination[];
  places: Place[];
  activities: Activity[];
  transportLegs: TransportLeg[];
  lodgings: Lodging[];
  travelDocs: TravelDoc[];
  tasks: Task[];
  packingItems: PackingItem[];
  practicalInfos: PracticalInfo[];
  expenses: Expense[];
  budgetLines: BudgetLine[];
  memories: Memory[];
  wishes: Wish[];
  routeLines: RouteLine[];
  settings: Settings[];
}

export interface BackupCounts {
  countries: number;
  subdivisions: number;
  cities: number;
  trips: number;
  tripDestinations: number;
  places: number;
  activities: number;
  transportLegs: number;
  lodgings: number;
  travelDocs: number;
  tasks: number;
  packingItems: number;
  practicalInfos: number;
  expenses: number;
  budgetLines: number;
  memories: number;
  wishes: number;
  routeLines: number;
  settings: number;
}

export interface PlainBackupEnvelope {
  app: 'atlas-pessoal';
  encrypted: false;
  schemaVersion: number;
  exportedAt: string;
  data: BackupTableData;
}

export interface EncryptedBackupEnvelope {
  app: 'atlas-pessoal';
  encrypted: true;
  schemaVersion: number;
  exportedAt: string;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-GCM';
  salt: string;
  iv: string;
  ciphertext: string;
}

const PBKDF2_ITERATIONS = 120000;

function getWebCrypto(): Crypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API (crypto.subtle) não está disponível neste navegador.');
  }
  return globalThis.crypto;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  const cryptoApi = getWebCrypto();
  const encoder = new TextEncoder();
  const passwordBytes = encoder.encode(password);
  const baseKey = await cryptoApi.subtle.importKey('raw', passwordBytes, 'PBKDF2', false, [
    'deriveKey',
  ]);

  return cryptoApi.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}

export async function encryptBackupText(
  plaintext: string,
  password: string,
): Promise<{ salt: string; iv: string; ciphertext: string; iterations: number }> {
  const cryptoApi = getWebCrypto();
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  cryptoApi.getRandomValues(salt);
  cryptoApi.getRandomValues(iv);

  const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS, ['encrypt']);
  const encoded = new TextEncoder().encode(plaintext);
  const encryptedBuf = await cryptoApi.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  return {
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
    iterations: PBKDF2_ITERATIONS,
  };
}

export async function decryptBackupText(
  envelope: EncryptedBackupEnvelope,
  password: string,
): Promise<string> {
  try {
    const cryptoApi = getWebCrypto();
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    const iterations =
      typeof envelope.iterations === 'number' && envelope.iterations > 0
        ? envelope.iterations
        : PBKDF2_ITERATIONS;

    const key = await deriveAesKey(password, salt, iterations, ['decrypt']);
    const decryptedBuf = await cryptoApi.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return new TextDecoder().decode(decryptedBuf);
  } catch {
    throw new Error('Senha incorreta ou arquivo de backup criptografado corrompido.');
  }
}

export function computeBackupCounts(data: BackupTableData): BackupCounts {
  return {
    countries: data.countries.length,
    subdivisions: data.subdivisions.length,
    cities: data.cities.length,
    trips: data.trips.length,
    tripDestinations: data.tripDestinations.length,
    places: data.places.length,
    activities: data.activities.length,
    transportLegs: data.transportLegs.length,
    lodgings: data.lodgings.length,
    travelDocs: data.travelDocs.length,
    tasks: data.tasks.length,
    packingItems: data.packingItems.length,
    practicalInfos: data.practicalInfos.length,
    expenses: data.expenses.length,
    budgetLines: data.budgetLines.length,
    memories: data.memories.length,
    wishes: data.wishes.length,
    routeLines: data.routeLines.length,
    settings: data.settings.length,
  };
}

function asArray<T>(val: unknown): T[] {
  return Array.isArray(val) ? (val as T[]) : [];
}

export function migrateBackupPayload(raw: unknown): {
  data: BackupTableData;
  schemaVersion: number;
  migratedFromVersion?: number;
} {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Arquivo de backup inválido: formato JSON não reconhecido.');
  }

  const obj = raw as Record<string, unknown>;
  const rawVersion =
    typeof obj.schemaVersion === 'number'
      ? obj.schemaVersion
      : typeof obj.version === 'number'
        ? obj.version
        : 0;

  if (rawVersion > SCHEMA_VERSION) {
    throw new Error(
      `Este backup usa o esquema v${rawVersion}, mais recente que a versão suportada (v${SCHEMA_VERSION}).`,
    );
  }

  const sourceObj =
    obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : obj;

  const now = new Date().toISOString();

  const trips = asArray<Trip>(sourceObj.trips).map((t) => ({
    ...t,
    interesses: Array.isArray(t.interesses) ? t.interesses : [],
    caminhada: t.caminhada ?? 'moderada',
    participantes:
      Array.isArray(t.participantes) && t.participantes.length > 0 ? t.participantes : ['Eu'],
  }));

  const places = asArray<Place>(sourceObj.places).map((p) => ({
    ...p,
    diasFecha: Array.isArray(p.diasFecha) ? p.diasFecha : [],
    links: Array.isArray(p.links) ? p.links : [],
  }));

  const memories = asArray<Memory>(sourceObj.memories).map((m) => ({
    ...m,
    tags: Array.isArray(m.tags) ? m.tags : [],
    favorita: Boolean(m.favorita),
  }));

  const rawSettings = asArray<Settings>(sourceObj.settings);
  const normalizedSettings: Settings[] =
    rawSettings.length > 0
      ? rawSettings.map((s) => ({
          ...s,
          id: 'singleton',
          casa: s.casa ?? { ...DEFAULT_HOME },
          moedaBase: s.moedaBase ?? 'BRL',
          tema: s.tema ?? 'auto',
          rateCache: s.rateCache ?? {},
          schemaVersion: SCHEMA_VERSION,
          limiteDiaCargaH: s.limiteDiaCargaH ?? 10,
          raioSugestaoKm: s.raioSugestaoKm ?? 3,
          modoEmViagem: s.modoEmViagem ?? 'auto',
          createdAt: s.createdAt ?? now,
          updatedAt: now,
        }))
      : [];

  const data: BackupTableData = {
    countries: asArray<Country>(sourceObj.countries),
    subdivisions: asArray<Subdivision>(sourceObj.subdivisions),
    cities: asArray<City>(sourceObj.cities),
    trips,
    tripDestinations: asArray<TripDestination>(sourceObj.tripDestinations),
    places,
    activities: asArray<Activity>(sourceObj.activities),
    transportLegs: asArray<TransportLeg>(sourceObj.transportLegs),
    lodgings: asArray<Lodging>(sourceObj.lodgings),
    travelDocs: asArray<TravelDoc>(sourceObj.travelDocs),
    tasks: asArray<Task>(sourceObj.tasks),
    packingItems: asArray<PackingItem>(sourceObj.packingItems),
    practicalInfos: asArray<PracticalInfo>(sourceObj.practicalInfos),
    expenses: asArray<Expense>(sourceObj.expenses),
    budgetLines: asArray<BudgetLine>(sourceObj.budgetLines),
    memories,
    wishes: asArray<Wish>(sourceObj.wishes),
    routeLines: asArray<RouteLine>(sourceObj.routeLines),
    settings: normalizedSettings,
  };

  return {
    data,
    schemaVersion: SCHEMA_VERSION,
    migratedFromVersion: rawVersion < SCHEMA_VERSION ? rawVersion : undefined,
  };
}

export type BackupInspectionResult =
  | {
      status: 'needs_password';
      exportedAt?: string;
      schemaVersion: number;
    }
  | {
      status: 'ready';
      exportedAt?: string;
      schemaVersion: number;
      migratedFromVersion?: number;
      encrypted: boolean;
      counts: BackupCounts;
      data: BackupTableData;
    };

export async function inspectBackupJson(
  rawText: string,
  password?: string,
): Promise<BackupInspectionResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('O arquivo selecionado não contém um JSON válido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Estrutura de backup inválida.');
  }

  const envelope = parsed as {
    encrypted?: boolean;
    exportedAt?: string;
    schemaVersion?: number;
    kdf?: string;
    iterations?: number;
    cipher?: string;
    salt?: string;
    iv?: string;
    ciphertext?: string;
  };

  if (envelope.encrypted === true) {
    if (!password) {
      return {
        status: 'needs_password',
        exportedAt: envelope.exportedAt,
        schemaVersion: envelope.schemaVersion ?? SCHEMA_VERSION,
      };
    }

    if (!envelope.salt || !envelope.iv || !envelope.ciphertext) {
      throw new Error('Backup criptografado incompleto ou corrompido.');
    }

    const decryptedText = await decryptBackupText(
      envelope as EncryptedBackupEnvelope,
      password,
    );
    let decryptedPayload: unknown;
    try {
      decryptedPayload = JSON.parse(decryptedText);
    } catch {
      throw new Error('Conteúdo descriptografado inválido.');
    }

    const migrated = migrateBackupPayload(decryptedPayload);
    return {
      status: 'ready',
      exportedAt: envelope.exportedAt,
      schemaVersion: migrated.schemaVersion,
      migratedFromVersion: migrated.migratedFromVersion,
      encrypted: true,
      counts: computeBackupCounts(migrated.data),
      data: migrated.data,
    };
  }

  const migrated = migrateBackupPayload(parsed);
  return {
    status: 'ready',
    exportedAt: envelope.exportedAt,
    schemaVersion: migrated.schemaVersion,
    migratedFromVersion: migrated.migratedFromVersion,
    encrypted: false,
    counts: computeBackupCounts(migrated.data),
    data: migrated.data,
  };
}

async function readAllTables(database: AtlasPessoalDB): Promise<BackupTableData> {
  const [
    countries,
    subdivisions,
    cities,
    trips,
    tripDestinations,
    places,
    activities,
    transportLegs,
    lodgings,
    travelDocs,
    tasks,
    packingItems,
    practicalInfos,
    expenses,
    budgetLines,
    memories,
    wishes,
    routeLines,
    settings,
  ] = await Promise.all([
    database.countries.toArray(),
    database.subdivisions.toArray(),
    database.cities.toArray(),
    database.trips.toArray(),
    database.tripDestinations.toArray(),
    database.places.toArray(),
    database.activities.toArray(),
    database.transportLegs.toArray(),
    database.lodgings.toArray(),
    database.travelDocs.toArray(),
    database.tasks.toArray(),
    database.packingItems.toArray(),
    database.practicalInfos.toArray(),
    database.expenses.toArray(),
    database.budgetLines.toArray(),
    database.memories.toArray(),
    database.wishes.toArray(),
    database.routeLines.toArray(),
    database.settings.toArray(),
  ]);

  return {
    countries,
    subdivisions,
    cities,
    trips,
    tripDestinations,
    places,
    activities,
    transportLegs,
    lodgings,
    travelDocs,
    tasks,
    packingItems,
    practicalInfos,
    expenses,
    budgetLines,
    memories,
    wishes,
    routeLines,
    settings,
  };
}

export async function exportDatabaseToBackupJson(options?: {
  password?: string;
  database?: AtlasPessoalDB;
}): Promise<{
  json: string;
  filename: string;
  encrypted: boolean;
  sizeBytes: number;
  counts: BackupCounts;
}> {
  const database = options?.database ?? db;
  const cleanPassword = options?.password?.trim() || '';
  const exportedAt = new Date().toISOString();
  const isProtected = cleanPassword.length > 0;

  const currentSettings = await database.settings.get('singleton');
  if (currentSettings) {
    await database.settings.update('singleton', {
      ultimoBackup: exportedAt,
      backupProtegido: isProtected,
      updatedAt: exportedAt,
    });
  }

  const data = await readAllTables(database);
  const counts = computeBackupCounts(data);
  const dateSlug = exportedAt.slice(0, 10);

  const plainEnvelope: PlainBackupEnvelope = {
    app: 'atlas-pessoal',
    encrypted: false,
    schemaVersion: SCHEMA_VERSION,
    exportedAt,
    data,
  };

  let outputJson: string;
  if (isProtected) {
    const cipherPayload = await encryptBackupText(JSON.stringify(plainEnvelope), cleanPassword);
    const encryptedEnvelope: EncryptedBackupEnvelope = {
      app: 'atlas-pessoal',
      encrypted: true,
      schemaVersion: SCHEMA_VERSION,
      exportedAt,
      kdf: 'PBKDF2-SHA256',
      iterations: cipherPayload.iterations,
      cipher: 'AES-GCM',
      salt: cipherPayload.salt,
      iv: cipherPayload.iv,
      ciphertext: cipherPayload.ciphertext,
    };
    outputJson = JSON.stringify(encryptedEnvelope, null, 2);
  } else {
    outputJson = JSON.stringify(plainEnvelope, null, 2);
  }

  const sizeBytes = new TextEncoder().encode(outputJson).length;
  const filename = isProtected
    ? `atlas-pessoal-backup-${dateSlug}-protegido.json`
    : `atlas-pessoal-backup-${dateSlug}.json`;

  return {
    json: outputJson,
    filename,
    encrypted: isProtected,
    sizeBytes,
    counts,
  };
}

export async function importBackupData(
  data: BackupTableData,
  mode: 'replace' | 'merge',
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.transaction('rw', database.tables, async () => {
    if (mode === 'replace') {
      for (const table of database.tables) {
        await table.clear();
      }
    }

    if (data.countries.length > 0) await database.countries.bulkPut(data.countries);
    if (data.subdivisions.length > 0) await database.subdivisions.bulkPut(data.subdivisions);
    if (data.cities.length > 0) await database.cities.bulkPut(data.cities);
    if (data.trips.length > 0) await database.trips.bulkPut(data.trips);
    if (data.tripDestinations.length > 0) {
      await database.tripDestinations.bulkPut(data.tripDestinations);
    }
    if (data.places.length > 0) await database.places.bulkPut(data.places);
    if (data.activities.length > 0) await database.activities.bulkPut(data.activities);
    if (data.transportLegs.length > 0) await database.transportLegs.bulkPut(data.transportLegs);
    if (data.lodgings.length > 0) await database.lodgings.bulkPut(data.lodgings);
    if (data.travelDocs.length > 0) await database.travelDocs.bulkPut(data.travelDocs);
    if (data.tasks.length > 0) await database.tasks.bulkPut(data.tasks);
    if (data.packingItems.length > 0) await database.packingItems.bulkPut(data.packingItems);
    if (data.practicalInfos.length > 0) await database.practicalInfos.bulkPut(data.practicalInfos);
    if (data.expenses.length > 0) await database.expenses.bulkPut(data.expenses);
    if (data.budgetLines.length > 0) await database.budgetLines.bulkPut(data.budgetLines);
    if (data.memories.length > 0) await database.memories.bulkPut(data.memories);
    if (data.wishes.length > 0) await database.wishes.bulkPut(data.wishes);
    if (data.routeLines.length > 0) await database.routeLines.bulkPut(data.routeLines);

    if (data.settings.length > 0) {
      const incoming = data.settings[0];
      if (mode === 'merge') {
        const existing = await database.settings.get('singleton');
        if (existing) {
          await database.settings.put({
            ...existing,
            ...incoming,
            rateCache: { ...existing.rateCache, ...incoming.rateCache },
            updatedAt: new Date().toISOString(),
          });
        } else {
          await database.settings.put(incoming);
        }
      } else {
        await database.settings.put(incoming);
      }
    }

    // Garantir catálogo base caso um backup antigo venha sem países/settings
    const [countryCount, settingsRow] = await Promise.all([
      database.countries.count(),
      database.settings.get('singleton'),
    ]);
    if (countryCount === 0) {
      const now = new Date().toISOString();
      await database.countries.bulkPut(
        buildCountriesCatalog().map((entry) => ({
          ...entry,
          status: 'nao_visitado',
          createdAt: now,
          updatedAt: now,
        })),
      );
    }
    if (!settingsRow) {
      const now = new Date().toISOString();
      await database.settings.put({
        id: 'singleton',
        casa: { ...DEFAULT_HOME },
        moedaBase: 'BRL',
        tema: 'auto',
        rateCache: {},
        schemaVersion: SCHEMA_VERSION,
        limiteDiaCargaH: 10,
        raioSugestaoKm: 3,
        modoEmViagem: 'auto',
        createdAt: now,
        updatedAt: now,
      });
    }
  });
}

export async function clearAllUserData(database: AtlasPessoalDB = db): Promise<void> {
  const now = new Date().toISOString();

  await database.transaction('rw', database.tables, async () => {
    for (const table of database.tables) {
      await table.clear();
    }

    await database.countries.bulkPut(
      buildCountriesCatalog().map((entry) => ({
        ...entry,
        status: 'nao_visitado',
        createdAt: now,
        updatedAt: now,
      })),
    );

    await database.subdivisions.bulkPut(
      [...BRAZIL_STATES, ...UK_NATIONS].map((s) => ({
        ...s,
        status: 'nao_visitado',
        createdAt: now,
        updatedAt: now,
      })),
    );

    await database.settings.put({
      id: 'singleton',
      casa: { ...DEFAULT_HOME },
      moedaBase: 'BRL',
      tema: 'auto',
      rateCache: {},
      schemaVersion: SCHEMA_VERSION,
      limiteDiaCargaH: 10,
      raioSugestaoKm: 3,
      modoEmViagem: 'auto',
      createdAt: now,
      updatedAt: now,
    });
  });
}

export async function estimateBackupSizeBytes(database: AtlasPessoalDB = db): Promise<number> {
  const data = await readAllTables(database);
  return new TextEncoder().encode(JSON.stringify(data)).length;
}

export function isBackupReminderDue(
  settings?: Settings,
  todayISO = new Date().toISOString().slice(0, 10),
): { due: boolean; daysSince: number | null } {
  if (!settings?.ultimoBackup) {
    return { due: false, daysSince: null };
  }

  const last = DateTime.fromISO(settings.ultimoBackup.slice(0, 10), { zone: 'utc' }).startOf('day');
  const today = DateTime.fromISO(todayISO, { zone: 'utc' }).startOf('day');
  if (!last.isValid || !today.isValid) {
    return { due: false, daysSince: null };
  }

  const daysSince = Math.max(0, Math.round(today.diff(last, 'days').days));
  return {
    due: daysSince > 30,
    daysSince,
  };
}
