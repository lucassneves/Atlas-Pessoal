import countries from 'i18n-iso-countries';
import ptLocale from 'i18n-iso-countries/langs/pt.json';
import type { CountryStatus } from '@/types/models';

countries.registerLocale(ptLocale);

export const TOTAL_SOVEREIGN_COUNTRIES = 197;

export const DEFAULT_HOME = {
  lat: -15.7939,
  lon: -47.8828,
  nome: 'Brasília',
} as const;

export type ContinentName =
  | 'África'
  | 'América do Norte e Central'
  | 'América do Sul'
  | 'Ásia'
  | 'Europa'
  | 'Oceania'
  | 'Antártida';

const CONTINENT_BY_ISO2: Record<string, ContinentName> = {};

const GROUPS: Record<ContinentName, string[]> = {
  'América do Sul': [
    'AR', 'BO', 'BR', 'CL', 'CO', 'EC', 'FK', 'GF', 'GY', 'PE', 'PY', 'SR', 'UY', 'VE',
  ],
  'América do Norte e Central': [
    'AG', 'AI', 'AW', 'BB', 'BL', 'BM', 'BQ', 'BS', 'BZ', 'CA', 'CR', 'CU', 'CW', 'DM',
    'DO', 'GD', 'GL', 'GP', 'GT', 'HN', 'HT', 'JM', 'KN', 'KY', 'LC', 'MF', 'MQ', 'MS',
    'MX', 'NI', 'PA', 'PM', 'PR', 'SV', 'SX', 'TC', 'TT', 'US', 'VC', 'VG', 'VI',
  ],
  Europa: [
    'AD', 'AL', 'AT', 'AX', 'BA', 'BE', 'BG', 'BY', 'CH', 'CZ', 'DE', 'DK', 'EE', 'ES',
    'FI', 'FO', 'FR', 'GB', 'GG', 'GI', 'GR', 'HR', 'HU', 'IE', 'IM', 'IS', 'IT', 'JE',
    'LI', 'LT', 'LU', 'LV', 'MC', 'MD', 'ME', 'MK', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO',
    'RS', 'RU', 'SE', 'SI', 'SJ', 'SK', 'SM', 'UA', 'VA', 'XK',
  ],
  África: [
    'AO', 'BF', 'BI', 'BJ', 'BW', 'CD', 'CF', 'CG', 'CI', 'CM', 'CV', 'DJ', 'DZ', 'EG',
    'EH', 'ER', 'ET', 'GA', 'GH', 'GM', 'GN', 'GQ', 'GW', 'IO', 'KE', 'KM', 'LR', 'LS',
    'LY', 'MA', 'MG', 'ML', 'MR', 'MU', 'MW', 'MZ', 'NA', 'NE', 'NG', 'RE', 'RW', 'SC',
    'SD', 'SH', 'SL', 'SN', 'SO', 'SS', 'ST', 'SZ', 'TD', 'TG', 'TN', 'TZ', 'UG', 'YT',
    'ZA', 'ZM', 'ZW',
  ],
  Ásia: [
    'AE', 'AF', 'AM', 'AZ', 'BD', 'BH', 'BN', 'BT', 'CN', 'CY', 'GE', 'HK', 'ID', 'IL',
    'IN', 'IQ', 'IR', 'JO', 'JP', 'KG', 'KH', 'KP', 'KR', 'KW', 'KZ', 'LA', 'LB', 'LK',
    'MM', 'MN', 'MO', 'MV', 'MY', 'NP', 'OM', 'PH', 'PK', 'PS', 'QA', 'SA', 'SG', 'SY',
    'TH', 'TJ', 'TL', 'TM', 'TR', 'TW', 'UZ', 'VN', 'YE',
  ],
  Oceania: [
    'AS', 'AU', 'CC', 'CK', 'CX', 'FJ', 'FM', 'GU', 'KI', 'MH', 'MP', 'NC', 'NF', 'NR',
    'NU', 'NZ', 'PF', 'PG', 'PN', 'PW', 'SB', 'TK', 'TO', 'TV', 'UM', 'VU', 'WF', 'WS',
  ],
  Antártida: ['AQ', 'BV', 'GS', 'HM', 'TF'],
};

for (const [continent, codes] of Object.entries(GROUPS) as [ContinentName, string[]][]) {
  for (const code of codes) {
    CONTINENT_BY_ISO2[code] = continent;
  }
}

const TERRITORIES_ISO2 = new Set<string>([
  'AI', 'AQ', 'AS', 'AW', 'AX', 'BL', 'BM', 'BQ', 'BV', 'CC', 'CK', 'CW', 'CX', 'EH',
  'FK', 'FO', 'GF', 'GG', 'GI', 'GL', 'GP', 'GS', 'GU', 'HK', 'HM', 'IM', 'IO', 'JE',
  'KY', 'MF', 'MO', 'MP', 'MQ', 'MS', 'NC', 'NF', 'NU', 'PF', 'PM', 'PN', 'PR', 'RE',
  'SH', 'SJ', 'SX', 'TC', 'TF', 'TK', 'UM', 'VG', 'VI', 'WF', 'YT',
]);

// Ajustes pontuais para pt-BR mais natural sobre a lista pt padrão
const PT_BR_OVERRIDES: Record<string, string> = {
  AM: 'Armênia',
  BH: 'Bahrein',
  BD: 'Bangladesh',
  CZ: 'Tchéquia',
  EE: 'Estônia',
  IR: 'Irã',
  LV: 'Letônia',
  MK: 'Macedônia do Norte',
  PL: 'Polônia',
  RO: 'Romênia',
  SI: 'Eslovênia',
  TW: 'Taiwan',
  VN: 'Vietnã',
};

const displayNamesPtBr =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames !== 'undefined'
    ? new Intl.DisplayNames(['pt-BR'], { type: 'region' })
    : null;

export interface GeoCountrySeed {
  iso2: string;
  nome: string;
  continente: ContinentName;
  regiao: string;
  isTerritorio: boolean;
}

export function buildCountriesCatalog(): GeoCountrySeed[] {
  const namesMap = countries.getNames('pt', { select: 'official' });
  const entries: GeoCountrySeed[] = [];

  for (const [rawIso2, fallbackName] of Object.entries(namesMap)) {
    const iso2 = rawIso2.toUpperCase();
    const continente = CONTINENT_BY_ISO2[iso2];
    if (!continente) continue;

    let nome = PT_BR_OVERRIDES[iso2];
    if (!nome && displayNamesPtBr) {
      const intlName = displayNamesPtBr.of(iso2);
      if (intlName && intlName !== iso2) {
        nome = intlName;
      }
    }
    const rawFallback = Array.isArray(fallbackName) ? fallbackName[0] : fallbackName;
    const resolvedNome: string = nome || rawFallback || iso2;

    entries.push({
      iso2,
      nome: resolvedNome,
      continente,
      regiao: continente,
      isTerritorio: TERRITORIES_ISO2.has(iso2),
    });
  }

  // Garantir presença de Kosovo (XK) para fechar o catálogo de 197 estados soberanos
  if (!entries.some((c) => c.iso2 === 'XK')) {
    entries.push({
      iso2: 'XK',
      nome: 'Kosovo',
      continente: 'Europa',
      regiao: 'Europa',
      isTerritorio: false,
    });
  }

  return entries.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

export interface SubdivisionSeed {
  id: string;
  countryIso2: string;
  nome: string;
  tipo: 'estado' | 'nacao';
  status: CountryStatus;
}

export const BRAZIL_STATES: SubdivisionSeed[] = [
  { id: 'BR-AC', countryIso2: 'BR', nome: 'Acre', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-AL', countryIso2: 'BR', nome: 'Alagoas', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-AP', countryIso2: 'BR', nome: 'Amapá', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-AM', countryIso2: 'BR', nome: 'Amazonas', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-BA', countryIso2: 'BR', nome: 'Bahia', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-CE', countryIso2: 'BR', nome: 'Ceará', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-DF', countryIso2: 'BR', nome: 'Distrito Federal', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-ES', countryIso2: 'BR', nome: 'Espírito Santo', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-GO', countryIso2: 'BR', nome: 'Goiás', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-MA', countryIso2: 'BR', nome: 'Maranhão', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-MT', countryIso2: 'BR', nome: 'Mato Grosso', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-MS', countryIso2: 'BR', nome: 'Mato Grosso do Sul', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-MG', countryIso2: 'BR', nome: 'Minas Gerais', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-PA', countryIso2: 'BR', nome: 'Pará', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-PB', countryIso2: 'BR', nome: 'Paraíba', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-PR', countryIso2: 'BR', nome: 'Paraná', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-PE', countryIso2: 'BR', nome: 'Pernambuco', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-PI', countryIso2: 'BR', nome: 'Piauí', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-RJ', countryIso2: 'BR', nome: 'Rio de Janeiro', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-RN', countryIso2: 'BR', nome: 'Rio Grande do Norte', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-RS', countryIso2: 'BR', nome: 'Rio Grande do Sul', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-RO', countryIso2: 'BR', nome: 'Rondônia', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-RR', countryIso2: 'BR', nome: 'Roraima', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-SC', countryIso2: 'BR', nome: 'Santa Catarina', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-SP', countryIso2: 'BR', nome: 'São Paulo', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-SE', countryIso2: 'BR', nome: 'Sergipe', tipo: 'estado', status: 'nao_visitado' },
  { id: 'BR-TO', countryIso2: 'BR', nome: 'Tocantins', tipo: 'estado', status: 'nao_visitado' },
];

export const UK_NATIONS: SubdivisionSeed[] = [
  { id: 'GB-ENG', countryIso2: 'GB', nome: 'Inglaterra', tipo: 'nacao', status: 'nao_visitado' },
  { id: 'GB-SCT', countryIso2: 'GB', nome: 'Escócia', tipo: 'nacao', status: 'nao_visitado' },
  { id: 'GB-WLS', countryIso2: 'GB', nome: 'País de Gales', tipo: 'nacao', status: 'nao_visitado' },
  { id: 'GB-NIR', countryIso2: 'GB', nome: 'Irlanda do Norte', tipo: 'nacao', status: 'nao_visitado' },
];
