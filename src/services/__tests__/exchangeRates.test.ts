import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDatabase, type AtlasPessoalDB } from '@/db/database';
import { seedTestFixtures } from '@/test/fixtures';
import { fetchAndCacheExchangeRates } from '@/services/exchangeRates';

const dbs: AtlasPessoalDB[] = [];

async function makeSeededDb() {
  const testDb = createDatabase(`test-fx-${crypto.randomUUID()}`);
  dbs.push(testDb);
  await seedTestFixtures(testDb);
  return testDb;
}

afterEach(async () => {
  while (dbs.length > 0) {
    const instance = dbs.pop();
    if (instance) await instance.delete();
  }
});

describe('exchangeRates (open.er-api.com + cache diário)', () => {
  it('busca e inverte taxas da open.er-api.com para BRL e respeita cache diário', async () => {
    const testDb = await makeSeededDb();

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          result: 'success',
          rates: {
            USD: 0.1754386, // ~ 5.7000 BRL
            EUR: 0.1612903, // ~ 6.2000 BRL
            GBP: 0.1388889, // ~ 7.2000 BRL
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const first = await fetchAndCacheExchangeRates({
      todayISO: '2026-12-06',
      database: testDb,
      fetchImpl: mockFetch,
    });

    expect(first.updated).toBe(true);
    expect(first.fromCache).toBe(false);
    expect(first.rateCache.USD?.taxaBRL).toBeCloseTo(5.7, 2);
    expect(first.rateCache.EUR?.taxaBRL).toBeCloseTo(6.2, 2);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Segunda chamada no mesmo dia usa cache sem chamar fetch
    const second = await fetchAndCacheExchangeRates({
      todayISO: '2026-12-06',
      database: testDb,
      fetchImpl: mockFetch,
    });

    expect(second.updated).toBe(false);
    expect(second.fromCache).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('mantém última cotação em cache quando offline ou erro de rede', async () => {
    const testDb = await makeSeededDb();
    const failingFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error('Network offline'));

    const res = await fetchAndCacheExchangeRates({
      force: true,
      todayISO: '2026-12-06',
      database: testDb,
      fetchImpl: failingFetch,
    });

    expect(res.updated).toBe(false);
    expect(res.fromCache).toBe(true);
    expect(res.rateCache.USD?.taxaBRL).toBeCloseTo(5.6164, 4);
    expect(res.error).toContain('Network offline');
  });
});
