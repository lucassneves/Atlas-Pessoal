import { DateTime } from 'luxon';
import { calculateUncoveredTripNights } from '@/db/bookingActions';
import { evaluateTravelDocAlerts } from '@/db/documentActions';
import type {
  City,
  Country,
  Lodging,
  Task,
  TransportLeg,
  TravelDoc,
  Trip,
  TripDestination,
} from '@/types/models';
import { formatShortDate } from '@/utils/format';

export type PendingAlertSeverity = 'high' | 'medium' | 'info';

export type PendingAlertKind =
  | 'missing_destinations'
  | 'document_status'
  | 'document_validity'
  | 'visa_requirement'
  | 'visa_check'
  | 'task'
  | 'booking_code'
  | 'uncovered_nights';

export interface PendingAlert {
  id: string;
  kind: PendingAlertKind;
  severity: PendingAlertSeverity;
  title: string;
  subtitle: string;
  to: string;
  tripId?: string;
}

export interface PendingAlertsInput {
  trips: Trip[];
  destinations: TripDestination[];
  cities: City[];
  countries: Country[];
  docs: TravelDoc[];
  tasks: Task[];
  transportLegs: TransportLeg[];
  lodgings: Lodging[];
}

const ACTIVE_TRIP_STATUSES = new Set<Trip['status']>([
  'ideia',
  'planejamento',
  'reservada',
  'andamento',
]);

const SEVERITY_RANK: Record<PendingAlertSeverity, number> = {
  high: 0,
  medium: 1,
  info: 2,
};

function vaccineDocCoversRequirement(
  doc: TravelDoc,
  tripId: string,
  countryIso2: string,
  requirementText: string,
): boolean {
  if (doc.tipo !== 'vacina') return false;
  if (doc.tripId === tripId) return true;
  if (doc.paisEmissor && doc.paisEmissor === countryIso2) return true;

  const desc = doc.descricao
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const req = requirementText
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (req.includes('febre amarela')) {
    return desc.includes('febre amarela') || desc.includes('civp') || desc.includes('amarela');
  }
  return desc.includes(req);
}

export function computePendingAlerts(
  input: PendingAlertsInput,
  todayISO = DateTime.now().toISODate() ?? new Date().toISOString().slice(0, 10),
): PendingAlert[] {
  const {
    trips,
    destinations,
    cities,
    countries,
    docs,
    tasks,
    transportLegs,
    lodgings,
  } = input;

  const alerts: PendingAlert[] = [];
  const tripById = new Map(trips.map((t) => [t.id, t]));
  const cityById = new Map(cities.map((c) => [c.id, c]));
  const countryByIso2 = new Map(countries.map((c) => [c.iso2, c]));
  const activeTrips = trips.filter((t) => ACTIVE_TRIP_STATUSES.has(t.status));
  const activeTripIds = new Set(activeTrips.map((t) => t.id));
  const today = DateTime.fromISO(todayISO, { zone: 'utc' }).startOf('day');

  const destCountByTrip = new Map<string, number>();
  const tripCountriesMap = new Map<string, string[]>();
  const tripCountrySets = new Map<string, Set<string>>();

  for (const d of destinations) {
    destCountByTrip.set(d.tripId, (destCountByTrip.get(d.tripId) ?? 0) + 1);
    const iso = cityById.get(d.cityId)?.countryIso2;
    if (iso && iso !== 'BR') {
      let set = tripCountrySets.get(d.tripId);
      if (!set) {
        set = new Set<string>();
        tripCountrySets.set(d.tripId, set);
      }
      set.add(iso);
    }
  }
  for (const [tId, set] of tripCountrySets.entries()) {
    tripCountriesMap.set(tId, Array.from(set));
  }

  // 1. Viagens em planejamento sem destinos
  for (const trip of activeTrips) {
    if (trip.status === 'planejamento' && (destCountByTrip.get(trip.id) ?? 0) === 0) {
      alerts.push({
        id: `missing-dest-${trip.id}`,
        kind: 'missing_destinations',
        severity: 'medium',
        title: 'Adicionar os destinos da viagem',
        subtitle: trip.nome,
        to: `/viagens/${trip.id}/destinos`,
        tripId: trip.id,
      });
    }
  }

  // 2. Documentos não obtidos (pessoais ou de viagens ativas) e alertas de validade/prazo
  for (const doc of docs) {
    if (doc.tripId && !activeTripIds.has(doc.tripId)) {
      continue;
    }

    const linkedTrip = doc.tripId ? tripById.get(doc.tripId) : undefined;
    const baseAlerts = evaluateTravelDocAlerts(doc, linkedTrip, todayISO);
    const hasError = doc.situacao === 'vencido' || baseAlerts.some((a) => a.level === 'error');
    const docRoute = doc.tripId ? `/viagens/${doc.tripId}/documentos` : '/documentos';

    if (doc.situacao !== 'obtido') {
      const leadAlert = baseAlerts[0];
      const statusText =
        doc.situacao === 'vencido'
          ? 'vencido'
          : doc.situacao === 'em_andamento'
            ? 'em andamento'
            : 'ainda não obtido';

      alerts.push({
        id: `doc-${doc.id}`,
        kind: 'document_status',
        severity: hasError ? 'high' : 'medium',
        title: leadAlert ? `${doc.descricao} — ${leadAlert.message}` : `${doc.descricao} — ${statusText}`,
        subtitle: linkedTrip ? linkedTrip.nome : 'Documento pessoal',
        to: docRoute,
        tripId: doc.tripId,
      });
    } else if (baseAlerts[0]) {
      alerts.push({
        id: `doc-val-${doc.id}`,
        kind: 'document_validity',
        severity: hasError ? 'high' : 'medium',
        title: `${doc.descricao} — ${baseAlerts[0].message}`,
        subtitle: linkedTrip ? linkedTrip.nome : 'Documento pessoal',
        to: docRoute,
        tripId: doc.tripId,
      });
    }

    // Passaporte pessoal também é validado contra todas as viagens internacionais ativas
    if (doc.escopo === 'pessoal' && doc.tipo === 'passaporte' && doc.validade) {
      for (const trip of activeTrips) {
        const tripCountries = tripCountriesMap.get(trip.id);
        if (!tripCountries || tripCountries.length === 0) continue;

        const passportAlerts = evaluateTravelDocAlerts(doc, trip, todayISO).filter(
          (a) => a.code === 'expires_before_trip' || a.code === 'passport_six_months',
        );
        for (const alert of passportAlerts) {
          alerts.push({
            id: `doc-passport-${doc.id}-${trip.id}-${alert.code}`,
            kind: 'document_validity',
            severity: alert.level === 'error' ? 'high' : 'medium',
            title: alert.message,
            subtitle: `${doc.descricao} · ${trip.nome}`,
            to: `/viagens/${trip.id}/documentos`,
            tripId: trip.id,
          });
        }
      }
    }
  }

  // 3. Regras de entrada e vistos por país internacional das viagens ativas
  const obtainedVaccines = docs.filter((d) => d.tipo === 'vacina' && d.situacao === 'obtido');

  for (const trip of activeTrips) {
    const tripCountryIso2s = tripCountriesMap.get(trip.id) ?? [];
    const tripDocs = docs.filter((d) => d.tripId === trip.id);

    for (const iso2 of tripCountryIso2s) {
      const country = countryByIso2.get(iso2);
      if (!country) continue;

      const visaRule = country.visaBR;
      if (!visaRule) {
        if (trip.status === 'planejamento' || trip.status === 'reservada') {
          alerts.push({
            id: `visa-check-${trip.id}-${iso2}`,
            kind: 'visa_check',
            severity: 'info',
            title: `Conferir regras de visto/entrada para ${country.nome}`,
            subtitle: trip.nome,
            to: `/viagens/${trip.id}/documentos`,
            tripId: trip.id,
          });
        }
        continue;
      }

      const vaccineReq = visaRule.requisitos.find((req) =>
        /vacina|febre amarela/i.test(req),
      );
      if (vaccineReq) {
        const hasObtainedMatch = obtainedVaccines.some((d) =>
          vaccineDocCoversRequirement(d, trip.id, iso2, vaccineReq),
        );
        const hasTripVaccineDoc = tripDocs.some((d) =>
          vaccineDocCoversRequirement(d, trip.id, iso2, vaccineReq),
        );
        if (!hasObtainedMatch && !hasTripVaccineDoc) {
          alerts.push({
            id: `visa-vaccine-${trip.id}-${iso2}`,
            kind: 'visa_requirement',
            severity: 'high',
            title: `${vaccineReq} exigido para ${country.nome}`,
            subtitle: trip.nome,
            to: `/viagens/${trip.id}/documentos`,
            tripId: trip.id,
          });
        }
      }

      if (!visaRule.semVisto) {
        const hasVisaDocForCountry = docs.some(
          (d) =>
            (d.tripId === trip.id || d.escopo === 'pessoal') &&
            (d.tipo === 'visto' || d.tipo === 'autorizacao_eletronica') &&
            (!d.paisEmissor || d.paisEmissor === iso2) &&
            (d.situacao === 'obtido' || d.tripId === trip.id),
        );
        if (!hasVisaDocForCountry) {
          alerts.push({
            id: `visa-req-${trip.id}-${iso2}`,
            kind: 'visa_requirement',
            severity: 'high',
            title: `Visto ou autorização pendente para ${country.nome}`,
            subtitle: trip.nome,
            to: `/viagens/${trip.id}/documentos`,
            tripId: trip.id,
          });
        }
      }
    }
  }

  // 4. Tarefas pendentes (gerais ou de viagens ativas)
  for (const task of tasks) {
    if (task.feita) continue;
    if (task.tripId && !activeTripIds.has(task.tripId)) continue;

    const trip = task.tripId ? tripById.get(task.tripId) : undefined;
    let severity: PendingAlertSeverity = task.prioridade === 'alta' ? 'medium' : 'info';
    let deadlineNote = '';

    if (task.prazo) {
      const prazoDt = DateTime.fromISO(task.prazo, { zone: 'utc' }).startOf('day');
      if (prazoDt.isValid) {
        const diffDays = Math.round(prazoDt.diff(today, 'days').days);
        if (diffDays < 0) {
          severity = 'high';
          deadlineNote = ` · vencida em ${formatShortDate(task.prazo)}`;
        } else if (diffDays <= 7) {
          severity = severity === 'info' ? 'medium' : severity;
          deadlineNote =
            diffDays === 0 ? ' · vence hoje' : ` · vence em ${formatShortDate(task.prazo)}`;
        } else {
          deadlineNote = ` · prazo ${formatShortDate(task.prazo)}`;
        }
      }
    }

    alerts.push({
      id: `task-${task.id}`,
      kind: 'task',
      severity,
      title: task.titulo,
      subtitle: `${trip ? trip.nome : 'Geral'}${deadlineNote}`,
      to: task.tripId ? `/viagens/${task.tripId}/checklist` : '/checklist',
      tripId: task.tripId,
    });
  }

  // 5. Reservas sem código/localizador (viagens reservadas ou em andamento) e noites descobertas
  for (const trip of activeTrips) {
    if (trip.status === 'reservada' || trip.status === 'andamento') {
      const tripLegs = transportLegs.filter(
        (l) => l.tripId === trip.id && l.situacao !== 'cancelada',
      );
      for (const leg of tripLegs) {
        if (!leg.localizador?.trim()) {
          alerts.push({
            id: `leg-code-${leg.id}`,
            kind: 'booking_code',
            severity: 'medium',
            title: `Informar localizador: ${leg.companhia} ${leg.numero}`.trim(),
            subtitle: trip.nome,
            to: `/viagens/${trip.id}/transporte`,
            tripId: trip.id,
          });
        }
      }

      const tripLodgings = lodgings.filter(
        (l) => l.tripId === trip.id && l.situacao !== 'cancelada',
      );
      for (const lodging of tripLodgings) {
        if (!lodging.codigo?.trim()) {
          alerts.push({
            id: `lodg-code-${lodging.id}`,
            kind: 'booking_code',
            severity: 'medium',
            title: `Informar código da reserva: ${lodging.nome}`,
            subtitle: trip.nome,
            to: `/viagens/${trip.id}/hospedagem`,
            tripId: trip.id,
          });
        }
      }
    }

    if (
      (trip.status === 'planejamento' ||
        trip.status === 'reservada' ||
        trip.status === 'andamento') &&
      trip.inicio &&
      trip.fim
    ) {
      const tripLodgings = lodgings.filter((l) => l.tripId === trip.id);
      const tripLegs = transportLegs.filter((l) => l.tripId === trip.id);
      const uncoveredNights = calculateUncoveredTripNights(trip, tripLodgings, tripLegs);
      if (uncoveredNights.length > 0) {
        alerts.push({
          id: `uncovered-${trip.id}`,
          kind: 'uncovered_nights',
          severity: trip.status === 'planejamento' ? 'info' : 'medium',
          title: `${uncoveredNights.length} ${
            uncoveredNights.length === 1
              ? 'noite sem hospedagem ou trânsito'
              : 'noites sem hospedagem ou trânsito'
          }`,
          subtitle: trip.nome,
          to: `/viagens/${trip.id}/hospedagem`,
          tripId: trip.id,
        });
      }
    }
  }

  return alerts.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
}
