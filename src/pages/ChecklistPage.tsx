import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckSquare, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  TASK_PRIORITY_BADGE,
  TASK_PRIORITY_LABELS,
  deleteTask,
  restoreTask,
  saveTask,
  toggleTaskDone,
} from '@/db/checklistActions';
import { db } from '@/db/database';
import { EmptyState } from '@/components/layout/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { Task } from '@/types/models';
import { cn } from '@/utils/cn';
import { formatShortDate } from '@/utils/format';

export function ChecklistPage() {
  const tasks = useLiveQuery(() => db.tasks.toArray(), [], []);
  const trips = useLiveQuery(() => db.trips.toArray(), [], []);

  const [statusFilter, setStatusFilter] = useState<'pendentes' | 'concluidas' | 'todas'>('pendentes');
  const [priorityFilter, setPriorityFilter] = useState<Task['prioridade'] | ''>('');
  const [tripFilter, setTripFilter] = useState<string>('');
  const [query, setQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [titulo, setTitulo] = useState('');
  const [tripId, setTripId] = useState('');
  const [prazo, setPrazo] = useState('');
  const [prioridade, setPrioridade] = useState<Task['prioridade']>('media');

  const tripById = useMemo(() => new Map(trips.map((t) => [t.id, t])), [trips]);

  const filteredTasks = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt-BR');
    return tasks
      .filter((t) => {
        if (statusFilter === 'pendentes' && t.feita) return false;
        if (statusFilter === 'concluidas' && !t.feita) return false;
        if (priorityFilter && t.prioridade !== priorityFilter) return false;
        if (tripFilter === '__geral__' && t.tripId) return false;
        if (tripFilter && tripFilter !== '__geral__' && t.tripId !== tripFilter) return false;
        if (!q) return true;
        const tripName = t.tripId ? tripById.get(t.tripId)?.nome ?? '' : 'Geral';
        return `${t.titulo} ${tripName}`.toLocaleLowerCase('pt-BR').includes(q);
      })
      .sort((a, b) => {
        if (a.prazo && b.prazo) return a.prazo.localeCompare(b.prazo);
        if (a.prazo) return -1;
        if (b.prazo) return 1;
        return a.titulo.localeCompare(b.titulo, 'pt-BR');
      });
  }, [tasks, statusFilter, priorityFilter, tripFilter, query, tripById]);

  const groupedByTrip = useMemo(() => {
    const groups = new Map<
      string,
      { key: string; title: string; tripId?: string; items: Task[] }
    >();

    for (const task of filteredTasks) {
      const trip = task.tripId ? tripById.get(task.tripId) : undefined;
      const key = trip ? trip.id : '__geral__';
      const title = trip ? trip.nome : 'Geral (sem viagem)';
      const current = groups.get(key) ?? { key, title, tripId: trip?.id, items: [] };
      current.items.push(task);
      groups.set(key, current);
    }

    return Array.from(groups.values()).sort((a, b) => {
      if (!a.tripId) return 1;
      if (!b.tripId) return -1;
      return a.title.localeCompare(b.title, 'pt-BR');
    });
  }, [filteredTasks, tripById]);

  const openModal = (task?: Task | null) => {
    setEditing(task ?? null);
    setTitulo(task?.titulo ?? '');
    setTripId(task?.tripId ?? '');
    setPrazo(task?.prazo ?? '');
    setPrioridade(task?.prioridade ?? 'media');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim()) {
      toast.error('Informe o título da tarefa.');
      return;
    }
    await saveTask({
      id: editing?.id,
      tripId: tripId || undefined,
      titulo,
      prazo: prazo || undefined,
      prioridade,
      feita: editing?.feita ?? false,
    });
    toast.success(editing ? 'Tarefa atualizada.' : 'Tarefa criada.');
    setModalOpen(false);
    setEditing(null);
  };

  const handleDelete = async (task: Task) => {
    const snapshot = await deleteTask(task.id);
    if (!snapshot) return;
    toast(`Tarefa "${task.titulo}" removida.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restoreTask(snapshot);
        },
      },
    });
  };

  const pendingCount = tasks.filter((t) => !t.feita).length;
  const doneCount = tasks.filter((t) => t.feita).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Checklist"
        subtitle={`${pendingCount} pendentes · ${doneCount} concluídas em todas as viagens`}
        action={
          <Button onClick={() => openModal(null)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nova tarefa
          </Button>
        }
      />

      {/* Filtros */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'pendentes' as const, label: 'Pendentes' },
            { id: 'concluidas' as const, label: 'Concluídas' },
            { id: 'todas' as const, label: 'Todas' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer',
                statusFilter === tab.id
                  ? 'bg-[var(--primary)] text-white'
                  : 'border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
              )}
            >
              {tab.label}
            </button>
          ))}

          <select
            aria-label="Filtrar por prioridade"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as Task['prioridade'] | '')}
            className="rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
          >
            <option value="">Todas as prioridades</option>
            <option value="alta">Alta</option>
            <option value="media">Média</option>
            <option value="baixa">Baixa</option>
          </select>

          <select
            aria-label="Filtrar por viagem"
            value={tripFilter}
            onChange={(e) => setTripFilter(e.target.value)}
            className="rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
          >
            <option value="">Todas as viagens</option>
            <option value="__geral__">Geral (sem viagem)</option>
            {trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </select>
        </div>

        <label className="relative w-full sm:w-64">
          <span className="sr-only">Buscar tarefas</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar tarefa…"
            className="w-full rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] py-1.5 pr-3 pl-8 text-xs"
          />
        </label>
      </div>

      {groupedByTrip.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-5 w-5" />}
          title="Nenhuma tarefa encontrada"
          description="Crie tarefas globais ou vincule a uma viagem específica (ou use um modelo dentro da aba Checklist e mala da viagem)."
          action={
            <Button onClick={() => openModal(null)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nova tarefa
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {groupedByTrip.map((group) => (
            <Card key={group.key} className="p-0 overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-2.5">
                {group.tripId ? (
                  <Link
                    to={`/viagens/${group.tripId}/checklist`}
                    className="font-serif text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline"
                  >
                    {group.title}
                  </Link>
                ) : (
                  <h2 className="font-serif text-sm font-semibold text-[var(--text-primary)]">
                    {group.title}
                  </h2>
                )}
                <span className="text-xs text-[var(--text-muted)]">
                  {group.items.length} {group.items.length === 1 ? 'tarefa' : 'tarefas'}
                </span>
              </div>

              <ul className="divide-y divide-[var(--border-subtle)]">
                {group.items.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-start justify-between gap-3 px-5 py-3 hover:bg-[var(--bg-subtle)]/50"
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={task.feita}
                        onChange={(e) => void toggleTaskDone(task.id, e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                      />
                      <div className="min-w-0">
                        <p
                          className={cn(
                            'text-sm font-medium',
                            task.feita
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]',
                          )}
                        >
                          {task.titulo}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge variant={TASK_PRIORITY_BADGE[task.prioridade]}>
                            {TASK_PRIORITY_LABELS[task.prioridade]}
                          </Badge>
                          {task.prazo && (
                            <span className="text-[11px] text-[var(--text-muted)]">
                              Prazo: {formatShortDate(task.prazo)}
                            </span>
                          )}
                        </div>
                      </div>
                    </label>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openModal(task)}
                        aria-label={`Editar ${task.titulo}`}
                        className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(task)}
                        aria-label={`Excluir ${task.titulo}`}
                        className="rounded-lg p-1.5 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-global-task-title"
        >
          <div className="atlas-card w-full max-w-md bg-[var(--bg-card-solid)] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="modal-global-task-title" className="font-serif text-xl font-semibold">
                {editing ? 'Editar tarefa' : 'Nova tarefa'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <label className="block">
                <SectionLabel className="mb-1">Título *</SectionLabel>
                <input
                  type="text"
                  required
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ex.: Renovar passaporte"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <SectionLabel className="mb-1">Viagem</SectionLabel>
                <select
                  value={tripId}
                  onChange={(e) => setTripId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                >
                  <option value="">Geral (sem viagem)</option>
                  {trips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <SectionLabel className="mb-1">Prazo</SectionLabel>
                  <input
                    type="date"
                    value={prazo}
                    onChange={(e) => setPrazo(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  />
                </label>

                <label className="block">
                  <SectionLabel className="mb-1">Prioridade</SectionLabel>
                  <select
                    value={prioridade}
                    onChange={(e) => setPrioridade(e.target.value as Task['prioridade'])}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  >
                    <option value="alta">Alta</option>
                    <option value="media">Média</option>
                    <option value="baixa">Baixa</option>
                  </select>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="ghost" onClick={() => setModalOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">Salvar tarefa</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
