import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { resetToTestFixtures } from '@/test/fixtures';
import { FinancePage } from '@/pages/FinancePage';
import { TripDetailPage } from '@/pages/TripDetailPage';

describe('Fluxos da Fase 7 (Financeiro da viagem e Financeiro global)', () => {
  beforeEach(async () => {
    await resetToTestFixtures(db);
  });

  it('exibe KPIs, despesas previstas e permite confirmar pagamento e orçamento detalhado na viagem', async () => {
    render(
      <MemoryRouter initialEntries={['/viagens/trip-equador-colombia/financeiro']}>
        <Routes>
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Previsto × realizado')).toBeInTheDocument();
      expect(screen.getByText('Museo Templo del Sol')).toBeInTheDocument();
      expect(screen.getByText('Mitad del Mundo')).toBeInTheDocument();
    });

    // Marcar Museo Templo del Sol como Pago com valor real
    fireEvent.click(screen.getByLabelText('Marcar pago Museo Templo del Sol'));
    expect(screen.getByText('Confirmar pagamento (valor real)')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('0,00'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pagamento' }));

    await waitFor(async () => {
      const updated = await db.expenses.get('exp-templo-sol');
      expect(updated?.status).toBe('pago');
      expect(updated?.valorOriginal.valor).toBe(5);
    });

    // Adicionar linha ao Orçamento detalhado
    fireEvent.click(screen.getByRole('button', { name: /Linha/i }));
    fireEvent.change(screen.getByPlaceholderText('Ex.: 1200,00'), {
      target: { value: '1500' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar linha' }));

    await waitFor(async () => {
      const lines = await db.budgetLines.where('tripId').equals('trip-equador-colombia').toArray();
      expect(lines).toHaveLength(1);
      expect(lines[0]?.orcado).toBe(1500);
    });
  });

  it('consolida viagens, gastos fora de viagens e listas personalizadas no Financeiro global', async () => {
    render(
      <MemoryRouter initialEntries={['/financeiro']}>
        <Routes>
          <Route path="/financeiro" element={<FinancePage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Financeiro' })).toBeInTheDocument();
      expect(screen.getByText('Por viagem — orçamento × custo real')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Equador e Colômbia' })).toBeInTheDocument();
    });

    // Cadastrar gasto fora de viagem
    fireEvent.click(screen.getByRole('button', { name: /Lançar gasto/i }));
    fireEvent.change(screen.getByPlaceholderText(/Jantar no centro histórico/i), {
      target: { value: 'Mochila 40L de bordo' },
    });
    fireEvent.change(screen.getByPlaceholderText('0,00'), {
      target: { value: '450' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar despesa' }));

    await waitFor(() => {
      expect(screen.getByText('Mochila 40L de bordo')).toBeInTheDocument();
    });

    // Abrir Categorias e pagamentos e adicionar nova categoria
    fireEvent.click(screen.getByRole('button', { name: /Categorias e pagamentos/i }));
    fireEvent.change(screen.getByPlaceholderText(/Nova categoria/i), {
      target: { value: 'Gorjetas' },
    });
    const addBtns = screen.getAllByRole('button', { name: 'Adicionar' });
    expect(addBtns[0]).toBeDefined();
    fireEvent.click(addBtns[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar listas' }));

    await waitFor(async () => {
      const settings = await db.settings.get('singleton');
      expect(settings?.expenseCategories).toContain('Gorjetas');
    });
  });
});
