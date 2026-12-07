import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { Sidebar } from '@/components/layout/Sidebar';

describe('Sidebar de navegação', () => {
  it('renderiza os itens especificados em pt-BR e omite mergulhos', () => {
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    );

    expect(screen.getByText('Visão geral')).toBeInTheDocument();
    expect(screen.getByText('Meu atlas')).toBeInTheDocument();
    expect(screen.getByText('Explorar mapa')).toBeInTheDocument();
    expect(screen.getByText('Viagens')).toBeInTheDocument();
    expect(screen.getByText('Lista de desejos')).toBeInTheDocument();
    expect(screen.getByText('Roteiros')).toBeInTheDocument();
    expect(screen.getByText('Checklist')).toBeInTheDocument();
    expect(screen.getByText('Documentos')).toBeInTheDocument();
    expect(screen.getByText('Financeiro')).toBeInTheDocument();
    expect(screen.getByText('Diário de viagem')).toBeInTheDocument();
    expect(screen.getByText('Dados e backup')).toBeInTheDocument();
    expect(screen.queryByText(/mergulh/i)).not.toBeInTheDocument();
  });
});
