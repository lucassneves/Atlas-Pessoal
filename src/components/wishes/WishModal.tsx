import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import {
  WISH_PRIORITY_LABELS,
  WISH_PRIORITY_VALUES,
  saveWish,
  type WishPriority,
} from '@/db/wishActions';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { City, Country, Wish } from '@/types/models';
import { SUPPORTED_CURRENCIES } from '@/utils/currency';

interface WishModalProps {
  open: boolean;
  wish?: Wish | null;
  countries: Country[];
  cities: City[];
  onClose: () => void;
  onSaved?: (wish: Wish) => void;
}

export function WishModal({
  open,
  wish,
  countries,
  cities,
  onClose,
  onSaved,
}: WishModalProps) {
  const [titulo, setTitulo] = useState('');
  const [countryIso2, setCountryIso2] = useState('');
  const [cityId, setCityId] = useState('');
  const [prioridade, setPrioridade] = useState<WishPriority>('alta');
  const [epoca, setEpoca] = useState('');
  const [custoStr, setCustoStr] = useState('');
  const [moeda, setMoeda] = useState('BRL');
  const [motivo, setMotivo] = useState('');
  const [link, setLink] = useState('');
  const [syncCountryWish, setSyncCountryWish] = useState(true);
  const [saving, setSaving] = useState(false);

  const countryCities = useMemo(() => {
    if (!countryIso2) return [];
    return cities
      .filter((c) => c.countryIso2 === countryIso2)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [cities, countryIso2]);

  useEffect(() => {
    if (!open) return;

    if (wish) {
      setTitulo(wish.titulo);
      setCountryIso2(wish.countryIso2 ?? '');
      setCityId(wish.cityId ?? '');
      setPrioridade(wish.prioridade);
      setEpoca(wish.epoca ?? '');
      setCustoStr(wish.custoEstimado ? String(wish.custoEstimado.valor) : '');
      setMoeda(wish.custoEstimado?.moeda ?? 'BRL');
      setMotivo(wish.motivo ?? '');
      setLink(wish.link ?? '');
      setSyncCountryWish(true);
      return;
    }

    setTitulo('');
    setCountryIso2('');
    setCityId('');
    setPrioridade('alta');
    setEpoca('');
    setCustoStr('');
    setMoeda('BRL');
    setMotivo('');
    setLink('');
    setSyncCountryWish(true);
  }, [open, wish]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCost = custoStr.trim() ? Number(custoStr.trim().replace(',', '.')) : undefined;
    if (parsedCost !== undefined && (Number.isNaN(parsedCost) || parsedCost < 0)) {
      toast.error('Informe um custo estimado válido.');
      return;
    }

    setSaving(true);
    try {
      const saved = await saveWish({
        id: wish?.id,
        titulo,
        countryIso2: countryIso2 || undefined,
        cityId: cityId || undefined,
        prioridade,
        epoca: epoca || undefined,
        custoEstimado: parsedCost && parsedCost > 0 ? { valor: parsedCost, moeda } : undefined,
        motivo: motivo || undefined,
        link: link || undefined,
        syncCountryWish,
      });

      toast.success(`Desejo "${saved.titulo}" salvo.`);
      onSaved?.(saved);
      onClose();
    } catch (err) {
      let friendly = err instanceof Error ? err.message : 'Erro ao salvar desejo.';
      try {
        const parsed = JSON.parse(friendly) as Array<{ message?: string }>;
        if (Array.isArray(parsed) && parsed[0]?.message) {
          friendly = parsed[0].message;
        }
      } catch {
        // Mensagem já legível
      }
      toast.error(friendly);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-wish-form-title"
    >
      <div className="atlas-card max-h-[92vh] w-full max-w-lg overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="modal-wish-form-title" className="font-serif text-xl font-semibold">
            {wish ? 'Editar desejo' : 'Novo destino desejado'}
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

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <label className="block">
            <SectionLabel className="mb-1">Título / destino *</SectionLabel>
            <input
              type="text"
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex.: Cerejeiras em Kyoto, Aurora Boreal na Islândia..."
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <SectionLabel className="mb-1">País</SectionLabel>
              <select
                value={countryIso2}
                onChange={(e) => {
                  setCountryIso2(e.target.value);
                  setCityId('');
                }}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                <option value="">Escolha…</option>
                {countries.map((c) => (
                  <option key={c.iso2} value={c.iso2}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Cidade (opcional)</SectionLabel>
              <select
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                disabled={countryCities.length === 0}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm disabled:opacity-60"
              >
                <option value="">
                  {countryCities.length === 0 ? 'Sem cidades cadastradas' : 'Opcional'}
                </option>
                {countryCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Prioridade</SectionLabel>
              <select
                value={prioridade}
                onChange={(e) => setPrioridade(e.target.value as WishPriority)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {WISH_PRIORITY_VALUES.map((p) => (
                  <option key={p} value={p}>
                    {WISH_PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Época ideal</SectionLabel>
              <input
                type="text"
                value={epoca}
                onChange={(e) => setEpoca(e.target.value)}
                placeholder="Ex.: Abril–Maio (primavera)"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Custo estimado</SectionLabel>
              <input
                type="text"
                value={custoStr}
                onChange={(e) => setCustoStr(e.target.value)}
                placeholder="Ex.: 12000"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Moeda</SectionLabel>
              <select
                value={moeda}
                onChange={(e) => setMoeda(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <SectionLabel className="mb-1">Motivo / o que quer viver lá</SectionLabel>
            <textarea
              rows={3}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Gastronomia, paisagens, cultura, estação específica..."
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
          </label>

          <label className="block">
            <SectionLabel className="mb-1">Link de referência (opcional)</SectionLabel>
            <input
              type="url"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
          </label>

          {countryIso2 && (
            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={syncCountryWish}
                onChange={(e) => setSyncCountryWish(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              Marcar país como &quot;Desejo&quot; no Meu atlas (se ainda não visitado)
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              Salvar desejo
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
