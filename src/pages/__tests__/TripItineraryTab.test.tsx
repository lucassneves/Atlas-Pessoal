import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { resetToTestFixtures } from '@/test/fixtures';
import { TripDetailPage } from '@/pages/TripDetailPage';

describe('Roteiro dia a dia (TripItineraryTab)', () => {
  beforeEach(async () => {
    await resetToTestFixtures(db);
  });

  it('exibe voos com fuso, hospedagem, horários de funcionamento e link ver no mapa', async () => {
    render(
      <MemoryRouter initialEntries={['/viagens/trip-equador-colombia/roteiro']}>
        <Routes>
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Roteiro dia a dia')).toBeInTheDocument();
      expect(screen.getByText('Jardín Botánico')).toBeInTheDocument();
    });

    expect(screen.getAllByText(/Avianca AV 146/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Partida \(America\/Sao_Paulo\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Chegada \(America\/Guayaquil\)/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Noite em trânsito: Avianca AV 146/i)).toBeInTheDocument();
    expect(screen.getByText('Check-in · Hostel Centro Quito')).toBeInTheDocument();
    expect(screen.getAllByText('Hostel Centro Quito').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Funciona quarta ✓ 10:00–15:30')).toBeInTheDocument();
    expect(screen.getByText('Basílica del Voto Nacional')).toBeInTheDocument();
    expect(screen.getByText('Boa para chuva')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /ver no mapa/i }).length).toBeGreaterThan(0);
  });
});
