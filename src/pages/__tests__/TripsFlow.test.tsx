import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { resetToTestFixtures } from '@/test/fixtures';
import { TripDetailPage } from '@/pages/TripDetailPage';
import { TripsPage } from '@/pages/TripsPage';

describe('Fluxo de Viagens (TripsPage -> TripDetailPage)', () => {
  beforeEach(async () => {
    await resetToTestFixtures(db);
  });

  it('cria nova viagem, adiciona destino e atualiza Percurso e Ficha básica', async () => {
    render(
      <MemoryRouter initialEntries={['/viagens']}>
        <Routes>
          <Route path="/viagens" element={<TripsPage />} />
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Equador e Colômbia')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Nova viagem/i }));

    fireEvent.change(screen.getByPlaceholderText('Ex.: Equador e Colômbia'), {
      target: { value: 'Japão 2027' },
    });
    fireEvent.change(screen.getByLabelText(/^Início$/i), {
      target: { value: '2027-04-01' },
    });
    fireEvent.change(screen.getByLabelText(/^Término$/i), {
      target: { value: '2027-04-12' },
    });
    fireEvent.change(screen.getByPlaceholderText(/O que você deseja viver/i), {
      target: { value: 'Ver as cerejeiras em Kyoto e Tóquio.' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Criar viagem' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Japão 2027' })).toBeInTheDocument();
      expect(screen.getByText('Ficha básica 2/4')).toBeInTheDocument();
    });

    // Ir para aba Destinos e adicionar Tóquio
    fireEvent.click(screen.getByRole('link', { name: 'Destinos' }));

    await waitFor(() => {
      expect(screen.getByText('Destinos da viagem')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Adicionar o primeiro destino/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Nova cidade' }));

    const countrySelect = screen.getByLabelText(/País \*/i);
    fireEvent.change(countrySelect, { target: { value: 'JP' } });
    fireEvent.change(screen.getByPlaceholderText('Ex.: Baños'), {
      target: { value: 'Tóquio' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => {
      expect(screen.getByText(/Tóquio, Japão/i)).toBeInTheDocument();
    });

    // Voltar para Resumo e confirmar Percurso + Ficha básica 3/4
    fireEvent.click(screen.getByRole('link', { name: 'Resumo' }));

    await waitFor(() => {
      expect(screen.getByText('Ficha básica 3/4')).toBeInTheDocument();
      expect(screen.getByText(/Tóquio, Japão/i)).toBeInTheDocument();
    });
  });
});
