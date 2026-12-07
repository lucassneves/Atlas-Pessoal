export type CountryStatus = 'nao_visitado' | 'desejo' | 'visitado' | 'explorado';

export type TripStatus =
  | 'ideia'
  | 'planejamento'
  | 'reservada'
  | 'andamento'
  | 'concluida'
  | 'cancelada';

export type ActivityStatus =
  | 'planejada'
  | 'reservada'
  | 'realizada'
  | 'cancelada'
  | 'nao_realizada';

export type PlaceStatus =
  | 'quero_conhecer'
  | 'planejada'
  | 'reservada'
  | 'visitado'
  | 'cancelada'
  | 'nao_realizada';

export type PlacePriority = 'opcional' | 'alta' | 'imperdivel';

export type PlaceCategory =
  | 'parque_natureza'
  | 'trilha_aventura'
  | 'praia'
  | 'mirante'
  | 'museu'
  | 'monumento'
  | 'edificio_historico'
  | 'atracao'
  | 'restaurante'
  | 'cafe_bar'
  | 'compras'
  | 'hospedagem'
  | 'transporte'
  | 'vida_noturna'
  | 'outro';

export type PinIconKey =
  | 'trees'
  | 'mountain'
  | 'waves'
  | 'binoculars'
  | 'landmark'
  | 'castle'
  | 'building'
  | 'sparkles'
  | 'utensils'
  | 'coffee'
  | 'shopping'
  | 'bed'
  | 'transport'
  | 'music'
  | 'pin'
  | 'star'
  | 'heart'
  | 'camera'
  | 'flag'
  | 'compass'
  | 'ticket';

export type DiaSemana = 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab' | 'dom';

export type ThemePreference = 'auto' | 'claro' | 'escuro';

export type TravelDocType =
  | 'passaporte'
  | 'visto'
  | 'autorizacao_eletronica'
  | 'seguro_viagem'
  | 'vacina'
  | 'pid'
  | 'comprovante_financeiro'
  | 'requisito_imigracao'
  | 'certificacao_mergulho'
  | 'passagem'
  | 'ingresso'
  | 'aluguel_carro'
  | 'emergencia'
  | 'outro';

export type TravelDocStatus = 'pendente' | 'em_andamento' | 'obtido' | 'vencido';

export type TransportType = 'voo' | 'onibus' | 'trem' | 'carro' | 'barco' | 'outro';

export type BookingStatus = 'reservada' | 'confirmado_pago' | 'cancelada';

export interface Money {
  valor: number;
  moeda: string;
}

export interface OperatingHours {
  geral?: string;
  porDia?: Partial<Record<DiaSemana, string>>;
}

export interface VisaRule {
  countryIso2: string;
  semVisto: boolean;
  soComRG?: boolean;
  requisitos: string[];
  permanenciaDias?: number;
  fonte?: string;
  conferidoEm?: string;
  observacoes?: string;
}

export interface Country {
  iso2: string;
  nome: string;
  regiao: string;
  continente: string;
  isTerritorio: boolean;
  status: CountryStatus;
  visaBR?: VisaRule;
  createdAt: string;
  updatedAt: string;
}

export interface Subdivision {
  id: string;
  countryIso2: string;
  nome: string;
  tipo: 'estado' | 'nacao';
  status: CountryStatus;
  createdAt: string;
  updatedAt: string;
}

export interface City {
  id: string;
  countryIso2: string;
  subdivisionId?: string;
  nome: string;
  tipo: string;
  status: CountryStatus;
  lat?: number;
  lon?: number;
  descricao?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransitNight {
  data: string; // YYYY-MM-DD (noite em trânsito, ex.: 2026-10-14 = noite de 14 para 15)
  meio: TransportType;
  nota?: string;
}

export interface Trip {
  id: string;
  nome: string;
  status: TripStatus;
  inicio?: string;
  fim?: string;
  dataEmAberto?: string;
  interesses: string[];
  caminhada: 'leve' | 'moderada' | 'intensa';
  participantes: string[];
  orcamento?: Money;
  moedaLocal?: string;
  objetivos?: string;
  notas?: string;
  noitesEmTransito?: TransitNight[];
  avaliacaoEstrelas?: number;
  avaliacaoTexto?: string;
  lugaresPreferidosIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TripDestination {
  id: string;
  tripId: string;
  cityId: string;
  ordem: number;
  inicio?: string;
  fim?: string;
  noites?: number;
  nota?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Place {
  id: string;
  nome: string;
  lat: number;
  lon: number;
  cityId?: string;
  countryIso2: string;
  categoria: PlaceCategory;
  situacao: PlaceStatus;
  prioridade: PlacePriority;
  tripId?: string;
  activityId?: string;
  custo?: Money;
  horario?: OperatingHours;
  diasFecha: DiaSemana[];
  fechaFeriados?: boolean;
  boaParaChuva?: boolean;
  observacoes?: string;
  links: string[];
  pinColor?: string;
  pinIcon?: PinIconKey;
  grupo?: string;
  isCasa?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  tripId: string;
  placeId?: string;
  titulo: string;
  categoria: PlaceCategory;
  prioridade: PlacePriority;
  situacao: ActivityStatus;
  cityId?: string;
  data?: string;
  periodo?: 'manha' | 'tarde' | 'noite';
  inicio?: string;
  fim?: string;
  duracaoMin?: number;
  ordem?: number;
  horario?: OperatingHours;
  diasFecha?: DiaSemana[];
  fechaFeriados?: boolean;
  deslocamento?: {
    origem: string;
    meio: string;
    minutos?: number;
    custo?: Money;
  };
  boaParaChuva?: boolean;
  rascunho?: boolean;
  origemSugestaoId?: string;
  alertasIgnorados?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TransportPoint {
  iata?: string;
  nome: string;
  tz: string;
}

export interface TransportScale {
  iata?: string;
  nome: string;
  duracaoMin?: number;
}

export interface TransportLeg {
  id: string;
  tripId: string;
  tipo: TransportType;
  companhia: string;
  numero: string;
  origem: TransportPoint;
  destino: TransportPoint;
  partidaISO: string;
  chegadaISO: string;
  escalas?: TransportScale[];
  localizador?: string;
  situacao: BookingStatus;
  valor?: Money;
  trasladoPartida?: string;
  trasladoChegada?: string;
  observacoes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Lodging {
  id: string;
  tripId: string;
  nome: string;
  tipo?: string;
  cityId?: string;
  checkIn: string;
  checkOut: string;
  endereco?: string;
  lat?: number;
  lon?: number;
  hospedes?: number;
  codigo?: string;
  valor?: Money;
  situacao: BookingStatus;
  comodidades?: string[];
  seguranca?: string;
  pros?: string;
  contras?: string;
  link?: string;
  observacoes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TravelDoc {
  id: string;
  tipo: TravelDocType;
  escopo: 'viagem' | 'pessoal';
  tripId?: string;
  situacao: TravelDocStatus;
  descricao: string;
  paisEmissor?: string;
  ultimos4?: string;
  emissao?: string;
  validade?: string;
  prazoObter?: string;
  prazoAprovacao?: string;
  custo?: Money;
  ondeGuardado?: string;
  link?: string;
  fonteOficial?: string;
  dataConsulta?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  tripId?: string;
  titulo: string;
  prazo?: string;
  prioridade: 'baixa' | 'media' | 'alta';
  feita: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PackingItem {
  id: string;
  tripId: string;
  nome: string;
  categoria?: string;
  qtd?: number;
  ok: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PracticalInfo {
  id: string;
  tripId: string;
  categoria: string;
  titulo: string;
  conteudo: string;
  countryIso2?: string;
  fonte?: string;
  dataConsulta?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Expense {
  id: string;
  tripId?: string;
  cityId?: string;
  descricao: string;
  categoria: string;
  formaPagamento?: string;
  data: string;
  valorOriginal: Money;
  taxa?: {
    valor: number;
    data: string;
    fonte: string;
  };
  valorBRL: number;
  status: 'previsto' | 'a_pagar' | 'pago';
  origemPlaceId?: string;
  origemActivityId?: string;
  origemReservaId?: string;
  origemDocId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetLine {
  id: string;
  tripId: string;
  categoria: string;
  cityId?: string;
  limiteDiario?: number;
  reserva?: number;
  orcado: number;
  createdAt: string;
  updatedAt: string;
}

export interface Memory {
  id: string;
  tripId?: string;
  placeId?: string;
  titulo: string;
  texto: string;
  data: string;
  categoria?: string;
  tags: string[];
  favorita: boolean;
  linkFotos?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Wish {
  id: string;
  countryIso2?: string;
  cityId?: string;
  titulo: string;
  prioridade: 'alta' | 'media' | 'baixa';
  motivo?: string;
  epoca?: string;
  custoEstimado?: Money;
  link?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RouteLine {
  id: string;
  tripId?: string;
  data?: string;
  nome: string;
  cor: string;
  geojson: string;
  distanciaKm: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExchangeRateEntry {
  taxaBRL: number;
  data: string;
  fonte: string;
}

export interface Settings {
  id: 'singleton';
  casa: {
    lat: number;
    lon: number;
    nome: string;
  };
  moedaBase: string;
  tema: ThemePreference;
  ultimoBackup?: string;
  backupProtegido?: boolean;
  rateCache: Record<string, ExchangeRateEntry>;
  schemaVersion: number;
  limiteDiaCargaH: number;
  raioSugestaoKm: number;
  modoEmViagem: 'auto' | 'on' | 'off' | (string & {});
  expenseCategories?: string[];
  paymentMethods?: string[];
  createdAt: string;
  updatedAt: string;
}
