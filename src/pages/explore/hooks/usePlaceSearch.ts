import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { searchPlacesOnline, type GeocodingResult } from '@/services/geocoding';

export function usePlaceSearch() {
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<GeocodingResult[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchQuery.trim();
    if (!clean) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setSearching(true);
    try {
      const results = await searchPlacesOnline(clean, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setSearchResults(results);
      if (results.length === 0) {
        toast.info('Nenhum local encontrado (verifique se está conectado).');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      toast.error('Falha ao buscar endereço online.');
    } finally {
      if (abortRef.current === controller) {
        setSearching(false);
      }
    }
  };

  return {
    searchQuery,
    setSearchQuery,
    searching,
    searchResults,
    setSearchResults,
    handleSearchSubmit,
  };
}
