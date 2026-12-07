import { useMemo, useState } from 'react';
import {
  Briefcase,
  CheckSquare,
  Download,
  ListChecks,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { CHECKLIST_TEMPLATES, PACKING_CATEGORIES } from '@/config/checklistTemplates';
import {
  TASK_PRIORITY_BADGE,
  TASK_PRIORITY_LABELS,
  applyPackingTemplate,
  applyTaskTemplate,
  copyPackingFromTrip,
  copyTasksFromTrip,
  deletePackingItem,
  deleteTask,
  restorePackingItem,
  restoreTask,
  savePackingItem,
  saveTask,
  togglePackingItem,
  toggleTaskDone,
} from '@/db/checklistActions';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { PackingItem, Task, Trip } from '@/types/models';
import { cn } from '@/utils/cn';
import { formatShortDate } from '@/utils/format';

interface TripChecklistTabProps {
  trip: Trip;
  trips: Trip[];
  tasks: Task[];
  allTasks: Task[];
  packingItems: PackingItem[];
  allPackingItems: PackingItem[];
}

export function TripChecklistTab({
  trip,
  trips,
  tasks,
  allTasks,
  packingItems,
  allPackingItems,
}: TripChecklistTabProps) {
  const [quickPackName, setQuickPackName] = useState('');

  // Modal Tarefa
  const [taskModal, setTaskModal] = useState<{ open: boolean; task?: Task | null }>({
    open: false,
  });
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPrazo, setTaskPrazo] = useState('');
  const [taskPrioridade, setTaskPrioridade] = useState<Task['prioridade']>('media');

  // Modal Item da Mala
  const [packModal, setPackModal] = useState<{ open: boolean; item?: PackingItem | null }>({
    open: false,
  });
  const [packName, setPackName] = useState('');
  const [packCategory, setPackCategory] = useState<string>('Roupas');
  const [packQty, setPackQty] = useState('1');

  // Modal Modelo ou outra viagem
  const [templateTarget, setTemplateTarget] = useState<'tasks' | 'packing' | null>(null);

  const sortedTasks = useMemo(
    () =>
      [...tasks].sort((a, b) => {
        if (a.feita !== b.feita) return a.feita ? 1 : -1;
        if (a.prazo && b.prazo) return a.prazo.localeCompare(b.prazo);
        if (a.prazo) return -1;
        if (b.prazo) return 1;
        return a.titulo.localeCompare(b.titulo, 'pt-BR');
      }),
    [tasks],
  );

  const tasksDoneCount = tasks.filter((t) => t.feita).length;
  const packedCount = packingItems.filter((i) => i.ok).length;

  const groupedPacking = useMemo(() => {
    const map = new Map<string, PackingItem[]>();
    for (const item of packingItems) {
      const cat = item.categoria || 'Outros';
      const arr = map.get(cat) ?? [];
      arr.push(item);
      map.set(cat, arr);
    }
    return Array.from(map.entries())
      .map(([category, items]) => ({
        category,
        items: items.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      }))
      .sort((a, b) => a.category.localeCompare(b.category, 'pt-BR'));
  }, [packingItems]);

  const otherTripsWithTasks = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of allTasks) {
      if (t.tripId && t.tripId !== trip.id) {
        counts.set(t.tripId, (counts.get(t.tripId) ?? 0) + 1);
      }
    }
    return trips
      .filter((tr) => (counts.get(tr.id) ?? 0) > 0)
      .map((tr) => ({ trip: tr, count: counts.get(tr.id) ?? 0 }));
  }, [allTasks, trips, trip.id]);

  const otherTripsWithPacking = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of allPackingItems) {
      if (p.tripId !== trip.id) {
        counts.set(p.tripId, (counts.get(p.tripId) ?? 0) + 1);
      }
    }
    return trips
      .filter((tr) => (counts.get(tr.id) ?? 0) > 0)
      .map((tr) => ({ trip: tr, count: counts.get(tr.id) ?? 0 }));
  }, [allPackingItems, trips, trip.id]);

  const openTaskModal = (task?: Task | null) => {
    setTaskTitle(task?.titulo ?? '');
    setTaskPrazo(task?.prazo ?? '');
    setTaskPrioridade(task?.prioridade ?? 'media');
    setTaskModal({ open: true, task: task ?? null });
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) {
      toast.error('Informe o título da tarefa.');
      return;
    }
    await saveTask({
      id: taskModal.task?.id,
      tripId: trip.id,
      titulo: taskTitle,
      prazo: taskPrazo || undefined,
      prioridade: taskPrioridade,
      feita: taskModal.task?.feita ?? false,
    });
    toast.success(taskModal.task ? 'Tarefa atualizada.' : 'Tarefa criada.');
    setTaskModal({ open: false, task: null });
  };

  const handleDeleteTask = async (task: Task) => {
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

  const handleQuickAddPacking = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = quickPackName.trim();
    if (!clean) return;
    await savePackingItem({
      tripId: trip.id,
      nome: clean,
      categoria: 'Outros',
      qtd: 1,
      ok: false,
    });
    setQuickPackName('');
  };

  const openPackModal = (item?: PackingItem | null) => {
    setPackName(item?.nome ?? '');
    setPackCategory(item?.categoria ?? 'Roupas');
    setPackQty(String(item?.qtd ?? 1));
    setPackModal({ open: true, item: item ?? null });
  };

  const handleSavePackItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!packName.trim()) {
      toast.error('Informe o nome do item.');
      return;
    }
    const qtd = Math.max(1, Number.parseInt(packQty, 10) || 1);
    await savePackingItem({
      id: packModal.item?.id,
      tripId: trip.id,
      nome: packName,
      categoria: packCategory,
      qtd,
      ok: packModal.item?.ok ?? false,
    });
    toast.success(packModal.item ? 'Item atualizado.' : 'Item adicionado à mala.');
    setPackModal({ open: false, item: null });
  };

  const handleDeletePackItem = async (item: PackingItem) => {
    const snapshot = await deletePackingItem(item.id);
    if (!snapshot) return;
    toast(`Item "${item.nome}" removido da mala.`, {
      duration: 8000,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void restorePackingItem(snapshot);
        },
      },
    });
  };

  const handleApplyTemplate = async (templateId: string, kind: 'tasks' | 'packing') => {
    const added =
      kind === 'tasks'
        ? await applyTaskTemplate(trip.id, templateId, trip.inicio)
        : await applyPackingTemplate(trip.id, templateId);
    setTemplateTarget(null);
    toast.success(
      added > 0
        ? `${added} ${added === 1 ? 'item adicionado' : 'itens adicionados'} do modelo.`
        : 'Todos os itens deste modelo já estavam cadastrados.',
    );
  };

  const handleCopyFromTrip = async (sourceTripId: string, kind: 'tasks' | 'packing') => {
    const added =
      kind === 'tasks'
        ? await copyTasksFromTrip(trip.id, sourceTripId)
        : await copyPackingFromTrip(trip.id, sourceTripId);
    setTemplateTarget(null);
    toast.success(
      added > 0
        ? `${added} ${added === 1 ? 'item copiado' : 'itens copiados'} da viagem selecionada.`
        : 'Todos os itens da outra viagem já existem nesta lista.',
    );
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-start">
      {/* Coluna 1: Tarefas */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
              Tarefas
            </h2>
            {tasks.length > 0 && (
              <p className="text-xs text-[var(--text-muted)]">
                {tasksDoneCount}/{tasks.length} concluídas
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setTemplateTarget('tasks')}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Modelo ou outra viagem
            </Button>
            <Button size="sm" onClick={() => openTaskModal(null)}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tarefa
            </Button>
          </div>
        </div>

        {sortedTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-card)] px-6 py-8 text-center">
            <ListChecks className="h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Sem tarefas</h3>
            <p className="max-w-xs text-xs text-[var(--text-muted)]">
              Crie tarefas com prazo e prioridade, ou comece com um modelo pronto ou de outra
              viagem.
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-1"
              onClick={() => setTemplateTarget('tasks')}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Modelo ou outra viagem
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-card)]">
            {sortedTasks.map((task) => (
              <li
                key={task.id}
                className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-[var(--bg-subtle)]/50"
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
                    onClick={() => openTaskModal(task)}
                    aria-label={`Editar ${task.titulo}`}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteTask(task)}
                    aria-label={`Excluir ${task.titulo}`}
                    className="rounded-lg p-1.5 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Coluna 2: Mala */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">Mala</h2>
            {packingItems.length > 0 && (
              <p className="text-xs text-[var(--text-muted)]">
                {packedCount}/{packingItems.length} separados na mala
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setTemplateTarget('packing')}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Modelo ou outra viagem
            </Button>
            <Button variant="secondary" size="sm" onClick={() => openPackModal(null)}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Item detalhado
            </Button>
          </div>
        </div>

        <form onSubmit={(e) => void handleQuickAddPacking(e)} className="flex gap-2">
          <input
            type="text"
            value={quickPackName}
            onChange={(e) => setQuickPackName(e.target.value)}
            placeholder="Adicionar item e Enter…"
            aria-label="Adicionar item rápido na mala"
            className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
          />
          <Button type="submit" variant="secondary" size="sm">
            Adicionar
          </Button>
        </form>

        {packingItems.length === 0 ? (
          <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-[var(--border-card)] px-5 py-6">
            <p className="text-xs text-[var(--text-muted)]">
              A mala está vazia. Adicione itens acima ou use um modelo pronto.
            </p>
            <Button variant="secondary" size="sm" onClick={() => setTemplateTarget('packing')}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Modelo ou outra viagem
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {groupedPacking.map((group) => (
              <div
                key={group.category}
                className="overflow-hidden rounded-xl border border-[var(--border-card)]"
              >
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {group.category}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {group.items.filter((i) => i.ok).length}/{group.items.length}
                  </span>
                </div>

                <ul className="divide-y divide-[var(--border-subtle)]">
                  {group.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-[var(--bg-subtle)]/50"
                    >
                      <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={item.ok}
                          onChange={(e) => void togglePackingItem(item.id, e.target.checked)}
                          className="h-4 w-4 accent-[var(--primary)]"
                        />
                        <span
                          className={cn(
                            'text-sm truncate',
                            item.ok
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]',
                          )}
                        >
                          {item.nome}
                          {item.qtd && item.qtd > 1 ? ` × ${item.qtd}` : ''}
                        </span>
                      </label>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openPackModal(item)}
                          aria-label={`Editar ${item.nome}`}
                          className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-card)] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePackItem(item)}
                          aria-label={`Remover ${item.nome}`}
                          className="rounded-lg p-1 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Modal Tarefa */}
      {taskModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-task-title"
        >
          <div className="atlas-card w-full max-w-md bg-[var(--bg-card-solid)] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="modal-task-title" className="font-serif text-xl font-semibold">
                {taskModal.task ? 'Editar tarefa' : 'Nova tarefa'}
              </h2>
              <button
                type="button"
                onClick={() => setTaskModal({ open: false, task: null })}
                aria-label="Fechar"
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveTask(e)} className="space-y-4">
              <label className="block">
                <SectionLabel className="mb-1">Título *</SectionLabel>
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Ex.: Confirmar seguro viagem"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <SectionLabel className="mb-1">Prazo</SectionLabel>
                  <input
                    type="date"
                    value={taskPrazo}
                    onChange={(e) => setTaskPrazo(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  />
                </label>

                <label className="block">
                  <SectionLabel className="mb-1">Prioridade</SectionLabel>
                  <select
                    value={taskPrioridade}
                    onChange={(e) => setTaskPrioridade(e.target.value as Task['prioridade'])}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  >
                    <option value="alta">Alta</option>
                    <option value="media">Média</option>
                    <option value="baixa">Baixa</option>
                  </select>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="ghost"
                  onClick={() => setTaskModal({ open: false, task: null })}
                >
                  Cancelar
                </Button>
                <Button type="submit">Salvar tarefa</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Item detalhado da Mala */}
      {packModal.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-pack-title"
        >
          <div className="atlas-card w-full max-w-md bg-[var(--bg-card-solid)] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="modal-pack-title" className="font-serif text-xl font-semibold">
                {packModal.item ? 'Editar item da mala' : 'Item detalhado'}
              </h2>
              <button
                type="button"
                onClick={() => setPackModal({ open: false, item: null })}
                aria-label="Fechar"
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSavePackItem(e)} className="space-y-4">
              <label className="block">
                <SectionLabel className="mb-1">Item *</SectionLabel>
                <input
                  type="text"
                  required
                  value={packName}
                  onChange={(e) => setPackName(e.target.value)}
                  placeholder="Ex.: Casaco corta-vento"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <SectionLabel className="mb-1">Categoria</SectionLabel>
                  <select
                    value={packCategory}
                    onChange={(e) => setPackCategory(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  >
                    {PACKING_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <SectionLabel className="mb-1">Quantidade</SectionLabel>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={packQty}
                    onChange={(e) => setPackQty(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="ghost"
                  onClick={() => setPackModal({ open: false, item: null })}
                >
                  Cancelar
                </Button>
                <Button type="submit">Salvar item</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Modelo ou outra viagem */}
      {templateTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-template-title"
        >
          <div className="atlas-card max-h-[88vh] w-full max-w-lg overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {templateTarget === 'tasks' ? (
                  <CheckSquare className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                ) : (
                  <Briefcase className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                )}
                <h2 id="modal-template-title" className="font-serif text-xl font-semibold">
                  {templateTarget === 'tasks'
                    ? 'Adicionar tarefas de um modelo'
                    : 'Adicionar itens na mala de um modelo'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTemplateTarget(null)}
                aria-label="Fechar"
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <SectionLabel className="mb-2">Modelos prontos</SectionLabel>
                <div className="space-y-2">
                  {CHECKLIST_TEMPLATES.map((tpl) => {
                    const count =
                      templateTarget === 'tasks' ? tpl.tasks.length : tpl.packing.length;
                    return (
                      <div
                        key={tpl.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)]/50 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--text-primary)]">
                            {tpl.nome}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {tpl.descricao} ({count} itens)
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleApplyTemplate(tpl.id, templateTarget)}
                        >
                          Aplicar
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-4">
                <SectionLabel className="mb-2">Copiar de outra viagem</SectionLabel>
                {(templateTarget === 'tasks' ? otherTripsWithTasks : otherTripsWithPacking)
                  .length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    Nenhuma outra viagem possui itens cadastrados ainda.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(templateTarget === 'tasks' ? otherTripsWithTasks : otherTripsWithPacking).map(
                      ({ trip: srcTrip, count }) => (
                        <div
                          key={srcTrip.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-card)] px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                              {srcTrip.nome}
                            </p>
                            <p className="text-xs text-[var(--text-muted)]">{count} itens</p>
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleCopyFromTrip(srcTrip.id, templateTarget)}
                          >
                            Copiar
                          </Button>
                        </div>
                      ),
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
