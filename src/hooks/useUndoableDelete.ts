import { useCallback } from 'react';
import { toast } from 'sonner';

export interface UndoableDeleteOptions<TSnapshot> {
  remove: () => Promise<TSnapshot | null | undefined>;
  restore: (snapshot: TSnapshot) => Promise<void>;
  deletedMessage: string;
  restoredMessage?: string;
  errorMessage?: string;
  durationMs?: number;
}

export function useUndoableDelete() {
  return useCallback(async <TSnapshot,>(options: UndoableDeleteOptions<TSnapshot>) => {
    try {
      const snapshot = await options.remove();
      if (!snapshot) return false;

      toast(options.deletedMessage, {
        duration: options.durationMs ?? 8000,
        action: {
          label: 'Desfazer',
          onClick: () => {
            void options
              .restore(snapshot)
              .then(() => {
                if (options.restoredMessage) {
                  toast.success(options.restoredMessage);
                }
              })
              .catch((err: unknown) => {
                toast.error(
                  err instanceof Error ? err.message : 'Não foi possível restaurar o item.',
                );
              });
          },
        },
      });
      return true;
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : (options.errorMessage ?? 'Não foi possível excluir o item.'),
      );
      return false;
    }
  }, []);
}
