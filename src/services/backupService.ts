import { DateTime } from 'luxon';
import { z } from 'zod';
import { db, SCHEMA_VERSION, type AtlasPessoalDB } from '@/db/database';
import {
  buildDefaultSettings,
  buildInitialCountries,
  buildInitialSubdivisions,
} from '@/db/seed';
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

export const PBKDF2_ITERATIONS = 600000;
export const MIN_PBKDF2_ITERATIONS = 100000;
export const MAX_PBKDF2_ITERATIONS = 2000000;

const BACKUP_TABLE_KEYS: ReadonlyArray<keyof BackupTableData> = [
  'countries',
  'subdivisions',
  'cities',
  'trips',
  'tripDestinations',
  'places',
  'activities',
  'transportLegs',
  'lodgings',
  'travelDocs',
  'tasks',
  'packingItems',
  'practicalInfos',
  'expenses',
  'budgetLines',
  'memories',
  'wishes',
  'routeLines',
  'settings',
];

const nonEmptyString = z.string().min(1);
const finiteNumber = z.number().finite();

const countryRecordSchema = z
  .object({
    iso2: z.string().min(2),
    nome: nonEmptyString,
    continente: nonEmptyString,
    status: nonEmptyString,
  })
  .passthrough();

const subdivisionRecordSchema = z
  .object({
    id: nonEmptyString,
    countryIso2: nonEmptyString,
    nome: nonEmptyString,
    status: nonEmptyString,
  })
  .passthrough();

const cityRecordSchema = z
  .object({
    id: nonEmptyString,
    countryIso2: nonEmptyString,
    nome: nonEmptyString,
    status: nonEmptyString,
  })
  .passthrough();

const tripRecordSchema = z
  .object({
    id: nonEmptyString,
    nome: nonEmptyString,
    status: nonEmptyString,
    interesses: z.array(z.string()),
    caminhada: z.enum(['leve', 'moderada', 'intensa']),
    participantes: z.array(z.string()),
  })
  .passthrough();

const tripDestinationRecordSchema = z
  .object({
    id: nonEmptyString,
    tripId: nonEmptyString,
    cityId: nonEmptyString,
    ordem: finiteNumber,
  })
  .passthrough();

const placeRecordSchema = z
  .object({
    id: nonEmptyString,
    nome: nonEmptyString,
    lat: finiteNumber.min(-90).max(90),
    lon: finiteNumber.min(-180).max(180),
    countryIso2: nonEmptyString,
    categoria: nonEmptyString,
    situacao: nonEmptyString,
    prioridade: nonEmptyString,
    diasFecha: z.array(z.string()),
    links: z.array(z.string()),
  })
  .passthrough();

const activityRecordSchema = z
  .object({
    id: nonEmptyString,
    tripId: nonEmptyString,
    titulo: nonEmptyString,
    situacao: nonEmptyString,
  })
  .passthrough();

const transportLegRecordSchema = z
  .object({
    id: nonEmptyString,
    tripId: nonEmptyString,
    tipo: nonEmptyString,
    companhia: z.string(),
    numero: z.string(),
    partidaISO: nonEmptyString,
    chegadaISO: nonEmptyString,
  })
  .passthrough();

const lodgingRecordSchema = z
  .object({
    id: nonEmptyString,
    tripId: nonEmptyString,
    nome: nonEmptyString,
    checkIn: nonEmptyString,
    checkOut: nonEmptyString,
  })
  .passthrough();

const travelDocRecordSchema = z
  .object({
    id: nonEmptyString,
    tipo: nonEmptyString,
    escopo: z.enum(['viagem', 'pessoal']),
    situacao: nonEmptyString,
    descricao: nonEmptyString,
  })
  .passthrough();

const taskRecordSchema = z
  .object({
    id: nonEmptyString,
    titulo: nonEmptyString,
    prioridade: z.enum(['baixa', 'media', 'alta']),
    feita: z.boolean(),
  })
  .passthrough();

const packingItemRecordSchema = z
  .object({
    id: nonEmptyString,
    tripId: nonEmptyString,
    nome: nonEmptyString,
    ok: z.boolean(),
  })
  .passthrough();

const practicalInfoRecordSchema = z
  .object({
    id: nonEmptyString,
    tripId: nonEmptyString,
    categoria: z.string(),
    titulo: nonEmptyString,
    conteudo: z.string(),
  })
  .passthrough();

const expenseRecordSchema = z
  .object({
    id: nonEmptyString,
    descricao: nonEmptyString,
    categoria: z.string(),
    data: nonEmptyString,
    valorOriginal: z.object({
      valor: finiteNumber,
      moeda: nonEmptyString,
    }),
    valorBRL: finiteNumber,
    status: z.enum(['previsto', 'a_pagar', 'pago']),
  })
  .passthrough();

const budgetLineRecordSchema = z
  .object({
    id: nonEmptyString,
    tripId: nonEmptyString,
    categoria: nonEmptyString,
    orcado: finiteNumber,
  })
  .passthrough();

const memoryRecordSchema = z
  .object({
    id: nonEmptyString,
    titulo: nonEmptyString,
    texto: z.string(),
    data: nonEmptyString,
    tags: z.array(z.string()),
    favorita: z.boolean(),
  })
  .passthrough();

const wishRecordSchema = z
  .object({
    id: nonEmptyString,
    titulo: nonEmptyString,
    prioridade: z.enum(['alta', 'media', 'baixa']),
  })
  .passthrough();

const routeLineRecordSchema = z
  .object({
    id: nonEmptyString,
    nome: nonEmptyString,
    cor: nonEmptyString,
    geojson: nonEmptyString,
    distanciaKm: finiteNumber,
  })
  .passthrough();

const settingsRecordSchema = z
  .object({
    id: z.literal('singleton'),
    casa: z.object({
      lat: finiteNumber,
      lon: finiteNumber,
      nome: z.string(),
    }),
    moedaBase: nonEmptyString,
    tema: z.enum(['auto', 'claro', 'escuro']),
  })
  .passthrough();

function validateRecords<T>(tableName: string, records: unknown[], schema: z.ZodTypeAny): T[] {
  const validated: T[] = [];
  for (let i = 0; i < records.length; i += 1) {
    const res = schema.safeParse(records[i]);
    if (!res.success) {
      const issue = res.error.issues[0];
      const path = issue?.path?.length ? ` (${issue.path.join('.')})` : '';
      throw new Error(
        `Backup inválido na tabela "${tableName}", registro #${i + 1}${path}: ${issue?.message ?? 'formato incompatível'}.`,
      );
    }
    validated.push(res.data as T);
  }
  return validated;
}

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
  iterations = PBKDF2_ITERATIONS,
): Promise<{ salt: string; iv: string; ciphertext: string; iterations: number }> {
  if (
    !Number.isInteger(iterations) ||
    iterations < MIN_PBKDF2_ITERATIONS ||
    iterations > MAX_PBKDF2_ITERATIONS
  ) {
    throw new Error(
      `Número de iterações PBKDF2 inválido (${iterations}). Esperado entre ${MIN_PBKDF2_ITERATIONS} e ${MAX_PBKDF2_ITERATIONS}.`,
    );
  }

  const cryptoApi = getWebCrypto();
  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  cryptoApi.getRandomValues(salt);
  cryptoApi.getRandomValues(iv);

  const key = await deriveAesKey(password, salt, iterations, ['encrypt']);
  const encoded = new TextEncoder().encode(plaintext);
  const encryptedBuf = await cryptoApi.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  return {
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
    iterations,
  };
}

export async function decryptBackupText(
  envelope: EncryptedBackupEnvelope,
  password: string,
): Promise<string> {
  if (envelope.kdf !== 'PBKDF2-SHA256' || envelope.cipher !== 'AES-GCM') {
    throw new Error('Formato de criptografia do backup não suportado.');
  }

  const iterations = envelope.iterations;
  if (
    typeof iterations !== 'number' ||
    !Number.isInteger(iterations) ||
    iterations < MIN_PBKDF2_ITERATIONS ||
    iterations > MAX_PBKDF2_ITERATIONS
  ) {
    throw new Error('Parâmetros de derivação de chave (iterations) inválidos ou fora do limite.');
  }

  let salt: Uint8Array<ArrayBuffer>;
  let iv: Uint8Array<ArrayBuffer>;
  let ciphertext: Uint8Array<ArrayBuffer>;
  try {
    salt = base64ToBytes(envelope.salt);
    iv = base64ToBytes(envelope.iv);
    ciphertext = base64ToBytes(envelope.ciphertext);
  } catch {
    throw new Error('Arquivo de backup criptografado corrompido (codificação inválida).');
  }

  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length === 0) {
    throw new Error('Arquivo de backup criptografado corrompido (cabeçalho inválido).');
  }

  try {
    const cryptoApi = getWebCrypto();
    const key = await deriveAesKey(password, salt, iterations, ['decrypt']);
    const decryptedBuf = await cryptoApi.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    return new TextDecoder().decode(decryptedBuf);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'OperationError') {
      throw new Error('Senha incorreta ou arquivo de backup criptografado corrompido.', {
        cause: err,
      });
    }
    throw new Error(
      err instanceof Error && err.message.includes('Web Crypto')
        ? err.message
        : 'Senha incorreta ou falha ao descriptografar o arquivo de backup.',
      { cause: err },
    );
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
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Arquivo de backup inválido: formato JSON não reconhecido.');
  }

  const obj = raw as Record<string, unknown>;
  const rawVersion =
    typeof obj.schemaVersion === 'number'
      ? obj.schemaVersion
      : typeof obj.version === 'number'
        ? obj.version
        : 0;

  if (rawVersion < 0 || !Number.isInteger(rawVersion)) {
    throw new Error('Versão de esquema do backup inválida.');
  }

  if (rawVersion > SCHEMA_VERSION) {
    throw new Error(
      `Este backup usa o esquema v${rawVersion}, mais recente que a versão suportada (v${SCHEMA_VERSION}).`,
    );
  }

  const sourceObj =
    obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
      ? (obj.data as Record<string, unknown>)
      : obj;

  const hasAppTag = obj.app === 'atlas-pessoal';
  const hasAnyTableArray = BACKUP_TABLE_KEYS.some((key) => Array.isArray(sourceObj[key]));
  if (!hasAppTag && !hasAnyTableArray) {
    throw new Error(
      'Arquivo JSON não reconhecido como backup do Atlas Pessoal (nenhuma tabela encontrada).',
    );
  }

  const now = new Date().toISOString();

  const normalizedTrips = asArray<Record<string, unknown>>(sourceObj.trips).map((t) => ({
    ...t,
    interesses: Array.isArray(t.interesses) ? t.interesses : [],
    caminhada: t.caminhada ?? 'moderada',
    participantes:
      Array.isArray(t.participantes) && t.participantes.length > 0 ? t.participantes : ['Eu'],
  }));

  const normalizedPlaces = asArray<Record<string, unknown>>(sourceObj.places).map((p) => ({
    ...p,
    diasFecha: Array.isArray(p.diasFecha) ? p.diasFecha : [],
    links: Array.isArray(p.links) ? p.links : [],
  }));

  const normalizedMemories = asArray<Record<string, unknown>>(sourceObj.memories).map((m) => ({
    ...m,
    tags: Array.isArray(m.tags) ? m.tags : [],
    favorita: Boolean(m.favorita),
  }));

  const rawSettings = asArray<Record<string, unknown>>(sourceObj.settings);
  const baseDefaults = buildDefaultSettings(now);
  const normalizedSettings =
    rawSettings.length > 0
      ? rawSettings.map((s) => ({
          ...baseDefaults,
          ...s,
          id: 'singleton' as const,
          casa: s.casa ?? { ...baseDefaults.casa },
          moedaBase: s.moedaBase ?? baseDefaults.moedaBase,
          tema: s.tema ?? baseDefaults.tema,
          rateCache: s.rateCache ?? {},
          schemaVersion: SCHEMA_VERSION,
          limiteDiaCargaH: s.limiteDiaCargaH ?? baseDefaults.limiteDiaCargaH,
          raioSugestaoKm: s.raioSugestaoKm ?? baseDefaults.raioSugestaoKm,
          modoEmViagem: s.modoEmViagem ?? baseDefaults.modoEmViagem,
          createdAt: (typeof s.createdAt === 'string' ? s.createdAt : undefined) ?? now,
          updatedAt: now,
        }))
      : [];

  const data: BackupTableData = {
    countries: validateRecords<Country>(
      'countries',
      asArray(sourceObj.countries),
      countryRecordSchema,
    ),
    subdivisions: validateRecords<Subdivision>(
      'subdivisions',
      asArray(sourceObj.subdivisions),
      subdivisionRecordSchema,
    ),
    cities: validateRecords<City>('cities', asArray(sourceObj.cities), cityRecordSchema),
    trips: validateRecords<Trip>('trips', normalizedTrips, tripRecordSchema),
    tripDestinations: validateRecords<TripDestination>(
      'tripDestinations',
      asArray(sourceObj.tripDestinations),
      tripDestinationRecordSchema,
    ),
    places: validateRecords<Place>('places', normalizedPlaces, placeRecordSchema),
    activities: validateRecords<Activity>(
      'activities',
      asArray(sourceObj.activities),
      activityRecordSchema,
    ),
    transportLegs: validateRecords<TransportLeg>(
      'transportLegs',
      asArray(sourceObj.transportLegs),
      transportLegRecordSchema,
    ),
    lodgings: validateRecords<Lodging>('lodgings', asArray(sourceObj.lodgings), lodgingRecordSchema),
    travelDocs: validateRecords<TravelDoc>(
      'travelDocs',
      asArray(sourceObj.travelDocs),
      travelDocRecordSchema,
    ),
    tasks: validateRecords<Task>('tasks', asArray(sourceObj.tasks), taskRecordSchema),
    packingItems: validateRecords<PackingItem>(
      'packingItems',
      asArray(sourceObj.packingItems),
      packingItemRecordSchema,
    ),
    practicalInfos: validateRecords<PracticalInfo>(
      'practicalInfos',
      asArray(sourceObj.practicalInfos),
      practicalInfoRecordSchema,
    ),
    expenses: validateRecords<Expense>('expenses', asArray(sourceObj.expenses), expenseRecordSchema),
    budgetLines: validateRecords<BudgetLine>(
      'budgetLines',
      asArray(sourceObj.budgetLines),
      budgetLineRecordSchema,
    ),
    memories: validateRecords<Memory>('memories', normalizedMemories, memoryRecordSchema),
    wishes: validateRecords<Wish>('wishes', asArray(sourceObj.wishes), wishRecordSchema),
    routeLines: validateRecords<RouteLine>(
      'routeLines',
      asArray(sourceObj.routeLines),
      routeLineRecordSchema,
    ),
    settings: validateRecords<Settings>('settings', normalizedSettings, settingsRecordSchema),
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

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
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
    if (typeof envelope.schemaVersion === 'number' && envelope.schemaVersion > SCHEMA_VERSION) {
      throw new Error(
        `Este backup usa o esquema v${envelope.schemaVersion}, mais recente que a versão suportada (v${SCHEMA_VERSION}).`,
      );
    }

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
  return database.transaction('r', database.tables, async () => {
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
  });
}

export async function markBackupCompleted(
  exportedAt: string,
  encrypted: boolean,
  database: AtlasPessoalDB = db,
): Promise<void> {
  const currentSettings = await database.settings.get('singleton');
  if (!currentSettings) return;
  await database.settings.update('singleton', {
    ultimoBackup: exportedAt,
    backupProtegido: encrypted,
    updatedAt: new Date().toISOString(),
  });
}

export async function exportDatabaseToBackupJson(options?: {
  password?: string;
  database?: AtlasPessoalDB;
  iterations?: number;
}): Promise<{
  json: string;
  filename: string;
  encrypted: boolean;
  exportedAt: string;
  sizeBytes: number;
  counts: BackupCounts;
}> {
  const database = options?.database ?? db;
  const rawPassword = options?.password ?? '';
  const exportedAt = new Date().toISOString();
  const isProtected = rawPassword.length > 0;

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
    const cipherPayload = await encryptBackupText(
      JSON.stringify(plainEnvelope),
      rawPassword,
      options?.iterations ?? PBKDF2_ITERATIONS,
    );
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
    exportedAt,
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

    const incoming = data.settings[0];
    if (incoming) {
      if (mode === 'merge') {
        const existing = await database.settings.get('singleton');
        if (existing) {
          await database.settings.put({
            ...incoming,
            ...existing,
            casa: existing.casa ?? incoming.casa,
            moedaBase: existing.moedaBase ?? incoming.moedaBase,
            tema: existing.tema ?? incoming.tema,
            ultimoBackup: existing.ultimoBackup ?? incoming.ultimoBackup,
            rateCache: { ...incoming.rateCache, ...existing.rateCache },
            schemaVersion: SCHEMA_VERSION,
            updatedAt: new Date().toISOString(),
          });
        } else {
          await database.settings.put({ ...incoming, schemaVersion: SCHEMA_VERSION });
        }
      } else {
        await database.settings.put({ ...incoming, schemaVersion: SCHEMA_VERSION });
      }
    }

    // Garantir catálogo base caso um backup antigo venha sem países/settings
    const [countryCount, settingsRow] = await Promise.all([
      database.countries.count(),
      database.settings.get('singleton'),
    ]);
    const now = new Date().toISOString();
    if (countryCount === 0) {
      await database.countries.bulkPut(buildInitialCountries(now));
    }
    if (!settingsRow) {
      await database.settings.put(buildDefaultSettings(now));
    }
  });
}

export async function clearAllUserData(database: AtlasPessoalDB = db): Promise<void> {
  const now = new Date().toISOString();

  await database.transaction('rw', database.tables, async () => {
    for (const table of database.tables) {
      await table.clear();
    }

    await database.countries.bulkPut(buildInitialCountries(now));
    await database.subdivisions.bulkPut(buildInitialSubdivisions(now));
    await database.settings.put(buildDefaultSettings(now));
  });
}

export async function estimateBackupSizeBytes(database: AtlasPessoalDB = db): Promise<number> {
  const data = await readAllTables(database);
  return new TextEncoder().encode(JSON.stringify(data)).length;
}

export function isBackupReminderDue(
  settings?: Settings,
  todayISO = DateTime.local().toISODate() ?? new Date().toISOString().slice(0, 10),
): { due: boolean; daysSince: number | null } {
  if (!settings?.ultimoBackup) {
    return { due: false, daysSince: null };
  }

  const last = DateTime.fromISO(settings.ultimoBackup.slice(0, 10)).startOf('day');
  const today = DateTime.fromISO(todayISO).startOf('day');
  if (!last.isValid || !today.isValid) {
    return { due: false, daysSince: null };
  }

  const daysSince = Math.max(0, Math.round(today.diff(last, 'days').days));
  return {
    due: daysSince >= 30,
    daysSince,
  };
}
