import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { beforeEach, describe, expect, it } from 'vitest';
import { DestinationModal } from '@/components/trips/DestinationModal';
import { db } from '@/db/database';
import { resetToTestFixtures } from '@/test/fixtures';

function DestinationModalHarness({ onClose = () => {} }: { onClose?: () => void }) {
  const cities = useLiveQuery(() => db.cities.toArray(), []) ?? [];
  const countries = useLiveQuery(() => db.countries.toArray(), []) ?? [];

  if (countries.length === 0) return null;

  return (
    <DestinationModal
      open
      tripId="trip-equador-colombia"
      cities={cities}
      countries={countries}
      onClose={onClose}
    />
  );
}

describe('DestinationModal', () => {
  beforeEach(async () => {
    await resetToTestFixtures(db);
  });

  it('permite excluir cidade cadastrada sem limpar campos preenchidos no modal', async () => {
    render(<DestinationModalHarness />);

    const citySelect = (await screen.findByLabelText('Cidade *')) as HTMLSelectElement;
    await waitFor(() => {
      expect(citySelect.value).toBe('city-banos');
    });

    const notaInput = screen.getByPlaceholderText(
      'Ex.: Muito legal!! Pessoas muito gentis',
    ) as HTMLTextAreaElement;
    fireEvent.change(notaInput, { target: { value: 'Roteiro confirmado' } });

    fireEvent.click(screen.getByRole('button', { name: 'Excluir cidade Baños' }));

    await waitFor(async () => {
      expect(await db.cities.get('city-banos')).toBeUndefined();
    });

    await waitFor(() => {
      expect(citySelect.value).not.toBe('city-banos');
      expect(citySelect.value).toBe('city-bogota');
    });

    expect(notaInput.value).toBe('Roteiro confirmado');
  });
});
