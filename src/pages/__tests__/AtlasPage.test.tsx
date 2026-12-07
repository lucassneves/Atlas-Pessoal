import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { resetToTestFixtures } from '@/test/fixtures';
import { AtlasPage } from '@/pages/AtlasPage';

describe('Fluxo Meu atlas (AtlasPage)', () => {
  beforeEach(async () => {
    await resetToTestFixtures(db);
  });

  it('exibe contadores iniciais, filtra Angola e altera status para Desejo', async () => {
    render(
      <MemoryRouter>
        <AtlasPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Angola')).toBeInTheDocument();
    });

    expect(screen.getByText('6/27')).toBeInTheDocument();
    expect(screen.getByText('1/4')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText('Filtrar por nome...');
    fireEvent.change(searchInput, { target: { value: 'Angola' } });

    const angolaBtn = screen.getByRole('button', { name: 'Angola' });
    fireEvent.click(angolaBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Angola' })).toBeInTheDocument();
    });

    const desejoRadio = screen.getByRole('radio', { name: 'Desejo' });
    fireEvent.click(desejoRadio);

    await waitFor(async () => {
      const updated = await db.countries.get('AO');
      expect(updated?.status).toBe('desejo');
    });
  });
});
