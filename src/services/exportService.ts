import { createEvents, type DateArray, type EventAttributes, type HeaderAttributes } from 'ics';
import { DateTime } from 'luxon';
import { EXPENSE_STATUS_LABELS, type ExpenseStatus } from '@/db/financeActions';
import type {
  Activity,
  City,
  Expense,
  Lodging,
  TransportLeg,
  Trip,
} from '@/types/models';

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildExpensesCsv(
  expenses: Expense[],
  trips: Trip[],
  cities: City[],
): string {
  const tripById = new Map(trips.map((t) => [t.id, t.nome]));
  const cityById = new Map(cities.map((c) => [c.id, c.nome]));

  const header = [
    'Data',
    'Viagem',
    'Cidade',
    'Descrição',
    'Categoria',
    'Situação',
    'Forma de pagamento',
    'Valor original',
    'Moeda',
    'Taxa câmbio',
    'Valor BRL',
  ];

  const sorted = [...expenses].sort((a, b) => a.data.localeCompare(b.data));
  const lines = [header.map(escapeCsvCell).join(',')];

  for (const exp of sorted) {
    const statusLabel = EXPENSE_STATUS_LABELS[exp.status as ExpenseStatus] ?? exp.status;
    const row = [
      exp.data,
      exp.tripId ? tripById.get(exp.tripId) ?? '' : 'Fora de viagem',
      exp.cityId ? cityById.get(exp.cityId) ?? '' : '',
      exp.descricao,
      exp.categoria,
      statusLabel,
      exp.formaPagamento ?? '',
      exp.valorOriginal.valor.toFixed(2),
      exp.valorOriginal.moeda,
      exp.taxa ? exp.taxa.valor.toFixed(4) : '',
      exp.valorBRL.toFixed(2),
    ];
    lines.push(row.map((cell) => escapeCsvCell(String(cell))).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

function toUtcDateArray(iso: string, zone = 'utc'): DateArray | null {
  const dt = DateTime.fromISO(iso, { zone }).toUTC();
  if (!dt.isValid) return null;
  return [dt.year, dt.month, dt.day, dt.hour, dt.minute];
}

function toDateOnlyArray(isoDate: string): DateArray | null {
  const dt = DateTime.fromISO(isoDate.slice(0, 10), { zone: 'utc' });
  if (!dt.isValid) return null;
  return [dt.year, dt.month, dt.day];
}

function toLocalDateTimeArray(dt: DateTime): DateArray {
  return [dt.year, dt.month, dt.day, dt.hour, dt.minute];
}

export function buildTripIcs(
  trip: Trip,
  activities: Activity[],
  transportLegs: TransportLeg[],
  lodgings: Lodging[],
  cities: City[],
): string {
  const cityById = new Map(cities.map((c) => [c.id, c.nome]));
  const events: EventAttributes[] = [];

  // 1. Transportes com fuso horário convertidos para UTC
  for (const leg of transportLegs) {
    if (leg.situacao === 'cancelada') continue;
    const start = toUtcDateArray(leg.partidaISO, leg.origem.tz);
    const end = toUtcDateArray(leg.chegadaISO, leg.destino.tz);
    if (!start || !end) continue;

    const title = `${leg.companhia} ${leg.numero} — ${leg.origem.iata ?? leg.origem.nome} -> ${leg.destino.iata ?? leg.destino.nome}`.trim();
    const descParts = [
      `Origem: ${leg.origem.nome} (${leg.origem.tz})`,
      `Destino: ${leg.destino.nome} (${leg.destino.tz})`,
      leg.localizador ? `Localizador: ${leg.localizador}` : '',
    ].filter(Boolean);

    events.push({
      uid: `${leg.id}@atlaspessoal.local`,
      start,
      startInputType: 'utc',
      startOutputType: 'utc',
      end,
      endInputType: 'utc',
      endOutputType: 'utc',
      title,
      description: descParts.join('\n'),
    });
  }

  // 2. Hospedagens (Check-in e Check-out)
  for (const lodging of lodgings) {
    if (lodging.situacao === 'cancelada') continue;
    const cityName = lodging.cityId ? cityById.get(lodging.cityId) : undefined;
    const checkInDate = toDateOnlyArray(lodging.checkIn);
    const checkOutDate = toDateOnlyArray(lodging.checkOut);
    if (!checkInDate || !checkOutDate) continue;

    const location = lodging.endereco || cityName || undefined;

    events.push({
      uid: `${lodging.id}-checkin@atlaspessoal.local`,
      start: checkInDate,
      duration: { days: 1 },
      title: `Check-in · ${lodging.nome}`,
      location,
      description: lodging.codigo ? `Reserva: ${lodging.codigo}` : undefined,
    });

    events.push({
      uid: `${lodging.id}-checkout@atlaspessoal.local`,
      start: checkOutDate,
      duration: { days: 1 },
      title: `Check-out · ${lodging.nome}`,
      location,
    });
  }

  // 3. Atividades com data definida
  for (const act of activities) {
    if (!act.data || act.situacao === 'cancelada') continue;
    const cityName = act.cityId ? cityById.get(act.cityId) : undefined;

    if (act.inicio) {
      const startDt = DateTime.fromISO(`${act.data}T${act.inicio}`);
      if (!startDt.isValid) continue;
      const rawEndDt = act.fim
        ? DateTime.fromISO(`${act.data}T${act.fim}`)
        : startDt.plus({ minutes: act.duracaoMin ?? 60 });
      const endDt = rawEndDt.isValid && rawEndDt > startDt ? rawEndDt : startDt.plus({ hours: 1 });

      events.push({
        uid: `${act.id}@atlaspessoal.local`,
        start: toLocalDateTimeArray(startDt),
        startInputType: 'local',
        startOutputType: 'local',
        end: toLocalDateTimeArray(endDt),
        endInputType: 'local',
        endOutputType: 'local',
        title: act.titulo,
        location: cityName,
      });
    } else {
      const dateOnly = toDateOnlyArray(act.data);
      if (!dateOnly) continue;
      events.push({
        uid: `${act.id}@atlaspessoal.local`,
        start: dateOnly,
        duration: { days: 1 },
        title: act.titulo,
        location: cityName,
      });
    }
  }

  const headerAttributes: HeaderAttributes = {
    productId: '-//Atlas Pessoal//Planejador de Viagens//PT-BR',
    method: 'PUBLISH',
    calName: trip.nome,
  };

  if (events.length === 0) {
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'CALSCALE:GREGORIAN',
      `PRODID:${headerAttributes.productId}`,
      'METHOD:PUBLISH',
      `X-WR-CALNAME:${trip.nome.replace(/[\r\n,;\\]/g, ' ')}`,
      'END:VCALENDAR',
    ].join('\r\n');
  }

  const result = createEvents(events, headerAttributes);
  if (result.error || !result.value) {
    throw result.error ?? new Error('Falha ao gerar arquivo iCalendar (.ics).');
  }

  return result.value;
}

export function downloadTextFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
