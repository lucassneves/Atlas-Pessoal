import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { savePlace } from '@/db/placeActivityActions';
import { resetToTestFixtures } from '@/test/fixtures';
import { ExploreMapPage } from '@/pages/ExploreMapPage';
import { TripDetailPage } from '@/pages/TripDetailPage';

describe('Pins diferenciados e organização de POIs', () => {
  beforeEach(async () => {
    await resetToTestFixtures(db);
  });

  it('filtra por coleção/categoria, alterna agrupamento e abre legenda interativa no Explorar', async () => {
    await savePlace(
      {
        nome: 'Padaria Central Quito',
        lat: -0.21,
        lon: -78.495,
        countryIso2: 'EC',
        cityId: 'city-quito',
        categoria: 'cafe_bar',
        situacao: 'quero_conhecer',
        prioridade: 'alta',
        tripId: 'trip-equador-colombia',
        itineraryDate: '__none__',
        diasFecha: [],
        links: [],
        pinColor: '#C85A28',
        pinIcon: 'coffee',
        grupo: 'Gastronomia',
      },
      db,
    );

    render(
      <MemoryRouter initialEntries={['/explorar']}>
        <Routes>
          <Route path="/explorar" element={<ExploreMapPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Meus lugares (8)')).toBeInTheDocument();
      expect(screen.getByText('Padaria Central Quito')).toBeInTheDocument();
      expect(screen.getByText('Jardín Botánico')).toBeInTheDocument();
    });

    // Organizar por coleção mostra seções agrupadas
    fireEvent.change(screen.getByLabelText('Organizar lugares'), {
      target: { value: 'grupo' },
    });
    expect(screen.getAllByText('Cultura & História').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Natureza & Mirantes').length).toBeGreaterThanOrEqual(2);

    // Filtrar por coleção "Gastronomia"
    fireEvent.change(screen.getByLabelText('Filtrar por coleção'), {
      target: { value: 'Gastronomia' },
    });
    await waitFor(() => {
      expect(screen.getByText('Meus lugares (1)')).toBeInTheDocument();
      expect(screen.getByText('Padaria Central Quito')).toBeInTheDocument();
      expect(screen.queryByText('Jardín Botánico')).not.toBeInTheDocument();
    });

    // Limpar filtros e testar Legenda interativa
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    await waitFor(() => {
      expect(screen.getByText('Meus lugares (8)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Legenda' }));
    expect(screen.getByText('Legenda de pins')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Café ou bar/i }));
    await waitFor(() => {
      expect(screen.getByText('Meus lugares (1)')).toBeInTheDocument();
      expect(screen.getByText('Padaria Central Quito')).toBeInTheDocument();
    });
  });

  it('edita cor, ícone e coleção no PlaceFormModal e organiza lugares na aba da viagem', async () => {
    render(
      <MemoryRouter initialEntries={['/viagens/trip-equador-colombia/lugares']}>
        <Routes>
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Teleférico Cable Car')).toBeInTheDocument();
    });

    // Agrupar por coleção na aba Lugares da viagem
    fireEvent.change(screen.getByLabelText('Agrupar lugares por'), {
      target: { value: 'grupo' },
    });
    expect(screen.getByRole('heading', { name: 'Natureza & Mirantes' })).toBeInTheDocument();

    // Abrir edição de um lugar e customizar pin + coleção
    fireEvent.click(screen.getByLabelText('Editar Teleférico Cable Car'));
    expect(screen.getByText('Estilo do pin e organização')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Ex\.: Gastronomia/i), {
      target: { value: 'Imperdíveis' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cor Azul mar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fotografia' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(async () => {
      const updated = await db.places.get('place-teleferico-quito');
      expect(updated?.grupo).toBe('Imperdíveis');
      expect(updated?.pinColor).toBe('#0E86A8');
      expect(updated?.pinIcon).toBe('camera');
    });

    expect(screen.getByRole('heading', { name: 'Imperdíveis' })).toBeInTheDocument();
  });
});
