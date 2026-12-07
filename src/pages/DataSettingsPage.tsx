import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Calendar,
  Compass,
  Database,
  Download,
  FileSpreadsheet,
  Home,
  Lock,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { db, SCHEMA_VERSION } from '@/db/database';
import { useTheme } from '@/hooks/useTheme';
import {
  clearAllUserData,
  estimateBackupSizeBytes,
  exportDatabaseToBackupJson,
  importBackupData,
  inspectBackupJson,
  isBackupReminderDue,
  type BackupInspectionResult,
} from '@/services/backupService';
import {
  buildExpensesCsv,
  buildTripIcs,
  downloadTextFile,
} from '@/services/exportService';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { ThemePreference } from '@/types/models';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/format';

function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return 'Calculando…';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function readSelectedFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo selecionado.'));
    reader.readAsText(file);
  });
}

export function DataSettingsPage() {
  const settings = useLiveQuery(() => db.settings.get('singleton'));
  const trips = useLiveQuery(() => db.trips.orderBy('nome').toArray(), [], []);
  const { preference, setTheme } = useTheme();

  const [casaNome, setCasaNome] = useState('');
  const [casaLat, setCasaLat] = useState('');
  const [casaLon, setCasaLon] = useState('');
  const [limiteDiaCargaH, setLimiteDiaCargaH] = useState('10');
  const [raioSugestaoKm, setRaioSugestaoKm] = useState('3');
  const [modoEmViagem, setModoEmViagem] = useState('auto');
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [estimatedSizeBytes, setEstimatedSizeBytes] = useState<number | null>(null);

  // Backup Export
  const [protectWithPassword, setProtectWithPassword] = useState(false);
  const [exportPassword, setExportPassword] = useState('');
  const [exportPasswordConfirm, setExportPasswordConfirm] = useState('');
  const [exporting, setExporting] = useState(false);

  // Backup Import
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importFilename, setImportFilename] = useState('');
  const [importRawText, setImportRawText] = useState('');
  const [importPassword, setImportPassword] = useState('');
  const [inspection, setInspection] = useState<BackupInspectionResult | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  // Exportações CSV & ICS
  const [csvTripId, setCsvTripId] = useState('');
  const [icsTripId, setIcsTripId] = useState('');

  // Apagar tudo
  const [wipeStepOpen, setWipeStepOpen] = useState(false);
  const [wipeConfirmText, setWipeConfirmText] = useState('');

  const counts = useLiveQuery(async () => {
    const [countries, subdivisions, cities, tripsCount, places, activities, docs, expenses] =
      await Promise.all([
        db.countries.count(),
        db.subdivisions.count(),
        db.cities.count(),
        db.trips.count(),
        db.places.count(),
        db.activities.count(),
        db.travelDocs.count(),
        db.expenses.count(),
      ]);
    return { countries, subdivisions, cities, trips: tripsCount, places, activities, docs, expenses };
  });

  useEffect(() => {
    if (!settings) return;
    setCasaNome(settings.casa.nome);
    setCasaLat(String(settings.casa.lat));
    setCasaLon(String(settings.casa.lon));
    setLimiteDiaCargaH(String(settings.limiteDiaCargaH ?? 10));
    setRaioSugestaoKm(String(settings.raioSugestaoKm ?? 3));
    setModoEmViagem(settings.modoEmViagem ?? 'auto');
  }, [settings]);

  useEffect(() => {
    if (!icsTripId && trips.length > 0) {
      setIcsTripId(trips[0].id);
    }
  }, [trips, icsTripId]);

  useEffect(() => {
    if (navigator.storage?.persisted) {
      navigator.storage.persisted().then(setPersisted).catch(() => setPersisted(null));
    }

    const computeSize = async () => {
      try {
        if (navigator.storage?.estimate) {
          const est = await navigator.storage.estimate();
          if (typeof est.usage === 'number' && est.usage > 0) {
            setEstimatedSizeBytes(est.usage);
            return;
          }
        }
      } catch {
        // Fallback abaixo
      }
      const bytes = await estimateBackupSizeBytes();
      setEstimatedSizeBytes(bytes);
    };

    void computeSize();
  }, [counts]);

  const reminder = useMemo(() => isBackupReminderDue(settings), [settings]);

  const handleSaveHome = async (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(casaLat.replace(',', '.'));
    const lon = Number(casaLon.replace(',', '.'));
    if (!casaNome.trim() || Number.isNaN(lat) || Number.isNaN(lon)) {
      toast.error('Informe nome, latitude e longitude válidos.');
      return;
    }

    await db.settings.update('singleton', {
      casa: { nome: casaNome.trim(), lat, lon },
      updatedAt: new Date().toISOString(),
    });
    toast.success('Localização de casa atualizada.');
  };

  const handleSaveSmartSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const hours = Number(limiteDiaCargaH.replace(',', '.'));
    const radius = Number(raioSugestaoKm.replace(',', '.'));
    if (Number.isNaN(hours) || hours < 1 || hours > 24) {
      toast.error('Limite de horas por dia deve ficar entre 1 e 24 h.');
      return;
    }
    if (Number.isNaN(radius) || radius < 0.5 || radius > 50) {
      toast.error('Raio de sugestão deve ficar entre 0,5 e 50 km.');
      return;
    }

    await db.settings.update('singleton', {
      limiteDiaCargaH: hours,
      raioSugestaoKm: radius,
      modoEmViagem,
      updatedAt: new Date().toISOString(),
    });
    toast.success('Preferências de roteiro e modo Em viagem salvas.');
  };

  const handleRequestPersistence = async () => {
    if (!navigator.storage?.persist) {
      toast.info('Seu navegador não expõe a API navigator.storage.persist().');
      return;
    }
    const granted = await navigator.storage.persist();
    setPersisted(granted);
    if (granted) {
      toast.success('Armazenamento persistente ativado neste aparelho.');
    } else {
      toast.info('O navegador manteve armazenamento padrão. Faça backups JSON regulares.');
    }
  };

  const handleExportJson = async () => {
    if (protectWithPassword) {
      if (exportPassword.trim().length < 4) {
        toast.error('Informe uma senha com pelo menos 4 caracteres.');
        return;
      }
      if (exportPassword !== exportPasswordConfirm) {
        toast.error('A confirmação da senha não confere.');
        return;
      }
    }

    setExporting(true);
    try {
      const result = await exportDatabaseToBackupJson({
        password: protectWithPassword ? exportPassword : undefined,
      });
      downloadTextFile(result.json, result.filename, 'application/json;charset=utf-8');
      setExportPassword('');
      setExportPasswordConfirm('');
      toast.success(
        result.encrypted
          ? 'Backup criptografado (AES-GCM) exportado.'
          : 'Backup completo JSON exportado.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao exportar backup.');
    } finally {
      setExporting(false);
    }
  };

  const handlePickBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportPassword('');
    setImportFilename(file.name);

    try {
      const raw = await readSelectedFileText(file);
      setImportRawText(raw);
      const res = await inspectBackupJson(raw);
      setInspection(res);
    } catch (err) {
      setInspection(null);
      setImportError(err instanceof Error ? err.message : 'Arquivo inválido.');
    }
  };

  const handleUnlockEncryptedBackup = async () => {
    if (!importRawText) return;
    setImportError(null);
    try {
      const res = await inspectBackupJson(importRawText, importPassword);
      setInspection(res);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Senha incorreta.');
    }
  };

  const handleConfirmImport = async () => {
    if (!inspection || inspection.status !== 'ready') return;
    setImporting(true);
    try {
      await importBackupData(inspection.data, importMode);
      toast.success(
        importMode === 'replace'
          ? 'Dados substituídos pelo backup com sucesso.'
          : 'Backup mesclado aos dados atuais com sucesso.',
      );
      setInspection(null);
      setImportRawText('');
      setImportFilename('');
      setImportPassword('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao importar backup.');
    } finally {
      setImporting(false);
    }
  };

  const handleExportCsv = async () => {
    const [allExpenses, allTrips, allCities] = await Promise.all([
      db.expenses.toArray(),
      db.trips.toArray(),
      db.cities.toArray(),
    ]);
    const filtered = csvTripId
      ? allExpenses.filter((e) => e.tripId === csvTripId)
      : allExpenses;

    const csv = buildExpensesCsv(filtered, allTrips, allCities);
    const slug = new Date().toISOString().slice(0, 10);
    downloadTextFile(csv, `atlas-pessoal-despesas-${slug}.csv`, 'text/csv;charset=utf-8');
    toast.success(`CSV exportado (${filtered.length} lançamentos).`);
  };

  const handleExportIcs = async () => {
    const trip = trips.find((t) => t.id === icsTripId);
    if (!trip) {
      toast.info('Selecione uma viagem para exportar o calendário .ics.');
      return;
    }

    const [activities, legs, lodgings, cities] = await Promise.all([
      db.activities.where('tripId').equals(trip.id).toArray(),
      db.transportLegs.where('tripId').equals(trip.id).toArray(),
      db.lodgings.where('tripId').equals(trip.id).toArray(),
      db.cities.toArray(),
    ]);

    const ics = buildTripIcs(trip, activities, legs, lodgings, cities);
    const safeName = trip.nome
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '');
    downloadTextFile(ics, `${safeName || 'viagem'}.ics`, 'text/calendar;charset=utf-8');
    toast.success(`Calendário .ics de "${trip.nome}" exportado.`);
  };

  const handleWipeAll = async () => {
    if (wipeConfirmText.trim().toUpperCase() !== 'APAGAR') return;
    await clearAllUserData();
    setWipeStepOpen(false);
    setWipeConfirmText('');
    toast.success('Todos os dados pessoais foram apagados deste navegador.');
  };

  const themes: { value: ThemePreference; label: string }[] = [
    { value: 'auto', label: 'Automático (sistema)' },
    { value: 'claro', label: 'Claro (pergaminho)' },
    { value: 'escuro', label: 'Escuro (noturno)' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dados e backup"
        subtitle="Backup completo com criptografia opcional, exportações CSV e .ics, armazenamento local e preferências."
      />

      {reminder.due && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-[var(--text-primary)]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            Seu último backup completo foi há <strong>{reminder.daysSince} dias</strong>.
            Recomendamos exportar uma nova cópia JSON para manter seus dados protegidos.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Coluna Esquerda: Backup JSON + Exportações */}
        <div className="lg:col-span-7 space-y-5">
          <Card className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-semibold flex items-center gap-2">
                <Database className="h-4.5 w-4.5 text-[var(--primary)]" aria-hidden="true" />
                Backup completo (JSON)
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="reserved">Schema v{SCHEMA_VERSION}</Badge>
                {settings?.backupProtegido && (
                  <Badge variant="done">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Último protegido
                  </Badge>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 text-xs text-[var(--text-secondary)] space-y-1">
              <p>
                <strong>Último backup:</strong>{' '}
                {settings?.ultimoBackup
                  ? formatDateTime(settings.ultimoBackup)
                  : 'Nenhum backup exportado ainda'}
              </p>
              <p className="text-[var(--text-muted)]">
                Para mover entre PC e celular, exporte o arquivo JSON em um aparelho e importe no
                outro (esta versão não sincroniza automaticamente pela nuvem).
              </p>
            </div>

            {/* Exportar */}
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Exportar tudo</h3>

              <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={protectWithPassword}
                  onChange={(e) => setProtectWithPassword(e.target.checked)}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
                Proteger com senha (criptografia AES-GCM + PBKDF2)
              </label>

              {protectWithPassword && (
                <div className="space-y-2.5 rounded-xl border border-[var(--chip-alert-fg)]/25 bg-[var(--chip-alert-bg)]/35 p-3">
                  <p className="text-[11px] text-[var(--text-primary)]">
                    A senha <strong>nunca</strong> é armazenada. Se você esquecer a senha, o backup
                    criptografado não poderá ser recuperado.
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="password"
                      value={exportPassword}
                      onChange={(e) => setExportPassword(e.target.value)}
                      placeholder="Senha (mín. 4 caracteres)"
                      aria-label="Senha do backup"
                      className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
                    />
                    <input
                      type="password"
                      value={exportPasswordConfirm}
                      onChange={(e) => setExportPasswordConfirm(e.target.value)}
                      placeholder="Confirmar senha"
                      aria-label="Confirmar senha do backup"
                      className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}

              <Button onClick={() => void handleExportJson()} disabled={exporting}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {exporting ? 'Gerando backup…' : 'Exportar backup JSON'}
              </Button>
            </div>

            {/* Importar */}
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Importar backup</h3>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{importFilename || 'Selecionar arquivo .json'}</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => void handlePickBackupFile(e)}
                    aria-label="Selecionar arquivo de backup JSON"
                    className="sr-only"
                  />
                </label>
              </div>

              {importError && (
                <p role="alert" className="text-xs font-medium text-[var(--chip-alert-fg)]">
                  {importError}
                </p>
              )}

              {inspection?.status === 'needs_password' && (
                <div className="space-y-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                    <Lock className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                    Este arquivo está criptografado. Informe a senha para visualizar o conteúdo:
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={importPassword}
                      onChange={(e) => setImportPassword(e.target.value)}
                      placeholder="Senha do backup"
                      aria-label="Senha para descriptografar backup"
                      className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleUnlockEncryptedBackup()}
                    >
                      Desbloquear backup
                    </Button>
                  </div>
                </div>
              )}

              {inspection?.status === 'ready' && (
                <div className="space-y-3 rounded-xl border border-[var(--primary)]/35 bg-[var(--bg-subtle)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                      Pré-visualização do backup
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="neutral">Esquema v{inspection.schemaVersion}</Badge>
                      {inspection.migratedFromVersion !== undefined && (
                        <Badge variant="planning">
                          Migrado de v{inspection.migratedFromVersion}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <StatTile label="Viagens" value={inspection.counts.trips} />
                    <StatTile label="Cidades" value={inspection.counts.cities} />
                    <StatTile label="Lugares" value={inspection.counts.places} />
                    <StatTile label="Atividades" value={inspection.counts.activities} />
                    <StatTile label="Documentos" value={inspection.counts.travelDocs} />
                    <StatTile label="Despesas" value={inspection.counts.expenses} />
                    <StatTile label="Memórias" value={inspection.counts.memories} />
                    <StatTile label="Desejos" value={inspection.counts.wishes} />
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="backup-import-mode"
                        checked={importMode === 'merge'}
                        onChange={() => setImportMode('merge')}
                        className="accent-[var(--primary)]"
                      />
                      <span>
                        <strong>Mesclar</strong> — mantém seus dados atuais e adiciona/atualiza itens
                        do arquivo
                      </span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="backup-import-mode"
                        checked={importMode === 'replace'}
                        onChange={() => setImportMode('replace')}
                        className="accent-[var(--primary)]"
                      />
                      <span>
                        <strong>Substituir tudo</strong> — apaga os dados locais e restaura exatamente
                        este backup
                      </span>
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => void handleConfirmImport()}
                      disabled={importing}
                    >
                      {importing ? 'Importando…' : 'Confirmar importação'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setInspection(null);
                        setImportRawText('');
                        setImportFilename('');
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Exportações CSV e Calendário .ics */}
          <Card className="space-y-4">
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
              Exportar planilhas e calendário
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3.5">
                <SectionLabel>Despesas em CSV</SectionLabel>
                <select
                  aria-label="Filtrar viagens para exportar CSV"
                  value={csvTripId}
                  onChange={(e) => setCsvTripId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
                >
                  <option value="">Todas as despesas</option>
                  {trips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
                <Button variant="secondary" size="sm" onClick={() => void handleExportCsv()}>
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  Exportar despesas (CSV)
                </Button>
              </div>

              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3.5">
                <SectionLabel>Calendário por viagem (.ics)</SectionLabel>
                <select
                  aria-label="Selecionar viagem para exportar calendário"
                  value={icsTripId}
                  onChange={(e) => setIcsTripId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
                >
                  {trips.length === 0 && <option value="">Nenhuma viagem</option>}
                  {trips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
                <Button variant="secondary" size="sm" onClick={() => void handleExportIcs()}>
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  Exportar calendário (.ics)
                </Button>
              </div>
            </div>
          </Card>
        </div>

        {/* Coluna Direita: Banco local, Aparência, Casa e Zona de Risco */}
        <div className="lg:col-span-5 space-y-5">
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold">Banco local (IndexedDB)</h2>
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Tamanho est.: {formatBytes(estimatedSizeBytes)}
              </span>
            </div>

            {counts && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <StatTile label="Países/territ." value={counts.countries} />
                <StatTile label="Subdivisões" value={counts.subdivisions} />
                <StatTile label="Cidades" value={counts.cities} />
                <StatTile label="Viagens" value={counts.trips} />
                <StatTile label="Lugares/Pins" value={counts.places} />
                <StatTile label="Atividades" value={counts.activities} />
                <StatTile label="Documentos" value={counts.docs} />
                <StatTile label="Despesas" value={counts.expenses} />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
              <div className="text-xs text-[var(--text-secondary)]">
                <p className="font-medium">Armazenamento persistente</p>
                <p className="text-[var(--text-muted)]">
                  {persisted === true
                    ? 'Ativo (protegido contra limpeza automática)'
                    : persisted === false
                      ? 'Padrão (recomendado ativar abaixo)'
                      : 'Indisponível neste ambiente'}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => void handleRequestPersistence()}>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Solicitar persistência
              </Button>
            </div>

            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              {!wipeStepOpen && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="danger" size="sm" onClick={() => setWipeStepOpen(true)}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Apagar tudo
                  </Button>
                </div>
              )}

              {wipeStepOpen && (
                <div className="space-y-2.5 rounded-xl border border-[var(--chip-alert-fg)]/40 bg-[var(--chip-alert-bg)]/45 p-3.5 text-xs">
                  <p className="flex items-start gap-2 font-medium text-[var(--chip-alert-fg)]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    Esta ação remove todas as viagens, lugares, documentos, despesas e memórias
                    deste aparelho. Digite <strong>APAGAR</strong> para confirmar:
                  </p>
                  <input
                    type="text"
                    value={wipeConfirmText}
                    onChange={(e) => setWipeConfirmText(e.target.value)}
                    placeholder="Digite APAGAR"
                    aria-label="Confirmação para apagar tudo"
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={wipeConfirmText.trim().toUpperCase() !== 'APAGAR'}
                      onClick={() => void handleWipeAll()}
                    >
                      Confirmar exclusão definitiva
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setWipeStepOpen(false);
                        setWipeConfirmText('');
                      }}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </Card>

          <Card className="space-y-3">
            <h2 className="font-serif text-lg font-semibold">Aparência</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Escolha entre o modo pergaminho claro, modo escuro ou seguir o sistema operacional.
            </p>
            <div className="flex flex-wrap gap-2">
              {themes.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => {
                    setTheme(item.value);
                    toast.success(`Tema alterado para: ${item.label}`);
                  }}
                  className={cn(
                    'rounded-full px-3.5 py-2 text-xs font-medium transition cursor-pointer',
                    preference === item.value
                      ? 'bg-[var(--primary)] text-white'
                      : 'border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)]',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <form onSubmit={(e) => void handleSaveHome(e)} className="space-y-3">
              <h2 className="font-serif text-lg font-semibold flex items-center gap-2">
                <Home className="h-4.5 w-4.5 text-[var(--primary)]" aria-hidden="true" />
                Minha casa (ponto de partida)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Usada para calcular a distância geodésica dos lugares no mapa.
              </p>

              <label className="block">
                <SectionLabel className="mb-1">Cidade / nome</SectionLabel>
                <input
                  type="text"
                  value={casaNome}
                  onChange={(e) => setCasaNome(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <SectionLabel className="mb-1">Latitude</SectionLabel>
                  <input
                    type="text"
                    value={casaLat}
                    onChange={(e) => setCasaLat(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <SectionLabel className="mb-1">Longitude</SectionLabel>
                  <input
                    type="text"
                    value={casaLon}
                    onChange={(e) => setCasaLon(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <div className="pt-1">
                <Button type="submit" size="sm">
                  Salvar localização
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <form onSubmit={(e) => void handleSaveSmartSettings(e)} className="space-y-3">
              <h2 className="font-serif text-lg font-semibold flex items-center gap-2">
                <Compass className="h-4.5 w-4.5 text-[var(--primary)]" aria-hidden="true" />
                Roteiro inteligente e Modo Em viagem
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Ajuste quando exibir alertas de carga diária, distância das sugestões próximas e
                comportamento do painel Em viagem.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <SectionLabel className="mb-1">Limite dia intenso (h)</SectionLabel>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    step={0.5}
                    value={limiteDiaCargaH}
                    onChange={(e) => setLimiteDiaCargaH(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <SectionLabel className="mb-1">Raio sugestões (km)</SectionLabel>
                  <input
                    type="number"
                    min={0.5}
                    max={50}
                    step={0.5}
                    value={raioSugestaoKm}
                    onChange={(e) => setRaioSugestaoKm(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <label className="block">
                <SectionLabel className="mb-1">Modo Em viagem</SectionLabel>
                <select
                  value={modoEmViagem}
                  onChange={(e) => setModoEmViagem(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                >
                  <option value="auto">Automático (pela data da viagem)</option>
                  <option value="off">Desativado</option>
                  {trips
                    .filter((t) => t.status !== 'cancelada')
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        Forçar viagem: {t.nome}
                      </option>
                    ))}
                </select>
              </label>

              <div className="pt-1">
                <Button type="submit" size="sm">
                  Salvar preferências
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2">
      <p className="font-serif text-lg font-semibold text-[var(--text-primary)]">{value}</p>
      <p className="text-[11px] text-[var(--text-muted)]">{label}</p>
    </div>
  );
}
