import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DateTime } from 'luxon';
import { AppShell } from '@/components/layout/AppShell';
import { WorldAtlasMap } from '@/components/atlas/WorldAtlasMap';
import { db } from '@/db/database';
import { savePracticalInfo } from '@/db/practicalInfoActions';
import { saveRouteLine } from '@/db/routeLineActions';
import { resetToTestFixtures } from '@/test/fixtures';
import { AtlasPage } from '@/pages/AtlasPage';
import { ExploreMapPage } from '@/pages/ExploreMapPage';
import { OnTripPage } from '@/pages/OnTripPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { TripDetailPage } from '@/pages/TripDetailPage';

const mockedToPng = vi.fn().mockResolvedValue('data:image/png;base64,ZmFrZQ==');
vi.mock('html-to-image', () => ({
  toPng: (...args: unknown[]) => mockedToPng(...args),
}));

describe('Fase 10 — Inteligência, Rotas 2D/3D, Busca Ctrl+K, Modo Em viagem e Export PNG', () => {
  beforeEach(async () => {
    await resetToTestFixtures(db);
    mockedToPng.mockClear();
  });

  it('Teste 10: exibe alerta de dia fechado no roteiro e persiste "Ignorar este alerta"', async () => {
    const now = new Date().toISOString();
    await db.places.add({
      id: 'place-museo-feriado',
      nome: 'Museo del Agua',
      lat: -0.228,
      lon: -78.515,
      cityId: 'city-quito',
      countryIso2: 'EC',
      categoria: 'museu',
      situacao: 'planejada',
      prioridade: 'alta',
      tripId: 'trip-equador-colombia',
      diasFecha: ['qua'], // 2026-09-16 é quarta-feira
      links: [],
      createdAt: now,
      updatedAt: now,
    });
    await db.activities.add({
      id: 'act-museo-qua',
      tripId: 'trip-equador-colombia',
      placeId: 'place-museo-feriado',
      titulo: 'Visita Museo del Agua',
      categoria: 'museu',
      prioridade: 'alta',
      situacao: 'planejada',
      cityId: 'city-quito',
      data: '2026-09-16',
      inicio: '10:00',
      diasFecha: ['qua'],
      createdAt: now,
      updatedAt: now,
    });

    render(
      <MemoryRouter initialEntries={['/viagens/trip-equador-colombia/roteiro']}>
        <Routes>
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Visita Museo del Agua')).toBeInTheDocument();
      expect(screen.getAllByText(/Fechado neste dia \(quarta\)/i).length).toBeGreaterThanOrEqual(1);
    });

    const ignoreButtons = screen.getAllByRole('button', { name: /Ignorar este alerta/i });
    expect(ignoreButtons[0]).toBeDefined();
    fireEvent.click(ignoreButtons[0]!);

    await waitFor(async () => {
      const updated = await db.activities.get('act-museo-qua');
      expect(updated?.alertasIgnorados?.length).toBeGreaterThanOrEqual(1);
      expect(screen.queryByRole('button', { name: /Ignorar este alerta/i })).not.toBeInTheDocument();
    });
  });

  it('Teste 11: mostra sugestão "Perto deste dia" dentro de 3 km e adiciona ao roteiro', async () => {
    const now = new Date().toISOString();
    await db.places.add({
      id: 'place-cafeteria-proxima',
      nome: 'Café Galletti Centro',
      lat: -0.2195, // < 1.5 km da Basílica del Voto Nacional / Centro Histórico
      lon: -78.5085,
      cityId: 'city-quito',
      countryIso2: 'EC',
      categoria: 'cafe_bar',
      situacao: 'quero_conhecer',
      prioridade: 'alta',
      diasFecha: [],
      links: [],
      createdAt: now,
      updatedAt: now,
    });

    render(
      <MemoryRouter initialEntries={['/viagens/trip-equador-colombia/roteiro']}>
        <Routes>
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getAllByText(/Perto deste dia/i).length).toBeGreaterThanOrEqual(1);
    });

    const nearbyHeading = screen.getAllByText(/Perto deste dia/i)[0];
    expect(nearbyHeading).toBeDefined();
    const nearbySection = nearbyHeading!.closest('div');
    expect(nearbySection).not.toBeNull();
    expect(nearbySection?.textContent).toContain('Café Galletti Centro');

    const addButtons = Array.from(nearbySection!.querySelectorAll('button')).filter((btn) =>
      /Adicionar ao dia/i.test(btn.textContent ?? ''),
    );
    expect(addButtons.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(addButtons[0]!);

    await waitFor(async () => {
      const createdActs = await db.activities
        .where('tripId')
        .equals('trip-equador-colombia')
        .toArray();
      expect(
        createdActs.some((a) => a.titulo === 'Café Galletti Centro' && a.data === '2026-10-07'),
      ).toBe(true);
    });
  });

  it('Teste 12: rota salva aparece sincronizada no Atlas 2D e na aba Rotas do Explorar', async () => {
    const route = await saveRouteLine({
      nome: 'Rota Andes Sul',
      cor: '#C46D3B',
      tripId: 'trip-equador-colombia',
      coordinates: [
        [-78.51, -0.22],
        [-78.47, -0.18],
      ],
    });

    const [countries, subdivisions, cities] = await Promise.all([
      db.countries.toArray(),
      db.subdivisions.toArray(),
      db.cities.toArray(),
    ]);

    const { container } = render(
      <WorldAtlasMap
        mode="interactive"
        countries={countries}
        subdivisions={subdivisions}
        cities={cities}
        routeLines={[route]}
      />,
    );
    expect(container.querySelector(`path[data-route-id="${route.id}"]`)).not.toBeNull();

    render(
      <MemoryRouter>
        <ExploreMapPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Rotas \(1\)/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('tab', { name: /Rotas \(1\)/i }));

    await waitFor(() => {
      expect(screen.getByText('Rota Andes Sul')).toBeInTheDocument();
    });
  });

  it('Teste 14: Modo Em viagem exibe roteiro de hoje, próximo deslocamento, reserva e emergência offline', async () => {
    const todayISO = DateTime.local().toISODate() ?? new Date().toISOString().slice(0, 10);
    const now = new Date().toISOString();

    await db.trips.put({
      id: 'trip-active-now',
      nome: 'Expedição Atual Hoje',
      status: 'andamento',
      inicio: todayISO,
      fim: todayISO,
      interesses: ['Cultura'],
      caminhada: 'moderada',
      participantes: ['Viajante'],
      createdAt: now,
      updatedAt: now,
    });

    await db.activities.put({
      id: 'act-today-1',
      tripId: 'trip-active-now',
      titulo: 'Mirante da Cidade',
      categoria: 'mirante',
      prioridade: 'imperdivel',
      situacao: 'planejada',
      data: todayISO,
      inicio: '23:55',
      duracaoMin: 60,
      deslocamento: {
        origem: 'Hotel Central',
        meio: 'Táxi',
        minutos: 15,
      },
      createdAt: now,
      updatedAt: now,
    });

    await db.lodgings.put({
      id: 'lodg-today-1',
      tripId: 'trip-active-now',
      nome: 'Pousada Panorama',
      checkIn: todayISO,
      checkOut: todayISO,
      codigo: 'CONF-9988',
      situacao: 'reservada',
      createdAt: now,
      updatedAt: now,
    });

    await savePracticalInfo({
      tripId: 'trip-active-now',
      categoria: 'emergencia',
      titulo: 'Emergência Local 911',
      conteudo: 'Polícia e ambulância: 911. Consulado: +593 2 222-0000.',
    });

    render(
      <MemoryRouter>
        <OnTripPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Expedição Atual Hoje')).toBeInTheDocument();
      expect(screen.getAllByText('Mirante da Cidade').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText(/Próximo deslocamento: Hotel Central/i)).toBeInTheDocument();
    expect(screen.getByText('Pousada Panorama')).toBeInTheDocument();
    expect(screen.getByText(/CONF-9988/)).toBeInTheDocument();
    expect(screen.getByText('Emergência Local 911')).toBeInTheDocument();
  });

  it('Busca global (Ctrl+K) navega até resultados e AtlasPage exporta PNG', async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<OverviewPage />} />
            <Route path="/atlas" element={<AtlasPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Visão geral' })).toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const searchInput = await screen.findByPlaceholderText(
      /Buscar viagens, países, lugares, documentos/i,
    );
    fireEvent.change(searchInput, { target: { value: 'Brasil' } });

    await waitFor(() => {
      expect(screen.getByText('Países')).toBeInTheDocument();
    });

    unmount();

    render(
      <MemoryRouter>
        <AtlasPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Exportar imagem/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Exportar imagem/i }));

    await waitFor(() => {
      expect(mockedToPng).toHaveBeenCalledTimes(1);
    });
  });
});
