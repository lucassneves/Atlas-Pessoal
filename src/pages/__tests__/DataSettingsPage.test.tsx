import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { resetToTestFixtures } from '@/test/fixtures';
import { DataSettingsPage } from '@/pages/DataSettingsPage';
import { exportDatabaseToBackupJson } from '@/services/backupService';

describe('DataSettingsPage (Backup, Importação, Persistência e Apagar tudo)', () => {
  beforeEach(async () => {
    await resetToTestFixtures(db);
  });

  it('pré-visualiza backup criptografado após digitar senha, importa e exige APAGAR na exclusão total', async () => {
    const protectedBackup = await exportDatabaseToBackupJson({
      password: 'chave-teste-123',
      database: db,
    });

    render(
      <MemoryRouter>
        <DataSettingsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Backup completo (JSON)')).toBeInTheDocument();
      expect(screen.getByText(/Exportar despesas \(CSV\)/i)).toBeInTheDocument();
    });

    // Simular upload do JSON criptografado
    const fileInput = screen.getByLabelText('Selecionar arquivo de backup JSON');
    const fakeFile = new File([protectedBackup.json], 'backup-teste.json', {
      type: 'application/json',
    });
    Object.defineProperty(fakeFile, 'text', {
      value: async () => protectedBackup.json,
    });

    fireEvent.change(fileInput, { target: { files: [fakeFile] } });

    await waitFor(() => {
      expect(
        screen.getByText(/Este arquivo está criptografado\. Informe a senha/i),
      ).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Senha para descriptografar backup'), {
      target: { value: 'chave-teste-123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear backup' }));

    await waitFor(() => {
      expect(screen.getByText('Pré-visualização do backup')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Confirmar importação' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar importação' }));
    await waitFor(() => {
      expect(screen.queryByText('Pré-visualização do backup')).not.toBeInTheDocument();
    });

    // Testar Apagar tudo com dupla confirmação
    fireEvent.click(screen.getByRole('button', { name: /Apagar tudo/i }));
    const confirmDeleteBtn = screen.getByRole('button', {
      name: 'Confirmar exclusão definitiva',
    });
    expect(confirmDeleteBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Confirmação para apagar tudo'), {
      target: { value: 'APAGAR' },
    });
    expect(confirmDeleteBtn).not.toBeDisabled();
    fireEvent.click(confirmDeleteBtn);

    await waitFor(async () => {
      expect(await db.trips.count()).toBe(0);
    });
  });
});
