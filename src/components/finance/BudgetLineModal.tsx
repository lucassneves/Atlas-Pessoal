import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { getExpenseCategories, saveBudgetLine } from '@/db/financeActions';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { BudgetLine, City, Settings } from '@/types/models';
import { parseDecimalPtBr } from '@/utils/parseDecimal';

interface BudgetLineModalProps {
  open: boolean;
  tripId: string;
  line?: BudgetLine | null;
  cities: City[];
  tripCityIds: string[];
  settings?: Settings;
  onClose: () => void;
}

export function BudgetLineModal({
  open,
  tripId,
  line,
  cities,
  tripCityIds,
  settings,
  onClose,
}: BudgetLineModalProps) {
  const [categoria, setCategoria] = useState('Alimentação');
  const [cityId, setCityId] = useState('');
  const [orcadoStr, setOrcadoStr] = useState('');
  const [reservaStr, setReservaStr] = useState('');
  const [saving, setSaving] = useState(false);

  const categories = useMemo(() => getExpenseCategories(settings), [settings]);
  const tripCities = useMemo(() => {
    const list = tripCityIds.length > 0 ? cities.filter((c) => tripCityIds.includes(c.id)) : cities;
    return [...list].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [cities, tripCityIds]);

  useEffect(() => {
    if (!open) return;
    if (line) {
      setCategoria(line.categoria);
      setCityId(line.cityId ?? '');
      setOrcadoStr(String(line.orcado));
      setReservaStr(line.reserva ? String(line.reserva) : '');
      return;
    }
    setCategoria(categories[0] ?? 'Outros');
    setCityId('');
    setOrcadoStr('');
    setReservaStr('');
  }, [open, line, categories]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const orcado = parseDecimalPtBr(orcadoStr);
    const reserva = reservaStr.trim() ? parseDecimalPtBr(reservaStr) : undefined;

    if (orcado === undefined || orcado < 0) {
      toast.error('Informe um valor orçado válido em BRL.');
      return;
    }
    if (reservaStr.trim() && (reserva === undefined || reserva < 0)) {
      toast.error('Valor de reserva inválido.');
      return;
    }

    setSaving(true);
    try {
      await saveBudgetLine({
        id: line?.id,
        tripId,
        categoria,
        cityId: cityId || undefined,
        orcado,
        reserva,
      });
      toast.success('Linha de orçamento salva.');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar linha.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={line ? 'Editar linha de orçamento' : 'Nova linha de orçamento'} size="md">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <label className="block">
            <SectionLabel className="mb-1">Categoria *</SectionLabel>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            >
              {!categories.includes(categoria) && <option value={categoria}>{categoria}</option>}
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <SectionLabel className="mb-1">Cidade (opcional)</SectionLabel>
            <select
              value={cityId}
              onChange={(e) => setCityId(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            >
              <option value="">Todas as cidades</option>
              {tripCities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <SectionLabel className="mb-1">Orçado (R$) *</SectionLabel>
              <input
                type="text"
                required
                value={orcadoStr}
                onChange={(e) => setOrcadoStr(e.target.value)}
                placeholder="Ex.: 1200,00"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Reserva imprevistos (R$)</SectionLabel>
              <input
                type="text"
                value={reservaStr}
                onChange={(e) => setReservaStr(e.target.value)}
                placeholder="opcional"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              Salvar linha
            </Button>
          </div>
        </form>
    </Modal>
  );
}
