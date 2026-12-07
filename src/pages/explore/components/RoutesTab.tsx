import { useState } from 'react';
import { Download, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ROUTE_COLOR_SWATCHES, updateRouteLineMeta } from '@/db/routeLineActions';
import { Button } from '@/components/ui/Button';
import type { RouteLine, Trip } from '@/types/models';
import { cn } from '@/utils/cn';
import { formatShortDate } from '@/utils/format';

interface RoutesTabProps {
  routes: RouteLine[];
  tripById: Map<string, Trip>;
  onFocusRoute: (route: RouteLine) => void;
  onExportRoute: (route: RouteLine) => void;
  onDeleteRoute: (route: RouteLine) => void;
}

export function RoutesTab({
  routes,
  tripById,
  onFocusRoute,
  onExportRoute,
  onDeleteRoute,
}: RoutesTabProps) {
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [editingRouteName, setEditingRouteName] = useState('');
  const [editingRouteColor, setEditingRouteColor] = useState<string>(ROUTE_COLOR_SWATCHES[0]);
  const [savingEdit, setSavingEdit] = useState(false);

  const handleSaveEdit = async (routeId: string) => {
    const cleanName = editingRouteName.trim();
    if (!cleanName) {
      toast.error('Informe um nome válido para a rota.');
      return;
    }
    setSavingEdit(true);
    try {
      await updateRouteLineMeta(routeId, {
        nome: cleanName,
        cor: editingRouteColor,
      });
      setEditingRouteId(null);
      toast.success('Rota atualizada.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar rota.');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto pr-1 space-y-2">
      {routes.length === 0 ? (
        <p className="py-6 text-center text-xs text-[var(--text-muted)]">
          Nenhuma rota desenhada ainda. Clique em &quot;Desenhar linha&quot; no mapa para traçar um
          percurso.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)]">
          {routes.map((route) => {
            const isEditing = editingRouteId === route.id;
            const linkedTripName = route.tripId ? tripById.get(route.tripId)?.nome : undefined;
            return (
              <li key={route.id} className="py-2.5 text-xs space-y-1.5">
                {isEditing ? (
                  <div className="space-y-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] p-2.5">
                    <input
                      type="text"
                      value={editingRouteName}
                      onChange={(e) => setEditingRouteName(e.target.value)}
                      aria-label="Editar nome da rota"
                      className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2 py-1 text-xs"
                    />
                    <div className="flex items-center gap-1.5">
                      {ROUTE_COLOR_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Cor da rota ${hex}`}
                          aria-pressed={editingRouteColor === hex}
                          onClick={() => setEditingRouteColor(hex)}
                          className={cn(
                            'h-4 w-4 rounded-full border cursor-pointer',
                            editingRouteColor === hex
                              ? 'ring-2 ring-[var(--primary)]'
                              : 'border-white',
                          )}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <Button variant="ghost" size="sm" onClick={() => setEditingRouteId(null)}>
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        disabled={savingEdit}
                        onClick={() => void handleSaveEdit(route.id)}
                      >
                        Salvar
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onFocusRoute(route)}
                      className="flex items-start gap-2 text-left min-w-0 cursor-pointer hover:opacity-80"
                    >
                      <span
                        className="mt-1 h-3 w-3 shrink-0 rounded-full border border-white shadow-xs"
                        style={{ backgroundColor: route.cor }}
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--text-primary)] truncate">
                          {route.nome}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {new Intl.NumberFormat('pt-BR', {
                            maximumFractionDigits: 2,
                          }).format(route.distanciaKm)}{' '}
                          km
                          {linkedTripName ? ` · ${linkedTripName}` : ''}
                          {route.data ? ` · ${formatShortDate(route.data)}` : ''}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onExportRoute(route)}
                        title="Exportar GeoJSON"
                        aria-label={`Exportar GeoJSON de ${route.nome}`}
                        className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRouteId(route.id);
                          setEditingRouteName(route.nome);
                          setEditingRouteColor(route.cor);
                        }}
                        title="Editar rota"
                        aria-label={`Editar rota ${route.nome}`}
                        className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRoute(route)}
                        title="Excluir rota"
                        aria-label={`Excluir rota ${route.nome}`}
                        className="rounded p-1 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
