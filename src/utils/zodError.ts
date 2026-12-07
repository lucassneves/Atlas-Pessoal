import { ZodError } from 'zod';

/**
 * Extrai a primeira mensagem amigável de um ZodError (direto ou serializado em Error.message).
 */
export function formatZodError(
  err: unknown,
  fallback = 'Não foi possível validar os campos informados.',
): string {
  if (err instanceof ZodError) {
    return err.issues[0]?.message ?? fallback;
  }

  if (err instanceof Error) {
    const raw = err.message.trim();
    if (raw.startsWith('[')) {
      try {
        const parsed = JSON.parse(raw) as Array<{ message?: unknown }>;
        if (Array.isArray(parsed) && typeof parsed[0]?.message === 'string') {
          return parsed[0].message;
        }
      } catch {
        // Mensagem já é texto simples
      }
    }
    return raw || fallback;
  }

  return fallback;
}
