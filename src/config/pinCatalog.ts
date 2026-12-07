import {
  Bed,
  Binoculars,
  Building2,
  Camera,
  Castle,
  Coffee,
  Compass,
  Flag,
  Heart,
  Landmark,
  MapPin,
  Mountain,
  Music,
  ShoppingBag,
  Sparkles,
  Star,
  Ticket,
  TrainFront,
  Trees,
  Utensils,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import type { PinIconKey, Place, PlaceCategory } from '@/types/models';

export const PLACE_CATEGORY_VALUES = [
  'parque_natureza',
  'trilha_aventura',
  'praia',
  'mirante',
  'museu',
  'monumento',
  'edificio_historico',
  'atracao',
  'restaurante',
  'cafe_bar',
  'compras',
  'hospedagem',
  'transporte',
  'vida_noturna',
  'outro',
] as const satisfies readonly PlaceCategory[];

export const PIN_ICON_VALUES = [
  'trees',
  'mountain',
  'waves',
  'binoculars',
  'landmark',
  'castle',
  'building',
  'sparkles',
  'utensils',
  'coffee',
  'shopping',
  'bed',
  'transport',
  'music',
  'pin',
  'star',
  'heart',
  'camera',
  'flag',
  'compass',
  'ticket',
] as const satisfies readonly PinIconKey[];

export const PIN_ICON_MAP: Record<PinIconKey, { label: string; Icon: LucideIcon }> = {
  trees: { label: 'Natureza', Icon: Trees },
  mountain: { label: 'Montanha / trilha', Icon: Mountain },
  waves: { label: 'Praia / mar', Icon: Waves },
  binoculars: { label: 'Mirante', Icon: Binoculars },
  landmark: { label: 'Museu / cultural', Icon: Landmark },
  castle: { label: 'Monumento', Icon: Castle },
  building: { label: 'Prédio histórico', Icon: Building2 },
  sparkles: { label: 'Atração', Icon: Sparkles },
  utensils: { label: 'Restaurante', Icon: Utensils },
  coffee: { label: 'Café / bar', Icon: Coffee },
  shopping: { label: 'Compras', Icon: ShoppingBag },
  bed: { label: 'Hospedagem', Icon: Bed },
  transport: { label: 'Transporte', Icon: TrainFront },
  music: { label: 'Música / noite', Icon: Music },
  pin: { label: 'Pin clássico', Icon: MapPin },
  star: { label: 'Estrela', Icon: Star },
  heart: { label: 'Favorito', Icon: Heart },
  camera: { label: 'Fotografia', Icon: Camera },
  flag: { label: 'Marco / bandeira', Icon: Flag },
  compass: { label: 'Exploração', Icon: Compass },
  ticket: { label: 'Ingresso / show', Icon: Ticket },
};

export interface CategoryPinDefault {
  label: string;
  color: string;
  icon: PinIconKey;
}

export const CATEGORY_PIN_DEFAULTS: Record<PlaceCategory, CategoryPinDefault> = {
  parque_natureza: { label: 'Parque ou natureza', color: '#2F7D4A', icon: 'trees' },
  trilha_aventura: { label: 'Trilha ou aventura', color: '#4E7A27', icon: 'mountain' },
  praia: { label: 'Praia', color: '#0E86A8', icon: 'waves' },
  mirante: { label: 'Mirante', color: '#1F6F78', icon: 'binoculars' },
  museu: { label: 'Museu', color: '#6B4E8E', icon: 'landmark' },
  monumento: { label: 'Monumento', color: '#8C5A3C', icon: 'castle' },
  edificio_historico: { label: 'Edifício histórico', color: '#A2673B', icon: 'building' },
  atracao: { label: 'Atração', color: '#9E333E', icon: 'sparkles' },
  restaurante: { label: 'Restaurante', color: '#C85A28', icon: 'utensils' },
  cafe_bar: { label: 'Café ou bar', color: '#9A5B25', icon: 'coffee' },
  compras: { label: 'Compras', color: '#B83B6F', icon: 'shopping' },
  hospedagem: { label: 'Hospedagem', color: '#3D5A80', icon: 'bed' },
  transporte: { label: 'Transporte / estação', color: '#35606B', icon: 'transport' },
  vida_noturna: { label: 'Vida noturna / evento', color: '#7C3F82', icon: 'music' },
  outro: { label: 'Outro', color: '#5C6773', icon: 'pin' },
};

export const PIN_COLOR_PALETTE: ReadonlyArray<{ hex: string; name: string }> = [
  { hex: '#9E333E', name: 'Borgonha' },
  { hex: '#1F6F78', name: 'Petróleo' },
  { hex: '#2F7D4A', name: 'Verde floresta' },
  { hex: '#4E7A27', name: 'Verde trilha' },
  { hex: '#0E86A8', name: 'Azul mar' },
  { hex: '#3D5A80', name: 'Azul ardósia' },
  { hex: '#6B4E8E', name: 'Roxo museu' },
  { hex: '#7C3F82', name: 'Violeta noturno' },
  { hex: '#B83B6F', name: 'Framboesa' },
  { hex: '#C85A28', name: 'Terracota' },
  { hex: '#9A5B25', name: 'Âmbar café' },
  { hex: '#5C6773', name: 'Grafite' },
];

export const SUGGESTED_PIN_GROUPS: readonly string[] = [
  'Imperdíveis',
  'Gastronomia',
  'Natureza & Mirantes',
  'Cultura & História',
  'Dia de chuva',
  'Compras & Bairros',
  'Logística',
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function normalizePinColor(color?: string): string | undefined {
  if (!color) return undefined;
  const trimmed = color.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toUpperCase() : undefined;
}

export function getPinImageId(color: string, icon: PinIconKey): string {
  return `atlas-pin-${icon}-${color.replace('#', '').toLowerCase()}`;
}

export function parsePinImageId(id: string): { icon: PinIconKey; color: string } | null {
  const match = /^atlas-pin-([a-z_]+)-([0-9a-fA-F]{6})$/.exec(id);
  if (!match) return null;
  const [, rawIcon, rawHex] = match;
  if (!rawIcon || !rawHex || !(rawIcon in PIN_ICON_MAP)) return null;
  return {
    icon: rawIcon as PinIconKey,
    color: `#${rawHex.toUpperCase()}`,
  };
}

export interface ResolvedPlacePinStyle {
  color: string;
  icon: PinIconKey;
  imageId: string;
  Icon: LucideIcon;
  categoryLabel: string;
  isCustom: boolean;
}

export function resolvePlacePinStyle(
  place: Pick<Place, 'categoria' | 'pinColor' | 'pinIcon'>,
): ResolvedPlacePinStyle {
  const fallback = CATEGORY_PIN_DEFAULTS[place.categoria] ?? CATEGORY_PIN_DEFAULTS.outro;
  const customColor = normalizePinColor(place.pinColor);
  const customIcon = place.pinIcon && place.pinIcon in PIN_ICON_MAP ? place.pinIcon : undefined;
  const color = customColor ?? fallback.color.toUpperCase();
  const icon = customIcon ?? fallback.icon;

  return {
    color,
    icon,
    imageId: getPinImageId(color, icon),
    Icon: PIN_ICON_MAP[icon].Icon,
    categoryLabel: fallback.label,
    isCustom: Boolean(customColor || customIcon),
  };
}
