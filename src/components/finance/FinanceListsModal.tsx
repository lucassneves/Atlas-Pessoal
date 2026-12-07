import { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  getExpenseCategories,
  getPaymentMethods,
  saveFinanceLists,
} from '@/db/financeActions';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { Settings } from '@/types/models';

interface FinanceListsModalProps {
  open: boolean;
  settings?: Settings;
  onClose: () => void;
}

export function FinanceListsModal({ open, settings, onClose }: FinanceListsModalProps) {
  const [categories, setCategories] = useState<string[]>([]);
  const [methods, setMethods] = useState<string[]>([]);
  const [newCategory, setNewCategory] = useState('');
  const [newMethod, setNewMethod] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCategories(getExpenseCategories(settings));
    setMethods(getPaymentMethods(settings));
    setNewCategory('');
    setNewMethod('');
  }, [open, settings]);

  if (!open) return null;

  const addCategory = () => {
    const clean = newCategory.trim();
    if (!clean) return;
    if (!categories.some((c) => c.toLocaleLowerCase('pt-BR') === clean.toLocaleLowerCase('pt-BR'))) {
      setCategories((prev) => [...prev, clean]);
    }
    setNewCategory('');
  };

  const addMethod = () => {
    const clean = newMethod.trim();
    if (!clean) return;
    if (!methods.some((m) => m.toLocaleLowerCase('pt-BR') === clean.toLocaleLowerCase('pt-BR'))) {
      setMethods((prev) => [...prev, clean]);
    }
    setNewMethod('');
  };

  const handleSave = async () => {
    setSaving(true);
    await saveFinanceLists(categories, methods);
    setSaving(false);
    toast.success('Categorias e formas de pagamento atualizadas.');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-finance-lists-title"
    >
      <div className="atlas-card max-h-[90vh] w-full max-w-lg overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="modal-finance-lists-title" className="font-serif text-xl font-semibold">
            Categorias e pagamentos
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5">
          <div className="space-y-2">
            <SectionLabel>Categorias de despesas</SectionLabel>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCategory();
                  }
                }}
                placeholder="Nova categoria..."
                className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
              />
              <Button type="button" variant="secondary" size="sm" onClick={addCategory}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Adicionar
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-card)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs"
                >
                  {cat}
                  <button
                    type="button"
                    onClick={() => setCategories((prev) => prev.filter((c) => c !== cat))}
                    aria-label={`Remover categoria ${cat}`}
                    className="text-[var(--text-muted)] hover:text-[var(--chip-alert-fg)] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <SectionLabel>Formas de pagamento</SectionLabel>
            <div className="flex gap-2">
              <input
                type="text"
                value={newMethod}
                onChange={(e) => setNewMethod(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addMethod();
                  }
                }}
                placeholder="Nova forma de pagamento..."
                className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
              />
              <Button type="button" variant="secondary" size="sm" onClick={addMethod}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Adicionar
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {methods.map((method) => (
                <span
                  key={method}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-card)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs"
                >
                  {method}
                  <button
                    type="button"
                    onClick={() => setMethods((prev) => prev.filter((m) => m !== method))}
                    aria-label={`Remover pagamento ${method}`}
                    className="text-[var(--text-muted)] hover:text-[var(--chip-alert-fg)] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              Salvar listas
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
