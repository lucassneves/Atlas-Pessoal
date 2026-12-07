import { useEffect, useState } from 'react';
import { AlertTriangle, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { clearAllUserData, estimateBackupSizeBytes } from '@/services/backupService';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatTile } from './StatTile';

export interface DbTableCounts {
  countries: number;
  subdivisions: number;
  cities: number;
  trips: number;
  places: number;
  activities: number;
  docs: number;
  expenses: number;
}

function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return 'Calculando…';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface DangerZoneCardProps {
  counts?: DbTableCounts;
}

export function DangerZoneCard({ counts }: DangerZoneCardProps) {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [estimatedSizeBytes, setEstimatedSizeBytes] = useState<number | null>(null);
  const [wipeStepOpen, setWipeStepOpen] = useState(false);
  const [wipeConfirmText, setWipeConfirmText] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (navigator.storage?.persisted) {
      navigator.storage
        .persisted()
        .then((val) => {
          if (!cancelled) setPersisted(val);
        })
        .catch(() => {
          if (!cancelled) setPersisted(null);
        });
    }

    const computeSize = async () => {
      try {
        if (navigator.storage?.estimate) {
          const est = await navigator.storage.estimate();
          if (typeof est.usage === 'number' && est.usage > 0) {
            if (!cancelled) setEstimatedSizeBytes(est.usage);
            return;
          }
        }
      } catch {
        // Fallback abaixo
      }
      try {
        const bytes = await estimateBackupSizeBytes();
        if (!cancelled) setEstimatedSizeBytes(bytes);
      } catch {
        if (!cancelled) setEstimatedSizeBytes(null);
      }
    };

    void computeSize();
    return () => {
      cancelled = true;
    };
  }, [counts]);

  const handleRequestPersistence = async () => {
    if (!navigator.storage?.persist) {
      toast.info('Seu navegador não expõe a API navigator.storage.persist().');
      return;
    }
    try {
      const granted = await navigator.storage.persist();
      setPersisted(granted);
      if (granted) {
        toast.success('Armazenamento persistente ativado neste aparelho.');
      } else {
        toast.info('O navegador manteve armazenamento padrão. Faça backups JSON regulares.');
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao solicitar armazenamento persistente.',
      );
    }
  };

  const handleWipeAll = async () => {
    if (wipeConfirmText.trim().toUpperCase() !== 'APAGAR') return;
    try {
      await clearAllUserData();
      setWipeStepOpen(false);
      setWipeConfirmText('');
      toast.success('Todos os dados pessoais foram apagados deste navegador.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao apagar dados locais.');
    }
  };

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-lg font-semibold">Banco local (IndexedDB)</h2>
        <span className="text-xs font-medium text-[var(--text-muted)]">
          Tamanho est.: {formatBytes(estimatedSizeBytes)}
        </span>
      </div>

      {counts && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <StatTile label="Países/territ." value={counts.countries} />
          <StatTile label="Subdivisões" value={counts.subdivisions} />
          <StatTile label="Cidades" value={counts.cities} />
          <StatTile label="Viagens" value={counts.trips} />
          <StatTile label="Lugares/Pins" value={counts.places} />
          <StatTile label="Atividades" value={counts.activities} />
          <StatTile label="Documentos" value={counts.docs} />
          <StatTile label="Despesas" value={counts.expenses} />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
        <div className="text-xs text-[var(--text-secondary)]">
          <p className="font-medium">Armazenamento persistente</p>
          <p className="text-[var(--text-muted)]">
            {persisted === true
              ? 'Ativo (protegido contra limpeza automática)'
              : persisted === false
                ? 'Padrão (recomendado ativar abaixo)'
                : 'Indisponível neste ambiente'}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void handleRequestPersistence()}>
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Solicitar persistência
        </Button>
      </div>

      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
        {!wipeStepOpen && (
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" size="sm" onClick={() => setWipeStepOpen(true)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Apagar tudo
            </Button>
          </div>
        )}

        {wipeStepOpen && (
          <div className="space-y-2.5 rounded-xl border border-[var(--chip-alert-fg)]/40 bg-[var(--chip-alert-bg)]/45 p-3.5 text-xs">
            <p className="flex items-start gap-2 font-medium text-[var(--chip-alert-fg)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Esta ação remove todas as viagens, lugares, documentos, despesas e memórias deste
              aparelho. Digite <strong>APAGAR</strong> para confirmar:
            </p>
            <input
              type="text"
              value={wipeConfirmText}
              onChange={(e) => setWipeConfirmText(e.target.value)}
              placeholder="Digite APAGAR"
              aria-label="Confirmação para apagar tudo"
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="danger"
                size="sm"
                disabled={wipeConfirmText.trim().toUpperCase() !== 'APAGAR'}
                onClick={() => void handleWipeAll()}
              >
                Confirmar exclusão definitiva
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setWipeStepOpen(false);
                  setWipeConfirmText('');
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
