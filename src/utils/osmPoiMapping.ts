import type { PlaceCategory } from '@/types/models';

export interface OsmPoiClassification {
  suggestedCategory: PlaceCategory;
  typeLabel: string;
  priorityBoost: number;
}

export interface OsmTagInput {
  osmKey?: string;
  osmValue?: string;
  category?: string;
  type?: string;
  className?: string;
  subclass?: string;
  rawTags?: Record<string, string>;
}

const DEFAULT_CLASSIFICATION: OsmPoiClassification = {
  suggestedCategory: 'atracao',
  typeLabel: 'Local',
  priorityBoost: 0,
};

const EXACT_TAG_MAP: Record<string, OsmPoiClassification> = {
  'waterway:waterfall': {
    suggestedCategory: 'parque_natureza',
    typeLabel: 'Cachoeira',
    priorityBoost: 38,
  },
  'natural:waterfall': {
    suggestedCategory: 'parque_natureza',
    typeLabel: 'Cachoeira',
    priorityBoost: 38,
  },
  'boundary:national_park': {
    suggestedCategory: 'parque_natureza',
    typeLabel: 'Parque nacional',
    priorityBoost: 32,
  },
  'leisure:nature_reserve': {
    suggestedCategory: 'parque_natureza',
    typeLabel: 'Reserva natural',
    priorityBoost: 28,
  },
  'leisure:park': {
    suggestedCategory: 'parque_natureza',
    typeLabel: 'Parque',
    priorityBoost: 22,
  },
  'natural:peak': {
    suggestedCategory: 'trilha_aventura',
    typeLabel: 'Pico / montanha',
    priorityBoost: 28,
  },
  'natural:volcano': {
    suggestedCategory: 'trilha_aventura',
    typeLabel: 'Vulcão',
    priorityBoost: 30,
  },
  'natural:cave_entrance': {
    suggestedCategory: 'trilha_aventura',
    typeLabel: 'Caverna / gruta',
    priorityBoost: 26,
  },
  'natural:cliff': {
    suggestedCategory: 'mirante',
    typeLabel: 'Penhasco / cânion',
    priorityBoost: 24,
  },
  'natural:glacier': {
    suggestedCategory: 'parque_natureza',
    typeLabel: 'Geleira',
    priorityBoost: 28,
  },
  'natural:spring': {
    suggestedCategory: 'parque_natureza',
    typeLabel: 'Nascente / termas',
    priorityBoost: 22,
  },
  'natural:beach': {
    suggestedCategory: 'praia',
    typeLabel: 'Praia',
    priorityBoost: 28,
  },
  'tourism:attraction': {
    suggestedCategory: 'atracao',
    typeLabel: 'Atração turística',
    priorityBoost: 30,
  },
  'tourism:viewpoint': {
    suggestedCategory: 'mirante',
    typeLabel: 'Mirante',
    priorityBoost: 30,
  },
  'tourism:museum': {
    suggestedCategory: 'museu',
    typeLabel: 'Museu',
    priorityBoost: 26,
  },
  'tourism:gallery': {
    suggestedCategory: 'museu',
    typeLabel: 'Galeria',
    priorityBoost: 22,
  },
  'tourism:theme_park': {
    suggestedCategory: 'atracao',
    typeLabel: 'Parque temático',
    priorityBoost: 26,
  },
  'tourism:zoo': {
    suggestedCategory: 'atracao',
    typeLabel: 'Zoológico',
    priorityBoost: 24,
  },
  'tourism:aquarium': {
    suggestedCategory: 'atracao',
    typeLabel: 'Aquário',
    priorityBoost: 24,
  },
  'tourism:artwork': {
    suggestedCategory: 'monumento',
    typeLabel: 'Obra de arte',
    priorityBoost: 18,
  },
  'tourism:hotel': {
    suggestedCategory: 'hospedagem',
    typeLabel: 'Hotel',
    priorityBoost: 12,
  },
  'tourism:hostel': {
    suggestedCategory: 'hospedagem',
    typeLabel: 'Hostel',
    priorityBoost: 12,
  },
  'tourism:guest_house': {
    suggestedCategory: 'hospedagem',
    typeLabel: 'Pousada',
    priorityBoost: 12,
  },
  'tourism:resort': {
    suggestedCategory: 'hospedagem',
    typeLabel: 'Resort',
    priorityBoost: 12,
  },
  'tourism:camp_site': {
    suggestedCategory: 'hospedagem',
    typeLabel: 'Camping',
    priorityBoost: 12,
  },
  'historic:monument': {
    suggestedCategory: 'monumento',
    typeLabel: 'Monumento',
    priorityBoost: 26,
  },
  'historic:memorial': {
    suggestedCategory: 'monumento',
    typeLabel: 'Memorial',
    priorityBoost: 24,
  },
  'historic:castle': {
    suggestedCategory: 'edificio_historico',
    typeLabel: 'Castelo',
    priorityBoost: 28,
  },
  'historic:palace': {
    suggestedCategory: 'edificio_historico',
    typeLabel: 'Palácio',
    priorityBoost: 26,
  },
  'historic:ruins': {
    suggestedCategory: 'edificio_historico',
    typeLabel: 'Ruínas históricas',
    priorityBoost: 26,
  },
  'historic:archaeological_site': {
    suggestedCategory: 'edificio_historico',
    typeLabel: 'Sítio arqueológico',
    priorityBoost: 28,
  },
  'amenity:restaurant': {
    suggestedCategory: 'restaurante',
    typeLabel: 'Restaurante',
    priorityBoost: 14,
  },
  'amenity:cafe': {
    suggestedCategory: 'cafe_bar',
    typeLabel: 'Café',
    priorityBoost: 14,
  },
  'amenity:bar': {
    suggestedCategory: 'cafe_bar',
    typeLabel: 'Bar',
    priorityBoost: 12,
  },
  'amenity:pub': {
    suggestedCategory: 'cafe_bar',
    typeLabel: 'Pub',
    priorityBoost: 12,
  },
  'amenity:marketplace': {
    suggestedCategory: 'compras',
    typeLabel: 'Mercado',
    priorityBoost: 16,
  },
  'amenity:nightclub': {
    suggestedCategory: 'vida_noturna',
    typeLabel: 'Casa noturna',
    priorityBoost: 12,
  },
  'amenity:theatre': {
    suggestedCategory: 'vida_noturna',
    typeLabel: 'Teatro',
    priorityBoost: 18,
  },
  'amenity:cinema': {
    suggestedCategory: 'vida_noturna',
    typeLabel: 'Cinema',
    priorityBoost: 12,
  },
  'aeroway:aerodrome': {
    suggestedCategory: 'transporte',
    typeLabel: 'Aeroporto',
    priorityBoost: 4,
  },
  'aeroway:terminal': {
    suggestedCategory: 'transporte',
    typeLabel: 'Terminal aéreo',
    priorityBoost: 4,
  },
  'railway:station': {
    suggestedCategory: 'transporte',
    typeLabel: 'Estação de trem',
    priorityBoost: 6,
  },
  'amenity:bus_station': {
    suggestedCategory: 'transporte',
    typeLabel: 'Rodoviária',
    priorityBoost: 4,
  },
  'highway:bus_stop': {
    suggestedCategory: 'transporte',
    typeLabel: 'Ponto de ônibus',
    priorityBoost: -18,
  },
};

const TAG_KEY_PRIORITY_ORDER = [
  'waterway',
  'tourism',
  'natural',
  'historic',
  'boundary',
  'leisure',
  'amenity',
  'shop',
  'aeroway',
  'railway',
  'place',
  'highway',
] as const;

function classifyPair(key: string, value: string): OsmPoiClassification | null {
  const k = key.trim().toLowerCase();
  const v = value.trim().toLowerCase();
  if (!k || !v) return null;

  const exact = EXACT_TAG_MAP[`${k}:${v}`];
  if (exact) return exact;

  if (k === 'shop') {
    return { suggestedCategory: 'compras', typeLabel: 'Loja / compras', priorityBoost: 12 };
  }
  if (k === 'tourism') {
    return { suggestedCategory: 'atracao', typeLabel: 'Ponto turístico', priorityBoost: 22 };
  }
  if (k === 'historic') {
    return { suggestedCategory: 'edificio_historico', typeLabel: 'Local histórico', priorityBoost: 22 };
  }
  if (k === 'natural') {
    return { suggestedCategory: 'parque_natureza', typeLabel: 'Área natural', priorityBoost: 20 };
  }
  if (k === 'place') {
    return {
      suggestedCategory: 'outro',
      typeLabel: v === 'city' || v === 'town' ? 'Cidade' : 'Localidade',
      priorityBoost: 14,
    };
  }
  if (k === 'highway') {
    return { suggestedCategory: 'transporte', typeLabel: 'Via / rodovia', priorityBoost: -20 };
  }
  if (k === 'aeroway') {
    return { suggestedCategory: 'transporte', typeLabel: 'Aeroporto', priorityBoost: 4 };
  }
  return null;
}

export function classifyOsmTags(input: OsmTagInput): OsmPoiClassification {
  if (input.rawTags) {
    for (const key of TAG_KEY_PRIORITY_ORDER) {
      const val = input.rawTags[key];
      if (val) {
        const hit = classifyPair(key, val);
        if (hit) return hit;
      }
    }
  }

  const pairs: Array<[string | undefined, string | undefined]> = [
    [input.category, input.type],
    [input.osmKey, input.osmValue],
    [input.className, input.subclass],
  ];

  for (const [k, v] of pairs) {
    if (k && v) {
      const hit = classifyPair(k, v);
      if (hit) return hit;
    }
  }

  return DEFAULT_CLASSIFICATION;
}

export function normalizeSearchTerm(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
