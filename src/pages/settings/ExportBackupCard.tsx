import { useState } from 'react';
import { Database, Download, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { SCHEMA_VERSION } from '@/db/database';
import {
  exportDatabaseToBackupJson,
  markBackupCompleted,
} from '@/services/backupService';
import { downloadTextFile } from '@/services/exportService';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { Settings } from '@/types/models';
import { formatDateTime } from '@/utils/format';

const MIN_BACKUP_PASSWORD_LENGTH = 8;

interface ExportBackupCardProps {
  settings?: Settings;
}

export function ExportBackupCard({ settings }: ExportBackupCardProps) {
  const [protectWithPassword, setProtectWithPassword] = useState(false);
  const [exportPassword, setExportPassword] = useState('');
  const [exportPasswordConfirm, setExportPasswordConfirm] = useState('');
  const [exporting, setExporting] = useState(false);

  const handleExportJson = async () => {
    if (protectWithPassword) {
      if (exportPassword.length < MIN_BACKUP_PASSWORD_LENGTH) {
        toast.error(
          `Informe uma senha com pelo menos ${MIN_BACKUP_PASSWORD_LENGTH} caracteres.`,
        );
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
      await markBackupCompleted(result.exportedAt, result.encrypted);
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

  return (
    <Card className="space-y-4">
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
          Para mover entre PC e celular, exporte o arquivo JSON em um aparelho e importe no outro
          (esta versão não sincroniza automaticamente pela nuvem).
        </p>
      </div>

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
                autoComplete="new-password"
                value={exportPassword}
                onChange={(e) => setExportPassword(e.target.value)}
                placeholder={`Senha (mín. ${MIN_BACKUP_PASSWORD_LENGTH} caracteres)`}
                aria-label="Senha do backup"
                className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
              />
              <input
                type="password"
                autoComplete="new-password"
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
    </Card>
  );
}
