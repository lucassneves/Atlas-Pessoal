/**
 * Converte string numérica em formato pt-BR (ex.: "120,50" ou "120.50") para number.
 * Retorna `undefined` quando vazia ou inválida.
 */
export function parseDecimalPtBr(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const normalized = trimmed.replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : undefined;
}
