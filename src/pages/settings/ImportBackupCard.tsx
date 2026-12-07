import { useRef, useState } from 'react';
import { Lock, Upload } from 'lucide-react';
import { toast } from 'sonner';
import {
  importBackupData,
  inspectBackupJson,
  type BackupInspectionResult,
} from '@/services/backupService';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatTile } from './StatTile';

const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024;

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

export function ImportBackupCard() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importFilename, setImportFilename] = useState('');
  const [importRawText, setImportRawText] = useState('');
  const [importPassword, setImportPassword] = useState('');
  const [inspection, setInspection] = useState<BackupInspectionResult | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const handlePickBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImportPassword('');
    setImportFilename(file.name);

    if (file.size > MAX_BACKUP_FILE_BYTES) {
      setInspection(null);
      setImportRawText('');
      setImportError('Arquivo excede o limite de 25 MB.');
      return;
    }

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

  return (
    <Card className="space-y-3">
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
              autoComplete="current-password"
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
                <strong>Mesclar</strong> — mantém seus dados atuais e adiciona/atualiza itens do
                arquivo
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
                <strong>Substituir tudo</strong> — apaga os dados locais e restaura exatamente este
                backup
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
                setImportPassword('');
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
