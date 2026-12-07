import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NewCityModal } from '@/components/atlas/NewCityModal';
import type { Subdivision } from '@/types/models';

const MOCK_SUBDIVISIONS: Subdivision[] = [
  {
    id: 'BR-GO',
    countryIso2: 'BR',
    nome: 'Goiás',
    tipo: 'estado',
    status: 'nao_visitado',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'BR-RJ',
    countryIso2: 'BR',
    nome: 'Rio de Janeiro',
    tipo: 'estado',
    status: 'explorado',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

describe('NewCityModal comportamento inicial', () => {
  it('inicia nome e coordenadas em branco mantendo a subdivisão pré-selecionada', () => {
    render(
      <NewCityModal
        open
        countryIso2="BR"
        countryName="Brasil"
        subdivisions={MOCK_SUBDIVISIONS}
        defaultSubdivisionId="BR-GO"
        onClose={() => {}}
      />,
    );

    const nameInput = screen.getByPlaceholderText('Ex.: Fortaleza') as HTMLInputElement;
    const latInput = screen.getByLabelText(/Latitude/i) as HTMLInputElement;
    const lonInput = screen.getByLabelText(/Longitude/i) as HTMLInputElement;
    const subSelect = screen.getByLabelText(/Estado \/ nação/i) as HTMLSelectElement;

    expect(nameInput.value).toBe('');
    expect(latInput.value).toBe('');
    expect(lonInput.value).toBe('');
    expect(subSelect.value).toBe('BR-GO');
  });
});
