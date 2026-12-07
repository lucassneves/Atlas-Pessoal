import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { resetToTestFixtures } from '@/test/fixtures';
import { ChecklistPage } from '@/pages/ChecklistPage';
import { DocumentsPage } from '@/pages/DocumentsPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { TripDetailPage } from '@/pages/TripDetailPage';

describe('Fluxos da Fase 6 (Documentos/Vistos, Checklist/Mala, Informações práticas e Pendências)', () => {
  beforeEach(async () => {
    await resetToTestFixtures(db);
  });

  it('exibe vistos de Equador e Colômbia e permite cadastrar documento na aba Documentos', async () => {
    render(
      <MemoryRouter initialEntries={['/viagens/trip-equador-colombia/documentos']}>
        <Routes>
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Visto e entrada nos países')).toBeInTheDocument();
      expect(screen.getByText('Equador')).toBeInTheDocument();
      expect(screen.getByText('Colômbia')).toBeInTheDocument();
      expect(screen.getByText(/Certificado de Febre Amarela/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Novo documento/i }));
    fireEvent.change(screen.getByPlaceholderText(/Passaporte brasileiro/i), {
      target: { value: 'Seguro Viagem Andes' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar documento' }));

    await waitFor(() => {
      expect(screen.getByText(/Seguro Viagem Andes/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Marcar obtido/i }));
    await waitFor(async () => {
      const docs = await db.travelDocs.where('tripId').equals('trip-equador-colombia').toArray();
      expect(docs[0]?.situacao).toBe('obtido');
    });
  });

  it('cria tarefa, adiciona item rápido na mala e aplica modelo na aba Checklist e mala', async () => {
    render(
      <MemoryRouter initialEntries={['/viagens/trip-equador-colombia/checklist']}>
        <Routes>
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Sem tarefas')).toBeInTheDocument();
    });

    // Criar tarefa manual
    fireEvent.click(screen.getByRole('button', { name: /^Tarefa$/i }));
    fireEvent.change(screen.getByPlaceholderText(/Confirmar seguro viagem/i), {
      target: { value: 'Comprar chip eSIM Equador' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar tarefa' }));

    await waitFor(() => {
      expect(screen.getByText('Comprar chip eSIM Equador')).toBeInTheDocument();
    });

    // Item rápido na mala
    const quickInput = screen.getByLabelText('Adicionar item rápido na mala');
    fireEvent.change(quickInput, { target: { value: 'Adaptador de tomada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

    await waitFor(() => {
      expect(screen.getByText('Adaptador de tomada')).toBeInTheDocument();
    });

    // Aplicar modelo na mala
    const modelButtons = screen.getAllByRole('button', { name: /Modelo ou outra viagem/i });
    expect(modelButtons[1]).toBeDefined();
    fireEvent.click(modelButtons[1]!);
    const applyBtns = screen.getAllByRole('button', { name: 'Aplicar' });
    expect(applyBtns[0]).toBeDefined();
    fireEvent.click(applyBtns[0]!);

    await waitFor(() => {
      expect(screen.getByText(/Passaporte e cópia de referência/i)).toBeInTheDocument();
    });
  });

  it('cadastra informação prática offline na aba Informações práticas', async () => {
    render(
      <MemoryRouter initialEntries={['/viagens/trip-equador-colombia/informacoes']}>
        <Routes>
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Nada registrado ainda')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Preencher/i }));
    fireEvent.change(screen.getByPlaceholderText(/Emergência ECU-911/i), {
      target: { value: 'Emergência Equador ECU-911' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Telefones úteis offline/i), {
      target: { value: 'Ligar 911 para polícia, ambulância e bombeiros.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar registro' }));

    await waitFor(() => {
      expect(screen.getByText('Emergência Equador ECU-911')).toBeInTheDocument();
    });
  });

  it('remove pendência no Dashboard quando documento é marcado como Obtido nas visões globais', async () => {
    const view = render(
      <MemoryRouter initialEntries={['/documentos']}>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/documentos" element={<DocumentsPage />} />
          <Route path="/checklist" element={<ChecklistPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/México: visto eletrônico/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Marcar obtido/i }));
    await waitFor(async () => {
      expect((await db.travelDocs.get('doc-mexico-visto'))?.situacao).toBe('obtido');
    });

    view.unmount();
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Pendências')).toBeInTheDocument();
      expect(screen.queryByText(/México: visto eletrônico/i)).not.toBeInTheDocument();
    });
  });

  it('lista, cria e conclui tarefas agrupadas por viagem no Checklist global', async () => {
    render(
      <MemoryRouter initialEntries={['/checklist']}>
        <Routes>
          <Route path="/checklist" element={<ChecklistPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Checklist' })).toBeInTheDocument();
    });

    const newTaskBtns = screen.getAllByRole('button', { name: /Nova tarefa/i });
    expect(newTaskBtns[0]).toBeDefined();
    fireEvent.click(newTaskBtns[0]!);
    fireEvent.change(screen.getByPlaceholderText(/Renovar passaporte/i), {
      target: { value: 'Separar comprovante financeiro' },
    });
    const tripSelect = screen.getByLabelText('Viagem');
    fireEvent.change(tripSelect, { target: { value: 'trip-mexico' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar tarefa' }));

    await waitFor(() => {
      expect(screen.getByText('Separar comprovante financeiro')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'México' })).toBeInTheDocument();
    });
  });
});
