import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db/database';
import { resetToTestFixtures } from '@/test/fixtures';
import { DiaryPage } from '@/pages/DiaryPage';
import { TripDetailPage } from '@/pages/TripDetailPage';
import { WishesPage } from '@/pages/WishesPage';

describe('Fluxos da Fase 8 (Diário pós-viagem, Diário global e Lista de desejos)', () => {
  beforeEach(async () => {
    await resetToTestFixtures(db);
  });

  it('exibe Resumo pós-viagem com atividades realizadas, impressão e cria memória favorita refletida no Diário global', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    const view = render(
      <MemoryRouter initialEntries={['/viagens/trip-equador-colombia/diario']}>
        <Routes>
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Resumo pós-viagem' })).toBeInTheDocument();
      expect(screen.getByText(/Atividades realizadas 6/i)).toBeInTheDocument();
      expect(screen.getByText('Avaliação pessoal')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Imprimir \/ PDF/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();

    // Escrever avaliação pós-viagem
    fireEvent.click(screen.getByRole('button', { name: /Escrever avaliação/i }));
    fireEvent.click(screen.getByRole('button', { name: '5 estrelas' }));
    fireEvent.change(screen.getByPlaceholderText(/O que foi inesquecível/i), {
      target: { value: 'Andes e centro histórico sensacionais!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar avaliação' }));

    await waitFor(() => {
      expect(screen.getByText('Andes e centro histórico sensacionais!')).toBeInTheDocument();
    });

    // Criar nova memória favorita
    fireEvent.click(await screen.findByRole('button', { name: /Nova memória/i }));
    fireEvent.change(screen.getByPlaceholderText(/Pôr do sol no Teleférico/i), {
      target: { value: 'Café quente após a neblina do Cotopaxi' },
    });
    fireEvent.change(screen.getByPlaceholderText(/O que aconteceu, cheiros/i), {
      target: { value: 'Lareira acesa no refúgio enquanto nevava do lado de fora.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Marcar como memória favorita/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar memória' }));

    await waitFor(() => {
      expect(screen.getByText(/Memórias favoritas 1 de 1 memórias/i)).toBeInTheDocument();
      expect(screen.getByText('Café quente após a neblina do Cotopaxi')).toBeInTheDocument();
    });

    // Conferir no Diário global com filtro Só favoritas
    view.unmount();
    render(
      <MemoryRouter initialEntries={['/diario']}>
        <Routes>
          <Route path="/diario" element={<DiaryPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Café quente após a neblina do Cotopaxi')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText(/Só favoritas/i));
    expect(screen.getByText('Café quente após a neblina do Cotopaxi')).toBeInTheDocument();
  });

  it('cadastra desejos na Lista de desejos, sincroniza atlas e compara destinos e épocas', async () => {
    render(
      <MemoryRouter initialEntries={['/desejos']}>
        <Routes>
          <Route path="/desejos" element={<WishesPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Sua lista está vazia')).toBeInTheDocument();
    });

    // Primeiro desejo: Nova Zelândia
    fireEvent.click(screen.getByRole('button', { name: /Adicionar o primeiro/i }));
    fireEvent.change(screen.getByPlaceholderText(/Cerejeiras em Kyoto/i), {
      target: { value: 'Ilha Sul da Nova Zelândia' },
    });
    const countrySelects = screen.getAllByRole('combobox');
    expect(countrySelects[1]).toBeDefined();
    fireEvent.change(countrySelects[1]!, { target: { value: 'NZ' } });
    fireEvent.change(screen.getByPlaceholderText(/Abril–Maio/i), {
      target: { value: 'Março–Abril' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Ex\.: 12000/i), {
      target: { value: '18000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar desejo' }));

    await waitFor(() => {
      expect(screen.getByText('Ilha Sul da Nova Zelândia')).toBeInTheDocument();
      expect(screen.getByText('Março–Abril')).toBeInTheDocument();
    });

    // Segundo desejo: Islândia (marca IS como desejo no atlas)
    fireEvent.click(screen.getByRole('button', { name: /Novo desejo/i }));
    fireEvent.change(screen.getByPlaceholderText(/Cerejeiras em Kyoto/i), {
      target: { value: 'Ring Road na Islândia' },
    });
    const selects2 = screen.getAllByRole('combobox');
    expect(selects2[1]).toBeDefined();
    fireEvent.change(selects2[1]!, { target: { value: 'IS' } });
    fireEvent.change(screen.getByPlaceholderText(/Abril–Maio/i), {
      target: { value: 'Setembro–Outubro' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar desejo' }));

    await waitFor(() => {
      expect(screen.getByText('Ring Road na Islândia')).toBeInTheDocument();
    });

    // Abrir comparação entre destinos
    fireEvent.click(screen.getByRole('button', { name: /Comparar destinos/i }));
    expect(screen.getByText('Comparação entre destinos e épocas')).toBeInTheDocument();
    expect(screen.getAllByText('Ilha Sul da Nova Zelândia').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Ring Road na Islândia').length).toBeGreaterThanOrEqual(2);
  });
});
