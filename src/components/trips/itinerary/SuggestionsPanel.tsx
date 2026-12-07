import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { TripDayOption } from '@/utils/tripDays';
import type { PreviousTripSuggestion } from './useItineraryModel';

interface SuggestionsPanelProps {
  suggestions: PreviousTripSuggestion[];
  dayBuckets: TripDayOption[];
  onAddSuggestion: (suggestion: PreviousTripSuggestion, chosenDate: string) => Promise<void>;
}

export function SuggestionsPanel({
  suggestions,
  dayBuckets,
  onAddSuggestion,
}: SuggestionsPanelProps) {
  const [suggestionDateById, setSuggestionDateById] = useState<Record<string, string>>({});

  if (suggestions.length === 0) return null;

  return (
    <Card className="border-[var(--primary)]/30 bg-[var(--bg-subtle)] p-4 space-y-2.5">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
        <h3 className="font-serif text-sm font-semibold text-[var(--text-primary)]">
          Sugestões de viagens anteriores ({suggestions.length})
        </h3>
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        Itens marcados como &quot;Não realizada&quot; ou &quot;Quero conhecer&quot; em destinos
        desta viagem:
      </p>
      <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)]">
        {suggestions.map((sug) => {
          const chosenDate =
            suggestionDateById[sug.id] ?? dayBuckets[0]?.dateISO ?? 'sem_data';
          return (
            <li
              key={sug.id}
              className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">{sug.title}</p>
                <p className="text-[11px] text-[var(--text-muted)]">{sug.subtitle}</p>
              </div>
              <div className="flex items-center gap-2">
                {dayBuckets.length > 0 && (
                  <select
                    aria-label={`Dia para ${sug.title}`}
                    value={chosenDate}
                    onChange={(e) =>
                      setSuggestionDateById((prev) => ({
                        ...prev,
                        [sug.id]: e.target.value,
                      }))
                    }
                    className="rounded-lg border border-[var(--border-card)] bg-[var(--bg-card)] px-2 py-1 text-[11px]"
                  >
                    {dayBuckets.map((d) => (
                      <option key={d.dateISO} value={d.dateISO}>
                        {d.shortLabel}
                      </option>
                    ))}
                    <option value="sem_data">Ideias sem data</option>
                  </select>
                )}
                <Button size="sm" onClick={() => void onAddSuggestion(sug, chosenDate)}>
                  Adicionar ao dia
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
