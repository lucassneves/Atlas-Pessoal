import { DateTime } from 'luxon';
import { z } from 'zod';
import { db, type AtlasPessoalDB } from '@/db/database';
import type { BadgeVariant } from '@/components/ui/Badge';
import type {
  Expense,
  Money,
  TravelDoc,
  TravelDocStatus,
  TravelDocType,
  Trip,
} from '@/types/models';
import { convertMoneyToBRL } from '@/utils/currency';
import { formatShortDate } from '@/utils/format';

export const TRAVEL_DOC_TYPE_VALUES = [
  'passaporte',
  'visto',
  'autorizacao_eletronica',
  'seguro_viagem',
  'vacina',
  'pid',
  'comprovante_financeiro',
  'requisito_imigracao',
  'certificacao_mergulho',
  'passagem',
  'ingresso',
  'aluguel_carro',
  'emergencia',
  'outro',
] as const satisfies readonly TravelDocType[];

export const TRAVEL_DOC_TYPE_LABELS: Record<TravelDocType, string> = {
  passaporte: 'Passaporte',
  visto: 'Visto',
  autorizacao_eletronica: 'Autorização eletrônica de viagem (ETA/ESTA/ETIAS)',
  seguro_viagem: 'Seguro viagem',
  vacina: 'Vacina / certificado de saúde',
  pid: 'Permissão Internacional para Dirigir (PID)',
  comprovante_financeiro: 'Comprovante financeiro',
  requisito_imigracao: 'Requisito de imigração',
  certificacao_mergulho: 'Certificação de mergulho',
  passagem: 'Passagem',
  ingresso: 'Ingresso / bilhete',
  aluguel_carro: 'Aluguel de carro',
  emergencia: 'Informações de emergência',
  outro: 'Outro documento',
};

export const TRAVEL_DOC_STATUS_VALUES = [
  'pendente',
  'em_andamento',
  'obtido',
  'vencido',
] as const satisfies readonly TravelDocStatus[];

export const TRAVEL_DOC_STATUS_LABELS: Record<TravelDocStatus, string> = {
  pendente: 'Pendente',
  em_andamento: 'Em andamento',
  obtido: 'Obtido',
  vencido: 'Vencido',
};

export const TRAVEL_DOC_STATUS_BADGE: Record<TravelDocStatus, BadgeVariant> = {
  pendente: 'alert',
  em_andamento: 'planning',
  obtido: 'done',
  vencido: 'alert',
};

export function containsFullDocumentNumber(text?: string): boolean {
  if (!text) return false;
  const scrubbed = text
    .replace(/\b\d{4}[/-]\d{2}[/-]\d{2}\b/g, ' ')
    .replace(/\b\d{2}[/-]\d{2}[/-]\d{4}\b/g, ' ');

  if (/\d(?:[\s.-]?\d){6,}/.test(scrubbed)) {
    return true;
  }
  if (/\b[A-Za-z]{1,3}\d{6,}\b/.test(scrubbed)) {
    return true;
  }
  return false;
}

const PRIVACY_MESSAGE =
  'Por privacidade, não registre números completos de documentos ou senhas aqui (use apenas os 4 últimos caracteres no campo próprio).';

const optionalHttpUrl = z
  .string()
  .trim()
  .optional()
  .refine(
    (val) => !val || /^https?:\/\/.+/i.test(val),
    'Informe uma URL externa iniciando com http:// ou https:// (sem enviar arquivos).',
  );

export const travelDocInputSchema = z
  .object({
    id: z.string().optional(),
    tipo: z.enum(TRAVEL_DOC_TYPE_VALUES),
    escopo: z.enum(['viagem', 'pessoal']),
    tripId: z.string().optional(),
    situacao: z.enum(TRAVEL_DOC_STATUS_VALUES),
    descricao: z
      .string()
      .trim()
      .min(1, 'Informe uma descrição curta para o documento.')
      .refine((v) => !containsFullDocumentNumber(v), PRIVACY_MESSAGE),
    paisEmissor: z.string().trim().max(2).optional(),
    ultimos4: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{0,4}$/, 'Informe no máximo 4 letras ou números.')
      .optional(),
    emissao: z.string().trim().optional(),
    validade: z.string().trim().optional(),
    prazoObter: z.string().trim().optional(),
    prazoAprovacao: z.string().trim().optional(),
    custo: z
      .object({
        valor: z.number().nonnegative(),
        moeda: z.string().trim().min(3).max(3),
      })
      .optional(),
    ondeGuardado: z
      .string()
      .trim()
      .optional()
      .refine((v) => !containsFullDocumentNumber(v), PRIVACY_MESSAGE),
    link: optionalHttpUrl,
    fonteOficial: z.string().trim().optional(),
    dataConsulta: z.string().trim().optional(),
  })
  .refine((data) => data.escopo === 'pessoal' || Boolean(data.tripId?.trim()), {
    message: 'Selecione a viagem vinculada ou marque como documento pessoal.',
    path: ['tripId'],
  });

export type SaveTravelDocInput = z.infer<typeof travelDocInputSchema>;

async function syncDocumentExpense(
  database: AtlasPessoalDB,
  doc: TravelDoc,
  custo?: Money,
  now = new Date().toISOString(),
): Promise<void> {
  // `origemDocId` não é indexado em SCHEMA_VERSION = 1; busca filtrando em memória
  const allExpenses = await database.expenses.toArray();
  const linked = allExpenses.filter((e) => e.origemDocId === doc.id);

  if (!custo || custo.valor <= 0) {
    if (linked.length > 0) {
      const deletableIds = linked.filter((e) => e.status !== 'pago').map((e) => e.id);
      if (deletableIds.length > 0) {
        await database.expenses.bulkDelete(deletableIds);
      }
    }
    return;
  }

  const settings = await database.settings.get('singleton');
  const { valorBRL, taxa } = convertMoneyToBRL(custo, settings?.rateCache);
  const expenseStatus: Expense['status'] = doc.situacao === 'obtido' ? 'pago' : 'previsto';
  const expenseDate = doc.emissao || doc.dataConsulta || now.slice(0, 10);

  const primary = linked[0];
  if (primary) {
    await database.expenses.update(primary.id, {
      tripId: doc.tripId,
      descricao: doc.descricao,
      categoria: 'Documentos',
      data: expenseDate,
      valorOriginal: custo,
      taxa,
      valorBRL,
      status: primary.status === 'pago' ? 'pago' : expenseStatus,
      updatedAt: now,
    });
  } else {
    await database.expenses.add({
      id: `exp-${crypto.randomUUID()}`,
      tripId: doc.tripId,
      descricao: doc.descricao,
      categoria: 'Documentos',
      data: expenseDate,
      valorOriginal: custo,
      taxa,
      valorBRL,
      status: expenseStatus,
      origemDocId: doc.id,
      createdAt: now,
      updatedAt: now,
    });
  }
}

export async function saveTravelDoc(
  rawInput: SaveTravelDocInput,
  database: AtlasPessoalDB = db,
): Promise<TravelDoc> {
  const parsed = travelDocInputSchema.parse(rawInput);
  const now = new Date().toISOString();

  return database.transaction('rw', [database.travelDocs, database.expenses, database.settings], async () => {
    const existing = parsed.id ? await database.travelDocs.get(parsed.id) : undefined;
    const docId = existing?.id ?? `doc-${crypto.randomUUID()}`;
    const cleanCost =
      parsed.custo && parsed.custo.valor > 0
        ? { valor: parsed.custo.valor, moeda: parsed.custo.moeda.toUpperCase() }
        : undefined;

    const record: TravelDoc = {
      id: docId,
      tipo: parsed.tipo,
      escopo: parsed.escopo,
      tripId: parsed.escopo === 'viagem' ? parsed.tripId : undefined,
      situacao: parsed.situacao,
      descricao: parsed.descricao,
      paisEmissor: parsed.paisEmissor ? parsed.paisEmissor.toUpperCase() : undefined,
      ultimos4: parsed.ultimos4 || undefined,
      emissao: parsed.emissao || undefined,
      validade: parsed.validade || undefined,
      prazoObter: parsed.prazoObter || undefined,
      prazoAprovacao: parsed.prazoAprovacao || undefined,
      custo: cleanCost,
      ondeGuardado: parsed.ondeGuardado || undefined,
      link: parsed.link || undefined,
      fonteOficial: parsed.fonteOficial || undefined,
      dataConsulta: parsed.dataConsulta || undefined,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await database.travelDocs.put(record);
    await syncDocumentExpense(database, record, cleanCost, now);
    return record;
  });
}

export async function updateTravelDocStatus(
  id: string,
  situacao: TravelDocStatus,
  database: AtlasPessoalDB = db,
): Promise<void> {
  const existing = await database.travelDocs.get(id);
  if (!existing) return;
  const now = new Date().toISOString();

  await database.transaction('rw', [database.travelDocs, database.expenses], async () => {
    await database.travelDocs.update(id, { situacao, updatedAt: now });
    if (situacao === 'obtido') {
      const linked = (await database.expenses.toArray()).filter((e) => e.origemDocId === id);
      for (const exp of linked) {
        if (exp.status !== 'pago') {
          await database.expenses.update(exp.id, { status: 'pago', updatedAt: now });
        }
      }
    }
  });
}

export interface DeletedTravelDocSnapshot {
  doc: TravelDoc;
  draftExpenses: Expense[];
}

export async function deleteTravelDoc(
  id: string,
  database: AtlasPessoalDB = db,
): Promise<DeletedTravelDocSnapshot | null> {
  const doc = await database.travelDocs.get(id);
  if (!doc) return null;

  const linked = (await database.expenses.toArray()).filter((e) => e.origemDocId === id);
  const draftExpenses = linked.filter((e) => e.status !== 'pago');

  await database.transaction('rw', [database.travelDocs, database.expenses], async () => {
    await database.travelDocs.delete(id);
    if (draftExpenses.length > 0) {
      await database.expenses.bulkDelete(draftExpenses.map((e) => e.id));
    }
  });

  return { doc, draftExpenses };
}

export async function restoreTravelDoc(
  snapshot: DeletedTravelDocSnapshot,
  database: AtlasPessoalDB = db,
): Promise<void> {
  await database.transaction('rw', [database.travelDocs, database.expenses], async () => {
    await database.travelDocs.put(snapshot.doc);
    if (snapshot.draftExpenses.length > 0) {
      await database.expenses.bulkPut(snapshot.draftExpenses);
    }
  });
}

export function parseApprovalLeadDays(text?: string): number | null {
  if (!text) return null;
  const normalized = text.trim().toLowerCase();
  const match = /(\d+(?:[.,]\d+)?)\s*(h|hora|horas|d|dia|dias|semana|semanas|mes|meses|mês)/.exec(
    normalized,
  );
  if (!match) return null;
  const [, rawNum, unit] = match;
  if (!rawNum || !unit) return null;

  const num = Number(rawNum.replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return null;

  if (unit.startsWith('h')) return Math.max(1, Math.ceil(num / 24));
  if (unit.startsWith('semana')) return Math.ceil(num * 7);
  if (unit.startsWith('mês') || unit.startsWith('mes')) return Math.ceil(num * 30);
  return Math.ceil(num);
}

export interface TravelDocAlert {
  code:
    | 'expired'
    | 'expires_before_trip'
    | 'passport_six_months'
    | 'deadline_overdue'
    | 'deadline_soon'
    | 'approval_lead';
  level: 'error' | 'warning';
  message: string;
}

export function evaluateTravelDocAlerts(
  doc: TravelDoc,
  trip?: Pick<Trip, 'nome' | 'inicio' | 'fim'>,
  todayISO = DateTime.now().toISODate() ?? new Date().toISOString().slice(0, 10),
): TravelDocAlert[] {
  const alerts: TravelDocAlert[] = [];
  const today = DateTime.fromISO(todayISO, { zone: 'utc' }).startOf('day');

  const validade = doc.validade
    ? DateTime.fromISO(doc.validade, { zone: 'utc' }).startOf('day')
    : null;

  if (doc.situacao === 'vencido' || (validade?.isValid && validade < today)) {
    alerts.push({
      code: 'expired',
      level: 'error',
      message: doc.validade
        ? `Documento vencido em ${formatShortDate(doc.validade)}.`
        : 'Documento marcado como vencido.',
    });
  } else if (validade?.isValid && trip) {
    const tripEndStr = trip.fim || trip.inicio;
    const tripEnd = tripEndStr ? DateTime.fromISO(tripEndStr, { zone: 'utc' }).startOf('day') : null;
    if (tripEnd?.isValid) {
      if (validade <= tripEnd) {
        alerts.push({
          code: 'expires_before_trip',
          level: 'error',
          message: `Validade (${formatShortDate(doc.validade)}) vence antes ou durante ${trip.nome}.`,
        });
      } else if (doc.tipo === 'passaporte') {
        const minValidPassportDate = tripEnd.plus({ months: 6 });
        if (validade < minValidPassportDate) {
          alerts.push({
            code: 'passport_six_months',
            level: 'warning',
            message: `Passaporte com menos de 6 meses de validade após o retorno de ${trip.nome}.`,
          });
        }
      }
    }
  }

  if (doc.situacao !== 'obtido' && doc.prazoObter) {
    const prazo = DateTime.fromISO(doc.prazoObter, { zone: 'utc' }).startOf('day');
    if (prazo.isValid) {
      const diffDays = Math.round(prazo.diff(today, 'days').days);
      if (diffDays < 0) {
        alerts.push({
          code: 'deadline_overdue',
          level: 'error',
          message: `Prazo para obter (${formatShortDate(doc.prazoObter)}) já venceu.`,
        });
      } else if (diffDays <= 14) {
        alerts.push({
          code: 'deadline_soon',
          level: 'warning',
          message:
            diffDays === 0
              ? 'Prazo para obter vence hoje.'
              : `Prazo para obter em ${diffDays} ${diffDays === 1 ? 'dia' : 'dias'} (${formatShortDate(doc.prazoObter)}).`,
        });
      }
    }
  }

  if (doc.situacao !== 'obtido' && trip?.inicio && doc.prazoAprovacao) {
    const leadDays = parseApprovalLeadDays(doc.prazoAprovacao);
    const tripStart = DateTime.fromISO(trip.inicio, { zone: 'utc' }).startOf('day');
    if (leadDays && tripStart.isValid) {
      const recommendedRequestDate = tripStart.minus({ days: leadDays });
      const diffToRecommended = Math.round(recommendedRequestDate.diff(today, 'days').days);
      if (diffToRecommended <= 7) {
        const recISO = recommendedRequestDate.toISODate() ?? '';
        alerts.push({
          code: 'approval_lead',
          level: diffToRecommended < 0 ? 'error' : 'warning',
          message:
            diffToRecommended < 0
              ? `Solicitação já deveria ter sido feita até ${formatShortDate(recISO)} (aprovação: ${doc.prazoAprovacao}).`
              : `Solicite até ${formatShortDate(recISO)} considerando aprovação estimada (${doc.prazoAprovacao}).`,
        });
      }
    }
  }

  return alerts;
}
