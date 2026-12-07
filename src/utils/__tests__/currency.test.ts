import { describe, expect, it } from 'vitest';
import type { ExchangeRateEntry } from '@/types/models';
import { convertBRLToCurrency, convertMoneyToBRL } from '@/utils/currency';

const sampleRates: Record<string, ExchangeRateEntry> = {
  USD: {
    taxaBRL: 5.5,
    data: '2026-12-01',
    fonte: 'ExchangeRate-API',
  },
  EUR: {
    taxaBRL: 6.1,
    data: '2026-12-01',
    fonte: 'ExchangeRate-API',
  },
};

describe('currency (convertMoneyToBRL e convertBRLToCurrency)', () => {
  it('retorna valor arredondado diretamente quando moeda é BRL', () => {
    const res = convertMoneyToBRL({ valor: 123.456, moeda: 'BRL' }, sampleRates);
    expect(res).toEqual({ valorBRL: 123.46 });
  });

  it('usa cotação manual com 6 casas decimais quando informada', () => {
    const res = convertMoneyToBRL({ valor: 100, moeda: 'USD' }, sampleRates, 5.1234567, '2026-12-05');
    expect(res).toEqual({
      valorBRL: 512.35,
      taxa: {
        valor: 5.123457,
        data: '2026-12-05',
        fonte: 'Cotação manual',
      },
    });
  });

  it('usa taxa em cache quando não há cotação manual', () => {
    const res = convertMoneyToBRL({ valor: 10, moeda: 'EUR' }, sampleRates);
    expect(res).toEqual({
      valorBRL: 61,
      taxa: {
        valor: 6.1,
        data: '2026-12-01',
        fonte: 'ExchangeRate-API',
      },
    });
  });

  it('sinaliza semTaxa: true preservando valor numérico quando não há taxa no cache', () => {
    const res = convertMoneyToBRL({ valor: 200, moeda: 'COP' }, sampleRates);
    expect(res).toEqual({
      valorBRL: 200,
      semTaxa: true,
    });
  });

  it('converte BRL para moeda alvo com convertBRLToCurrency', () => {
    expect(convertBRLToCurrency(110, 'USD', sampleRates)).toBe(20);
    expect(convertBRLToCurrency(99.995, 'BRL', sampleRates)).toBe(100);
    expect(convertBRLToCurrency(100, 'JPY', sampleRates)).toBeNull();
    expect(convertBRLToCurrency(Number.NaN, 'USD', sampleRates)).toBeNull();
  });
});
