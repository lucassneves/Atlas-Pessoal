import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { resetToTestFixtures } from '@/test/fixtures';
import { TripDetailPage } from '@/pages/TripDetailPage';

describe('Fluxos da Fase 5 (Transporte, Hospedagem e Reservas)', () => {
  beforeEach(async () => {
    await resetToTestFixtures(db);
  });

  it('exibe trechos e deslocamentos locais na aba Transporte e permite cadastrar novo trecho', async () => {
    render(
      <MemoryRouter initialEntries={['/viagens/trip-equador-colombia/transporte']}>
        <Routes>
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Reservados (3)')).toBeInTheDocument();
      expect(screen.getByText(/Avianca AV 146/i)).toBeInTheDocument();
      expect(screen.getByText(/Avianca AV 1604/i)).toBeInTheDocument();
      expect(screen.getByText(/Avianca AV 1607/i)).toBeInTheDocument();
    });

    expect(screen.getByText('10 h 35 min')).toBeInTheDocument();
    expect(screen.getByText('26 h')).toBeInTheDocument();
    expect(screen.getByText('Deslocamentos no destino')).toBeInTheDocument();
    expect(screen.getByText('Aplicativo de transporte 5')).toBeInTheDocument();
    expect(screen.getByText('Caminhada 2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Novo trecho/i }));
    fireEvent.change(screen.getByPlaceholderText(/Avianca, LATAM/i), {
      target: { value: 'LATAM' },
    });
    fireEvent.change(screen.getByPlaceholderText('Rio de Janeiro'), {
      target: { value: 'Guayaquil' },
    });
    fireEvent.change(screen.getByPlaceholderText('Quito'), {
      target: { value: 'Quito' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar trecho' }));

    await waitFor(() => {
      expect(screen.getByText('Reservados (4)')).toBeInTheDocument();
      expect(screen.getByText(/LATAM — Guayaquil → Quito/i)).toBeInTheDocument();
    });
  });

  it('exibe alerta de noites descobertas na aba Hospedagem e atualiza cobertura ao cadastrar estadia', async () => {
    render(
      <MemoryRouter initialEntries={['/viagens/trip-equador-colombia/hospedagem']}>
        <Routes>
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Hostel Centro Quito')).toBeInTheDocument();
      expect(screen.getByText('Refúgio Cotopaxi')).toBeInTheDocument();
      expect(screen.getByText(/4 noites sem hospedagem registrada/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Nova hospedagem/i }));
    fireEvent.change(screen.getByPlaceholderText('Ex.: Hotel Central'), {
      target: { value: 'Selina Cuenca' },
    });
    fireEvent.change(screen.getByLabelText(/Check-in \*/i), {
      target: { value: '2026-10-12' },
    });
    fireEvent.change(screen.getByLabelText(/Check-out \*/i), {
      target: { value: '2026-10-16' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar hospedagem' }));

    await waitFor(() => {
      expect(screen.getByText('Selina Cuenca')).toBeInTheDocument();
      expect(
        screen.getByText(/Todas as 10 noites da viagem estão cobertas por hospedagem/i),
      ).toBeInTheDocument();
    });
  });

  it('consolida Transporte, Hospedagem e Roteiro na aba Reservas e abre edição da origem', async () => {
    await db.activities.update('act-basilica-voto', { situacao: 'reservada' });

    render(
      <MemoryRouter initialEntries={['/viagens/trip-equador-colombia/reservas']}>
        <Routes>
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Todas (6)')).toBeInTheDocument();
      expect(screen.getByText('Hostel Centro Quito')).toBeInTheDocument();
      expect(screen.getByText('Basílica del Voto Nacional')).toBeInTheDocument();
      expect(screen.getByText('LOC001')).toBeInTheDocument();
    });

    // Abre modal de edição do item de origem direto pela tabela Reservas
    fireEvent.click(screen.getByRole('button', { name: 'Editar Hostel Centro Quito' }));
    await waitFor(() => {
      expect(screen.getByText('Editar hospedagem')).toBeInTheDocument();
    });
  });
});
