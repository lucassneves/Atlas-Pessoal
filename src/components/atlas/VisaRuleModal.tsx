import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { updateCountryVisaRule } from '@/db/atlasActions';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { Country } from '@/types/models';

interface VisaRuleModalProps {
  open: boolean;
  country: Country;
  onClose: () => void;
}

const COMMON_REQUIREMENTS = [
  'Certificado de vacina de febre amarela',
  'Comprovante financeiro',
  'Passagem de retorno',
  'Seguro viagem obrigatório',
  'Reserva de hospedagem',
];

export function VisaRuleModal({ open, country, onClose }: VisaRuleModalProps) {
  const [semVisto, setSemVisto] = useState(true);
  const [soComRG, setSoComRG] = useState(false);
  const [permanenciaDias, setPermanenciaDias] = useState('90');
  const [requisitos, setRequisitos] = useState<string[]>([]);
  const [customReq, setCustomReq] = useState('');
  const [fonte, setFonte] = useState('');
  const [conferidoEm, setConferidoEm] = useState('');
  const [observacoes, setObservacoes] = useState('');

  useEffect(() => {
    if (!open) return;
    const rule = country.visaBR;
    setSemVisto(rule?.semVisto ?? true);
    setSoComRG(rule?.soComRG ?? false);
    setPermanenciaDias(rule?.permanenciaDias ? String(rule.permanenciaDias) : '90');
    setRequisitos(rule?.requisitos ?? []);
    setCustomReq('');
    setFonte(rule?.fonte ?? 'Portal Consular do Itamaraty');
    setConferidoEm(rule?.conferidoEm ?? new Date().toISOString().slice(0, 10));
    setObservacoes(rule?.observacoes ?? '');
  }, [open, country]);

  if (!open) return null;

  const toggleRequirement = (req: string) => {
    setRequisitos((prev) =>
      prev.includes(req) ? prev.filter((item) => item !== req) : [...prev, req],
    );
  };

  const addCustomReq = () => {
    const clean = customReq.trim();
    if (!clean) return;
    if (!requisitos.includes(clean)) {
      setRequisitos((prev) => [...prev, clean]);
    }
    setCustomReq('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const diasNum = permanenciaDias.trim() ? Number(permanenciaDias.trim()) : undefined;
    if (diasNum !== undefined && (!Number.isInteger(diasNum) || diasNum <= 0)) {
      toast.error('Informe uma quantidade válida de dias de permanência.');
      return;
    }

    await updateCountryVisaRule(country.iso2, {
      countryIso2: country.iso2,
      semVisto,
      soComRG: soComRG || undefined,
      requisitos,
      permanenciaDias: diasNum,
      fonte: fonte.trim() || undefined,
      conferidoEm: conferidoEm.trim() || undefined,
      observacoes: observacoes.trim() || undefined,
    });

    toast.success(`Regra de entrada de ${country.nome} atualizada.`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-visa-title"
    >
      <div className="atlas-card max-h-[90vh] w-full max-w-lg overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="modal-visa-title" className="font-serif text-xl font-semibold">
            Visto e entrada — {country.nome}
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

        <p className="mb-4 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
          Para passaporte brasileiro. O app não preenche nem presume essas regras: confira sempre no
          Portal Consular do Itamaraty e no site oficial do país.
        </p>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={semVisto}
                onChange={(e) => setSemVisto(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              Não precisa de visto para turismo
            </label>
            <label className="flex items-center gap-2 text-sm text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={soComRG}
                onChange={(e) => setSoComRG(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              Entra apenas com RG / documento de identidade
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <SectionLabel className="mb-1">Permanência máxima (dias)</SectionLabel>
              <input
                type="number"
                min={1}
                max={3650}
                value={permanenciaDias}
                onChange={(e) => setPermanenciaDias(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Conferido em</SectionLabel>
              <input
                type="date"
                value={conferidoEm}
                onChange={(e) => setConferidoEm(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div>
            <SectionLabel className="mb-1.5">Requisitos adicionais</SectionLabel>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_REQUIREMENTS.map((req) => {
                const active = requisitos.includes(req);
                return (
                  <button
                    key={req}
                    type="button"
                    onClick={() => toggleRequirement(req)}
                    className={`rounded-full px-3 py-1 text-xs transition cursor-pointer ${
                      active
                        ? 'bg-[var(--primary)] text-white'
                        : 'border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {req}
                  </button>
                );
              })}
              {requisitos
                .filter((r) => !COMMON_REQUIREMENTS.includes(r))
                .map((req) => (
                  <button
                    key={req}
                    type="button"
                    onClick={() => toggleRequirement(req)}
                    className="rounded-full bg-[var(--primary)] px-3 py-1 text-xs text-white cursor-pointer"
                  >
                    {req} ×
                  </button>
                ))}
            </div>

            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={customReq}
                onChange={(e) => setCustomReq(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomReq();
                  }
                }}
                placeholder="Outro requisito (ex.: ETA / ETIAS)..."
                className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
              />
              <Button variant="secondary" size="sm" onClick={addCustomReq}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Incluir
              </Button>
            </div>
          </div>

          <label className="block">
            <SectionLabel className="mb-1">Fonte oficial consultada</SectionLabel>
            <input
              type="text"
              value={fonte}
              onChange={(e) => setFonte(e.target.value)}
              placeholder="Ex.: Portal Consular do Itamaraty / site oficial da imigração"
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
          </label>

          <label className="block">
            <SectionLabel className="mb-1">Observações</SectionLabel>
            <textarea
              rows={2}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">Salvar regra</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
