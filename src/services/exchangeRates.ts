import { db, type AtlasPessoalDB } from '@/db/database';
import type { ExchangeRateEntry } from '@/types/models';
import { SUPPORTED_CURRENCIES } from '@/utils/currency';

export const EXCHANGE_RATE_API_URL = 'https://open.er-api.com/v6/latest/BRL';

const CORE_CURRENCIES = ['USD', 'EUR', 'GBP'] as const;

export interface ExchangeRateFetchResult {
  rateCache: Record<string, ExchangeRateEntry>;
  updated: boolean;
  fromCache: boolean;
  error?: string;
}

interface OpenErApiResponse {
  result?: string;
  rates?: Record<string, number>;
}

export async function fetchAndCacheExchangeRates(options?: {
  force?: boolean;
  todayISO?: string;
  database?: AtlasPessoalDB;
  fetchImpl?: typeof fetch;
}): Promise<ExchangeRateFetchResult> {
  const database = options?.database ?? db;
  const force = Boolean(options?.force);
  const todayISO = options?.todayISO ?? new Date().toISOString().slice(0, 10);
  const fetchImpl = options?.fetchImpl ?? globalThis.fetch;

  const settings = await database.settings.get('singleton');
  const existingCache = settings?.rateCache ?? {};

  const isTodayCached = CORE_CURRENCIES.every(
    (code) => existingCache[code]?.data === todayISO && existingCache[code]?.taxaBRL > 0,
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

    const nextCache: Record<string, ExchangeRateEntry> = { ...existingCache };
    for (const currency of SUPPORTED_CURRENCIES) {
      if (currency.code === 'BRL') continue;
      const rateFromBRL = payload.rates[currency.code];
      if (typeof rateFromBRL === 'number' && Number.isFinite(rateFromBRL) && rateFromBRL > 0) {
        nextCache[currency.code] = {
          taxaBRL: Number((1 / rateFromBRL).toFixed(4)),
          data: todayISO,
          fonte: 'Exchange Rate API',
        };
      }
    }

    if (settings) {
      await database.settings.update('singleton', {
        rateCache: nextCache,
        updatedAt: new Date().toISOString(),
      });
    }

    return {
      rateCache: nextCache,
      updated: true,
      fromCache: false,
    };
  } catch (err) {
    return {
      rateCache: existingCache,
      updated: false,
      fromCache: true,
      error: err instanceof Error ? err.message : 'Sem conexão para atualizar cotações.',
    };
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
  }
}
