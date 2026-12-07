import { useEffect, useRef, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { updateTripNotes } from '@/db/tripActions';
import { Card } from '@/components/ui/Card';

interface TripNotesTabProps {
  tripId: string;
  initialNotes?: string;
}

export function TripNotesTab({ tripId, initialNotes = '' }: TripNotesTabProps) {
  const [text, setText] = useState(initialNotes);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');

  const lastSavedRef = useRef(initialNotes);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setText(initialNotes);
    lastSavedRef.current = initialNotes;
    setSaveState('saved');
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [tripId, initialNotes]);

  const flushSave = async (nextValue: string) => {
    if (nextValue === lastSavedRef.current) {
      setSaveState('saved');
      return;
    }
    setSaveState('saving');
    await updateTripNotes(tripId, nextValue);
    lastSavedRef.current = nextValue;
    setSaveState('saved');
  };

  const handleChange = (nextValue: string) => {
    setText(nextValue);
    setSaveState('saving');
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      void flushSave(nextValue);
    }, 600);
  };

  const handleBlur = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    void flushSave(text);
  };

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-serif text-xl font-semibold text-[var(--text-primary)]">
          Observações livres
        </h2>

        <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          {saveState === 'saving' ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Salvando…
            </>
          ) : (
            <>
              <Check className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
              Salvo automaticamente
            </>
          )}
        </span>
      </div>

      <textarea
        aria-label="Observações da viagem"
        rows={12}
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={handleBlur}
        placeholder="Ideias soltas, lembretes de última hora, recomendações de amigos, links úteis..."
        className="w-full rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] p-4 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
      />

      <p className="text-[11px] text-[var(--text-muted)]">
        As observações são salvas automaticamente neste aparelho enquanto você digita (e ao sair do
        campo).
      </p>
    </Card>
  );
}
