import { DateTime } from 'luxon';
import type { ExchangeRateEntry, Money } from '@/types/models';

export const SUPPORTED_CURRENCIES: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'BRL', label: 'BRL — Real brasileiro' },
  { code: 'USD', label: 'USD — Dólar americano' },
  { code: 'EUR', label: 'EUR — Euro' },
  { code: 'GBP', label: 'GBP — Libra esterlina' },
  { code: 'COP', label: 'COP — Peso colombiano' },
  { code: 'PEN', label: 'PEN — Sol peruano' },
  { code: 'MXN', label: 'MXN — Peso mexicano' },
  { code: 'CLP', label: 'CLP — Peso chileno' },
  { code: 'ARS', label: 'ARS — Peso argentino' },
  { code: 'UYU', label: 'UYU — Peso uruguaio' },
  { code: 'CAD', label: 'CAD — Dólar canadense' },
  { code: 'CHF', label: 'CHF — Franco suíço' },
  { code: 'JPY', label: 'JPY — Iene japonês' },
  { code: 'AUD', label: 'AUD — Dólar australiano' },
];

export interface CurrencyConversionResult {
  valorBRL: number;
  semTaxa?: boolean;
  taxa?: {
    valor: number;
    data: string;
    fonte: string;
  };
}

/**
 * Converte um valor monetário para BRL usando cotação manual (se informada)
 * ou o cache de cotações persistido em Settings.
 */
export function convertMoneyToBRL(
  money: Money,
  rateCache?: Record<string, ExchangeRateEntry>,
  manualRate?: number,
  manualDate = DateTime.local().toISODate() ?? new Date().toISOString().slice(0, 10),
): CurrencyConversionResult {
  const safeVal = Number.isFinite(money.valor) ? money.valor : 0;

  if (money.moeda === 'BRL') {
    return { valorBRL: Number(safeVal.toFixed(2)) };
  }

  if (typeof manualRate === 'number' && Number.isFinite(manualRate) && manualRate > 0) {
    return {
      valorBRL: Number((safeVal * manualRate).toFixed(2)),
      taxa: {
        valor: Number(manualRate.toFixed(6)),
        data: manualDate,
        fonte: 'Cotação manual',
      },
    };
  }

  const cached = rateCache?.[money.moeda];
  if (cached && cached.taxaBRL > 0) {
    return {
      valorBRL: Number((safeVal * cached.taxaBRL).toFixed(2)),
      taxa: {
        valor: cached.taxaBRL,
        data: cached.data,
        fonte: cached.fonte,
      },
    };
  }

  return { valorBRL: Number(safeVal.toFixed(2)), semTaxa: true };
}

/**
 * Converte um montante em BRL para outra moeda usando a última taxa em cache.
 */
export function convertBRLToCurrency(
  valorBRL: number,
  targetCurrency: string,
  rateCache?: Record<string, ExchangeRateEntry>,
): number | null {
  if (!Number.isFinite(valorBRL)) return null;
  if (!targetCurrency || targetCurrency === 'BRL') {
    return Number(valorBRL.toFixed(2));
  }
  const entry = rateCache?.[targetCurrency];
  if (!entry || entry.taxaBRL <= 0) return null;
  return Number((valorBRL / entry.taxaBRL).toFixed(2));
}
