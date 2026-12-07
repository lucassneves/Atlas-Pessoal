import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import {
  TRAVEL_DOC_STATUS_LABELS,
  TRAVEL_DOC_STATUS_VALUES,
  TRAVEL_DOC_TYPE_LABELS,
  TRAVEL_DOC_TYPE_VALUES,
  saveTravelDoc,
} from '@/db/documentActions';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { parseDecimalPtBr } from '@/utils/parseDecimal';
import { formatZodError } from '@/utils/zodError';
import type {
  Country,
  TravelDoc,
  TravelDocStatus,
  TravelDocType,
  Trip,
} from '@/types/models';

interface TravelDocModalProps {
  open: boolean;
  doc?: TravelDoc | null;
  defaultTripId?: string;
  trips: Trip[];
  countries: Country[];
  onClose: () => void;
  onSaved?: (doc: TravelDoc) => void;
}

const CURRENCY_OPTIONS = [
  { code: 'BRL', label: 'BRL — Real brasileiro' },
  { code: 'USD', label: 'USD — Dólar americano' },
  { code: 'EUR', label: 'EUR — Euro' },
  { code: 'GBP', label: 'GBP — Libra esterlina' },
  { code: 'COP', label: 'COP — Peso colombiano' },
  { code: 'PEN', label: 'PEN — Sol peruano' },
  { code: 'MXN', label: 'MXN — Peso mexicano' },
  { code: 'CLP', label: 'CLP — Peso chileno' },
];

export function TravelDocModal({
  open,
  doc,
  defaultTripId,
  trips,
  countries,
  onClose,
  onSaved,
}: TravelDocModalProps) {
  const isEditing = Boolean(doc);

  const [tipo, setTipo] = useState<TravelDocType>('passaporte');
  const [situacao, setSituacao] = useState<TravelDocStatus>('pendente');
  const [descricao, setDescricao] = useState('');
  const [valePara, setValePara] = useState<string>('__pessoal__');
  const [paisEmissor, setPaisEmissor] = useState('');
  const [ultimos4, setUltimos4] = useState('');
  const [emissao, setEmissao] = useState('');
  const [validade, setValidade] = useState('');
  const [prazoObter, setPrazoObter] = useState('');
  const [prazoAprovacao, setPrazoAprovacao] = useState('');
  const [custoStr, setCustoStr] = useState('');
  const [moeda, setMoeda] = useState('BRL');
  const [ondeGuardado, setOndeGuardado] = useState('');
  const [link, setLink] = useState('');
  const [fonteOficial, setFonteOficial] = useState('');
  const [dataConsulta, setDataConsulta] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError(null);

    if (doc) {
      setTipo(doc.tipo);
      setSituacao(doc.situacao);
      setDescricao(doc.descricao);
      setValePara(doc.escopo === 'viagem' && doc.tripId ? doc.tripId : '__pessoal__');
      setPaisEmissor(doc.paisEmissor ?? '');
      setUltimos4(doc.ultimos4 ?? '');
      setEmissao(doc.emissao ?? '');
      setValidade(doc.validade ?? '');
      setPrazoObter(doc.prazoObter ?? '');
      setPrazoAprovacao(doc.prazoAprovacao ?? '');
      setCustoStr(doc.custo ? String(doc.custo.valor) : '');
      setMoeda(doc.custo?.moeda ?? 'BRL');
      setOndeGuardado(doc.ondeGuardado ?? '');
      setLink(doc.link ?? '');
      setFonteOficial(doc.fonteOficial ?? '');
      setDataConsulta(doc.dataConsulta ?? '');
      return;
    }

    setTipo('passaporte');
    setSituacao('pendente');
    setDescricao('');
    setValePara(defaultTripId || '__pessoal__');
    setPaisEmissor('');
    setUltimos4('');
    setEmissao('');
    setValidade('');
    setPrazoObter('');
    setPrazoAprovacao('');
    setCustoStr('');
    setMoeda('BRL');
    setOndeGuardado('');
    setLink('');
    setFonteOficial('');
    setDataConsulta('');
  }, [open, doc, defaultTripId]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedCost = custoStr.trim() ? parseDecimalPtBr(custoStr) : undefined;
    if (custoStr.trim() && (parsedCost === undefined || parsedCost < 0)) {
      const msg = 'Informe um valor numérico válido para o custo.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    const isPessoal = valePara === '__pessoal__';
    setSaving(true);
    try {
      const saved = await saveTravelDoc({
        id: doc?.id,
        tipo,
        escopo: isPessoal ? 'pessoal' : 'viagem',
        tripId: isPessoal ? undefined : valePara,
        situacao,
        descricao,
        paisEmissor: paisEmissor || undefined,
        ultimos4: ultimos4 || undefined,
        emissao: emissao || undefined,
        validade: validade || undefined,
        prazoObter: prazoObter || undefined,
        prazoAprovacao: prazoAprovacao || undefined,
        custo: parsedCost && parsedCost > 0 ? { valor: parsedCost, moeda } : undefined,
        ondeGuardado: ondeGuardado || undefined,
        link: link || undefined,
        fonteOficial: fonteOficial || undefined,
        dataConsulta: dataConsulta || undefined,
      });

      toast.success(`Documento "${saved.descricao}" salvo.`);
      onSaved?.(saved);
      onClose();
    } catch (err) {
      const friendly = formatZodError(
        err,
        'Não foi possível salvar o documento. Confira os campos.',
      );
      setFormError(friendly);
      toast.error(friendly);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={isEditing ? 'Editar documento' : 'Novo documento'} size="2xl">
        {/* Aviso obrigatório de privacidade (Regra 12 e §4.5.8) */}
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[var(--chip-alert-fg)]/25 bg-[var(--chip-alert-bg)]/45 p-3 text-xs text-[var(--text-primary)]">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--chip-alert-fg)]"
            aria-hidden="true"
          />
          <p>
            Guarde aqui só a <strong>situação</strong> do documento: datas, status e onde ele está.
            Não registre números completos, senhas nem cópias digitalizadas — o navegador não é um
            cofre.
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-[var(--chip-alert-fg)]/40 bg-[var(--chip-alert-bg)] px-3 py-2 text-xs font-medium text-[var(--chip-alert-fg)]"
          >
            {formError}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          {/* DOCUMENTO */}
          <div className="space-y-3">
            <SectionLabel>Documento</SectionLabel>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Tipo
                </span>
                <select
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as TravelDocType)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                >
                  {TRAVEL_DOC_TYPE_VALUES.map((val) => (
                    <option key={val} value={val}>
                      {TRAVEL_DOC_TYPE_LABELS[val]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Situação
                </span>
                <select
                  value={situacao}
                  onChange={(e) => setSituacao(e.target.value as TravelDocStatus)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                >
                  {TRAVEL_DOC_STATUS_VALUES.map((val) => (
                    <option key={val} value={val}>
                      {TRAVEL_DOC_STATUS_LABELS[val]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Descrição *
                </span>
                <input
                  type="text"
                  required
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Ex.: Passaporte brasileiro, seguro viagem"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
                <span className="mt-1 block text-[11px] text-[var(--text-muted)]">
                  Por privacidade, não informe números completos de documentos.
                </span>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Vale para
                </span>
                <select
                  value={valePara}
                  onChange={(e) => setValePara(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                >
                  <option value="__pessoal__">Pessoal (vale para todas as viagens)</option>
                  {trips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  País (vistos, autorizações)
                </span>
                <select
                  value={paisEmissor}
                  onChange={(e) => setPaisEmissor(e.target.value)}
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
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Últimos 4 caracteres do número
                </span>
                <input
                  type="text"
                  maxLength={4}
                  autoComplete="off"
                  pattern="[A-Za-z0-9]{0,4}"
                  value={ultimos4}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^A-Za-z0-9]/g, '');
                    setUltimos4(clean.length > 4 ? clean.slice(-4) : clean);
                  }}
                  placeholder="opcional"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>
            </div>
          </div>

          {/* DATAS E PRAZOS */}
          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <SectionLabel>Datas e prazos</SectionLabel>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Emissão
                </span>
                <input
                  type="date"
                  value={emissao}
                  onChange={(e) => setEmissao(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Validade
                </span>
                <input
                  type="date"
                  value={validade}
                  onChange={(e) => setValidade(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Prazo para obter
                </span>
                <input
                  type="date"
                  value={prazoObter}
                  onChange={(e) => setPrazoObter(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Prazo estimado de aprovação
                </span>
                <input
                  type="text"
                  value={prazoAprovacao}
                  onChange={(e) => setPrazoAprovacao(e.target.value)}
                  placeholder="Ex.: até 72 h"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Custo
                </span>
                <input
                  type="text"
                  value={custoStr}
                  onChange={(e) => setCustoStr(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Moeda
                </span>
                <select
                  value={moeda}
                  onChange={(e) => setMoeda(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                >
                  {CURRENCY_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* REFERÊNCIAS */}
          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <SectionLabel>Referências</SectionLabel>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Onde está guardado
              </span>
              <input
                type="text"
                value={ondeGuardado}
                onChange={(e) => setOndeGuardado(e.target.value)}
                placeholder="Ex.: gaveta do escritório; PDF no cofre do gerenciador de senhas"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
              <span className="mt-1 block text-[11px] text-[var(--text-muted)]">
                Registre apenas o local físico ou referência externa — evite senhas ou números completos.
              </span>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Link externo (opcional — nunca armazenamos o arquivo)
              </span>
              <input
                type="url"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Fonte oficial consultada
                </span>
                <input
                  type="text"
                  value={fonteOficial}
                  onChange={(e) => setFonteOficial(e.target.value)}
                  placeholder="Ex.: site do consulado"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Data da consulta
                </span>
                <input
                  type="date"
                  value={dataConsulta}
                  onChange={(e) => setDataConsulta(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              Salvar documento
            </Button>
          </div>
        </form>
    </Modal>
  );
}
