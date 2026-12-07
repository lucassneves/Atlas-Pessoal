import distance from '@turf/distance';
import { point } from '@turf/helpers';
import type { Activity, City, Place, Trip } from '@/types/models';
import { formatDurationMinutes } from '@/utils/format';
import { evaluateOperatingHours } from '@/utils/operatingHours';

export type ItineraryConflictKind =
  | 'closed_day'
  | 'outside_hours'
  | 'time_overlap'
  | 'tight_transfer'
  | 'overloaded_day'
  | 'undated_activity';

export interface ItineraryConflict {
  id: string;
  kind: ItineraryConflictKind;
  severity: 'high' | 'medium';
  message: string;
  activityId?: string;
  dateISO?: string;
}

export interface NearbyPlaceSuggestion {
  place: Place;
  distanceKm: number;
  anchorTitle: string;
  cityName?: string;
}

export interface ItineraryConflictDetectionResult {
  all: ItineraryConflict[];
  byActivityId: Map<string, ItineraryConflict[]>;
  byDate: Map<string, ItineraryConflict[]>;
}

const IGNORED_ACTIVITY_STATUSES = new Set(['cancelada', 'nao_realizada']);

interface HoursWindow {
  openMin: number;
  closeMin: number;
}

function parseHHmm(value?: string): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function parseHoursWindows(hoursStr?: string): HoursWindow[] {
  if (!hoursStr) return [];
  const regex = /(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/g;
  const windows: HoursWindow[] = [];
  for (const match of hoursStr.matchAll(regex)) {
    const openMin = parseHHmm(match[1]);
    const closeMin = parseHHmm(match[2]);
    if (openMin === null || closeMin === null) continue;
    windows.push({
      openMin,
      closeMin: closeMin <= openMin ? closeMin + 1440 : closeMin,
    });
  }
  return windows;
}

function isWithinAnyWindow(
  startMin: number,
  endMin: number | null,
  windows: HoursWindow[],
): boolean {
  if (windows.length === 0) return true;
  const normalizedEnd =
    endMin !== null ? (endMin < startMin ? endMin + 1440 : endMin) : null;

  return windows.some((w) => {
    const fitsDirect =
      startMin >= w.openMin &&
      startMin < w.closeMin &&
      (normalizedEnd === null || normalizedEnd <= w.closeMin);
    if (fitsDirect) return true;

    // Caso janela vire a meia-noite e atividade seja na madrugada (ex.: 01:00)
    if (w.closeMin > 1440) {
      const shiftedStart = startMin + 1440;
      const shiftedEnd = normalizedEnd !== null ? normalizedEnd + 1440 : null;
      return (
        shiftedStart >= w.openMin &&
        shiftedStart < w.closeMin &&
        (shiftedEnd === null || shiftedEnd <= w.closeMin)
      );
    }
    return false;
  });
}

function getEffectiveDurationMin(act: Activity): number {
  if (typeof act.duracaoMin === 'number' && act.duracaoMin > 0) {
    return act.duracaoMin;
  }
  const startMin = parseHHmm(act.inicio);
  const endMin = parseHHmm(act.fim);
  if (startMin !== null && endMin !== null) {
    return endMin >= startMin ? endMin - startMin : endMin + 1440 - startMin;
  }
  return 60;
}

export function detectItineraryConflicts({
  trip,
  activities,
  places,
  limiteDiaCargaH = 10,
}: {
  trip: Trip;
  activities: Activity[];
  places: Place[];
  limiteDiaCargaH?: number;
}): ItineraryConflictDetectionResult {
  const placeById = new Map<string, Place>();
  for (const p of places) placeById.set(p.id, p);

  const ignoredSet = new Set<string>();
  for (const act of activities) {
    for (const ignoredId of act.alertasIgnorados ?? []) {
      ignoredSet.add(ignoredId);
    }
  }

  const rawConflicts: ItineraryConflict[] = [];
  const activeActivities = activities.filter((a) => !IGNORED_ACTIVITY_STATUSES.has(a.situacao));
  const byDateMap = new Map<string, Activity[]>();

  for (const act of activeActivities) {
    if (!act.data) {
      if (trip.inicio && trip.fim && !trip.dataEmAberto) {
        rawConflicts.push({
          id: `undated_activity:${act.id}`,
          kind: 'undated_activity',
          severity: 'medium',
          message: 'Atividade sem dia definido em uma viagem com período fechado.',
          activityId: act.id,
        });
      }
      continue;
    }

    const list = byDateMap.get(act.data) ?? [];
    list.push(act);
    byDateMap.set(act.data, list);

    const linkedPlace = act.placeId ? placeById.get(act.placeId) : undefined;
    const horario = act.horario ?? linkedPlace?.horario;
    const diasFecha = act.diasFecha?.length ? act.diasFecha : (linkedPlace?.diasFecha ?? []);
    const opEval = evaluateOperatingHours(act.data, horario, diasFecha);

    if (opEval.status === 'closed') {
      rawConflicts.push({
        id: `closed_day:${act.id}:${act.data}`,
        kind: 'closed_day',
        severity: 'high',
        message: opEval.label || 'Local possivelmente fechado nesta data.',
        activityId: act.id,
        dateISO: act.data,
      });
    } else if (opEval.status === 'open' && opEval.hours && act.inicio) {
      const windows = parseHoursWindows(opEval.hours);
      const startMin = parseHHmm(act.inicio);
      const endMin =
        parseHHmm(act.fim) ?? (startMin !== null ? startMin + getEffectiveDurationMin(act) : null);
      if (windows.length > 0 && startMin !== null && !isWithinAnyWindow(startMin, endMin, windows)) {
        rawConflicts.push({
          id: `outside_hours:${act.id}:${act.data}`,
          kind: 'outside_hours',
          severity: 'medium',
          message: `Horário planejado fora do funcionamento (${opEval.hours}).`,
          activityId: act.id,
          dateISO: act.data,
        });
      }
    }
  }

  for (const [dateISO, dayActs] of byDateMap.entries()) {
    const timed = dayActs
      .map((act) => {
        const startMin = parseHHmm(act.inicio);
        if (startMin === null) return null;
        const durationMin = getEffectiveDurationMin(act);
        const rawEnd = parseHHmm(act.fim);
        const endMin =
          rawEnd !== null ? (rawEnd < startMin ? rawEnd + 1440 : rawEnd) : startMin + durationMin;
        return { act, startMin, endMin };
      })
      .filter((item): item is { act: Activity; startMin: number; endMin: number } => item !== null)
      .sort((a, b) => a.startMin - b.startMin);

    let maxEndItem = timed[0];
    for (let i = 1; i < timed.length; i++) {
      const curr = timed[i];
      if (!curr || !maxEndItem) continue;

      if (curr.startMin < maxEndItem.endMin) {
        rawConflicts.push({
          id: `time_overlap:${maxEndItem.act.id}:${curr.act.id}`,
          kind: 'time_overlap',
          severity: 'high',
          message: `Sobreposição de horário com "${maxEndItem.act.titulo}".`,
          activityId: curr.act.id,
          dateISO,
        });
      } else if (
        typeof curr.act.deslocamento?.minutos === 'number' &&
        curr.act.deslocamento.minutos > 0 &&
        curr.startMin - maxEndItem.endMin < curr.act.deslocamento.minutos
      ) {
        const gapMin = curr.startMin - maxEndItem.endMin;
        rawConflicts.push({
          id: `tight_transfer:${maxEndItem.act.id}:${curr.act.id}`,
          kind: 'tight_transfer',
          severity: 'medium',
          message: `Deslocamento de ${curr.act.deslocamento.minutos} min maior que o intervalo (${gapMin} min) após "${maxEndItem.act.titulo}".`,
          activityId: curr.act.id,
          dateISO,
        });
      }

      if (curr.endMin > maxEndItem.endMin) {
        maxEndItem = curr;
      }
    }

    const totalDayMinutes = dayActs.reduce(
      (sum, act) => sum + getEffectiveDurationMin(act) + (act.deslocamento?.minutos ?? 0),
      0,
    );
    const limitMin = Math.max(60, Math.round(limiteDiaCargaH * 60));
    if (totalDayMinutes > limitMin && dayActs[0]) {
      rawConflicts.push({
        id: `overloaded_day:${dateISO}`,
        kind: 'overloaded_day',
        severity: 'medium',
        message: `Dia com carga intensa: ${formatDurationMinutes(totalDayMinutes)} planejadas (limite configurado: ${limiteDiaCargaH} h).`,
        activityId: dayActs[0].id,
        dateISO,
      });
    }
  }

  const all = rawConflicts.filter((c) => !ignoredSet.has(c.id));
  const byActivityId = new Map<string, ItineraryConflict[]>();
  const byDate = new Map<string, ItineraryConflict[]>();

  for (const conflict of all) {
    if (conflict.activityId && conflict.kind !== 'overloaded_day') {
      const list = byActivityId.get(conflict.activityId) ?? [];
      list.push(conflict);
      byActivityId.set(conflict.activityId, list);
    }
    if (conflict.dateISO) {
      const list = byDate.get(conflict.dateISO) ?? [];
      list.push(conflict);
      byDate.set(conflict.dateISO, list);
    }
  }

  return { all, byActivityId, byDate };
}

export function findNearbyPlaceSuggestions({
  dayActivities,
  tripActivities,
  allPlaces,
  cities,
  radiusKm = 3,
}: {
  dayActivities: Activity[];
  tripActivities: Activity[];
  allPlaces: Place[];
  cities: City[];
  radiusKm?: number;
}): NearbyPlaceSuggestion[] {
  const placeById = new Map<string, Place>();
  for (const p of allPlaces) placeById.set(p.id, p);

  const cityById = new Map<string, City>();
  for (const c of cities) cityById.set(c.id, c);

  const anchors: Array<{ title: string; pt: ReturnType<typeof point> }> = [];
  for (const act of dayActivities) {
    if (!act.placeId) continue;
    const p = placeById.get(act.placeId);
    if (p && typeof p.lat === 'number' && typeof p.lon === 'number') {
      anchors.push({ title: p.nome, pt: point([p.lon, p.lat]) });
    }
  }

  const firstAnchor = anchors[0];
  if (!firstAnchor) return [];

  const scheduledPlaceIds = new Set(
    tripActivities.map((a) => a.placeId).filter((id): id is string => Boolean(id)),
  );

  const suggestions: NearbyPlaceSuggestion[] = [];
  for (const place of allPlaces) {
    if (place.isCasa) continue;
    if (scheduledPlaceIds.has(place.id)) continue;
    if (place.situacao !== 'quero_conhecer' && place.situacao !== 'nao_realizada') continue;
    if (typeof place.lat !== 'number' || typeof place.lon !== 'number') continue;

    let bestDist = Infinity;
    let bestAnchorTitle = firstAnchor.title;
    const candidatePt = point([place.lon, place.lat]);

    for (const anchor of anchors) {
      const distKm = distance(anchor.pt, candidatePt, {
        units: 'kilometers',
      });
      if (distKm < bestDist) {
        bestDist = distKm;
        bestAnchorTitle = anchor.title;
      }
    }

    if (bestDist <= radiusKm) {
      suggestions.push({
        place,
        distanceKm: Number(bestDist.toFixed(2)),
        anchorTitle: bestAnchorTitle,
        cityName: place.cityId ? cityById.get(place.cityId)?.nome : undefined,
      });
    }
  }

  return suggestions.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 6);
}
