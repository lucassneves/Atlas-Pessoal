import { DateTime } from 'luxon';
import { db, type AtlasPessoalDB } from '@/db/database';
import type { ExchangeRateEntry } from '@/types/models';
import { SUPPORTED_CURRENCIES } from '@/utils/currency';

export const EXCHANGE_RATE_API_URL = 'https://open.er-api.com/v6/latest/BRL';

const CORE_CURRENCIES = ['USD', 'EUR', 'GBP'] as const;

export interface ExchangeRateFetchResult {
  rateCache: Record<string, ExchangeRateEntry>;
  updated: boolean;
  fromCache: boolean;
  staleDays?: number;
  error?: string;
}

interface OpenErApiResponse {
  result?: string;
  rates?: Record<string, number>;
}

function computeStaleDays(
  rateCache: Record<string, ExchangeRateEntry>,
  todayISO: string,
): number | undefined {
  const dates = Object.values(rateCache)
    .map((entry) => entry.data)
    .filter((d): d is string => Boolean(d));
  if (dates.length === 0) return undefined;

  const latestDate = dates.sort().at(-1);
  if (!latestDate) return undefined;

  const today = DateTime.fromISO(todayISO).startOf('day');
  const cached = DateTime.fromISO(latestDate).startOf('day');
  if (!today.isValid || !cached.isValid) return undefined;

  const diff = Math.round(today.diff(cached, 'days').days);
  return diff > 0 ? diff : undefined;
}

export async function fetchAndCacheExchangeRates(options?: {
  force?: boolean;
  todayISO?: string;
  database?: AtlasPessoalDB;
  fetchImpl?: typeof fetch;
}): Promise<ExchangeRateFetchResult> {
  const database = options?.database ?? db;
  const force = Boolean(options?.force);
  const todayISO =
    options?.todayISO ?? DateTime.local().toISODate() ?? new Date().toISOString().slice(0, 10);
  const fetchImpl = options?.fetchImpl ?? globalThis.fetch;

  const settings = await database.settings.get('singleton');
  const existingCache = settings?.rateCache ?? {};

  const isTodayCached = CORE_CURRENCIES.every(
    (code) => existingCache[code]?.data === todayISO && (existingCache[code]?.taxaBRL ?? 0) > 0,
  );

  if (!force && isTodayCached) {
    return {
      rateCache: existingCache,
      updated: false,
      fromCache: true,
    };
  }

  if (typeof fetchImpl !== 'function') {
    return {
      rateCache: existingCache,
      updated: false,
      fromCache: true,
      staleDays: computeStaleDays(existingCache, todayISO),
      error: 'Fetch indisponível neste ambiente.',
    };
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 6000) : null;

  try {
    const response = await fetchImpl(EXCHANGE_RATE_API_URL, {
      signal: controller?.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const payload = (await response.json()) as OpenErApiResponse;
    if (payload.result !== 'success' || !payload.rates) {
      throw new Error('Resposta de câmbio inválida.');
    }

    const parsedRates: Record<string, ExchangeRateEntry> = {};
    for (const currency of SUPPORTED_CURRENCIES) {
      if (currency.code === 'BRL') continue;
      const rateFromBRL = payload.rates[currency.code];
      if (typeof rateFromBRL === 'number' && Number.isFinite(rateFromBRL) && rateFromBRL > 0) {
        parsedRates[currency.code] = {
          taxaBRL: Number((1 / rateFromBRL).toFixed(6)),
          data: todayISO,
          fonte: 'Exchange Rate API',
        };
      }
    }

    let mergedCache: Record<string, ExchangeRateEntry> = {
      ...existingCache,
      ...parsedRates,
    };

    await database.transaction('rw', database.settings, async () => {
      const latest = await database.settings.get('singleton');
      if (!latest) return;
      mergedCache = {
        ...(latest.rateCache ?? {}),
        ...parsedRates,
      };
      await database.settings.update('singleton', {
        rateCache: mergedCache,
        updatedAt: new Date().toISOString(),
      });
    });

    return {
      rateCache: mergedCache,
      updated: true,
      fromCache: false,
    };
  } catch (err) {
    return {
      rateCache: existingCache,
      updated: false,
      fromCache: true,
      staleDays: computeStaleDays(existingCache, todayISO),
      error: err instanceof Error ? err.message : 'Sem conexão para atualizar cotações.',
    };
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
  }
}
