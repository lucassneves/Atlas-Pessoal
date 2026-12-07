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

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function formatIcsUtc(iso: string, zone = 'utc'): string | null {
  const dt = DateTime.fromISO(iso, { zone }).toUTC();
  if (!dt.isValid) return null;
  return dt.toFormat("yyyyMMdd'T'HHmmss'Z'");
}

function formatIcsDateOnly(isoDate: string): string | null {
  const dt = DateTime.fromISO(isoDate.slice(0, 10), { zone: 'utc' });
  if (!dt.isValid) return null;
  return dt.toFormat('yyyyMMdd');
}

export function buildTripIcs(
  trip: Trip,
  activities: Activity[],
  transportLegs: TransportLeg[],
  lodgings: Lodging[],
  cities: City[],
): string {
  const cityById = new Map(cities.map((c) => [c.id, c.nome]));
  const dtStamp = DateTime.utc().toFormat("yyyyMMdd'T'HHmmss'Z'");
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Atlas Pessoal//Planejador de Viagens//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(trip.nome)}`,
  ];

  // 1. Transportes com fuso horário
  for (const leg of transportLegs) {
    if (leg.situacao === 'cancelada') continue;
    const dtStart = formatIcsUtc(leg.partidaISO, leg.origem.tz);
    const dtEnd = formatIcsUtc(leg.chegadaISO, leg.destino.tz);
    if (!dtStart || !dtEnd) continue;

    const summary = `${leg.companhia} ${leg.numero} — ${leg.origem.iata ?? leg.origem.nome} -> ${leg.destino.iata ?? leg.destino.nome}`.trim();
    const descParts = [
      `Origem: ${leg.origem.nome} (${leg.origem.tz})`,
      `Destino: ${leg.destino.nome} (${leg.destino.tz})`,
      leg.localizador ? `Localizador: ${leg.localizador}` : '',
    ].filter(Boolean);

    lines.push(
      'BEGIN:VEVENT',
      `UID:${leg.id}@atlaspessoal.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
      'END:VEVENT',
    );
  }

  // 2. Hospedagens (Check-in e Check-out)
  for (const lodging of lodgings) {
    if (lodging.situacao === 'cancelada') continue;
    const cityName = lodging.cityId ? cityById.get(lodging.cityId) : undefined;
    const checkInDate = formatIcsDateOnly(lodging.checkIn);
    const checkOutDate = formatIcsDateOnly(lodging.checkOut);
    if (!checkInDate || !checkOutDate) continue;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${lodging.id}-checkin@atlaspessoal.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${checkInDate}`,
      `SUMMARY:${escapeIcsText(`Check-in · ${lodging.nome}`)}`,
      `LOCATION:${escapeIcsText(lodging.endereco || cityName || '')}`,
      lodging.codigo ? `DESCRIPTION:${escapeIcsText(`Reserva: ${lodging.codigo}`)}` : '',
      'END:VEVENT',
    );

    lines.push(
      'BEGIN:VEVENT',
      `UID:${lodging.id}-checkout@atlaspessoal.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${checkOutDate}`,
      `SUMMARY:${escapeIcsText(`Check-out · ${lodging.nome}`)}`,
      `LOCATION:${escapeIcsText(lodging.endereco || cityName || '')}`,
      'END:VEVENT',
    );
  }

  // 3. Atividades com data definida
  for (const act of activities) {
    if (!act.data || act.situacao === 'cancelada') continue;
    const cityName = act.cityId ? cityById.get(act.cityId) : undefined;

    if (act.inicio) {
      const startDt = DateTime.fromISO(`${act.data}T${act.inicio}`);
      if (!startDt.isValid) continue;
      const endDt = act.fim
        ? DateTime.fromISO(`${act.data}T${act.fim}`)
        : startDt.plus({ minutes: act.duracaoMin ?? 60 });

      lines.push(
        'BEGIN:VEVENT',
        `UID:${act.id}@atlaspessoal.local`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART:${startDt.toFormat("yyyyMMdd'T'HHmmss")}`,
        `DTEND:${(endDt.isValid ? endDt : startDt.plus({ hours: 1 })).toFormat("yyyyMMdd'T'HHmmss")}`,
        `SUMMARY:${escapeIcsText(act.titulo)}`,
        cityName ? `LOCATION:${escapeIcsText(cityName)}` : '',
        'END:VEVENT',
      );
    } else {
      const dateOnly = formatIcsDateOnly(act.data);
      if (!dateOnly) continue;
      lines.push(
        'BEGIN:VEVENT',
        `UID:${act.id}@atlaspessoal.local`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART;VALUE=DATE:${dateOnly}`,
        `SUMMARY:${escapeIcsText(act.titulo)}`,
        cityName ? `LOCATION:${escapeIcsText(cityName)}` : '',
        'END:VEVENT',
      );
    }
  }

  lines.push('END:VCALENDAR');
  return lines.filter(Boolean).join('\r\n');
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
