import { useEffect, useRef } from 'react';
import { Home, Layers, Settings as SettingsIcon, Spline, X } from 'lucide-react';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { cn } from '@/utils/cn';

function MapTogglePill({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'pointer-events-auto rounded-full px-3 py-1.5 text-xs font-medium shadow-md transition cursor-pointer backdrop-blur-xs',
        active
          ? 'bg-[#165A62] text-white ring-1 ring-white/30'
          : 'bg-[#122427]/85 text-white/70 hover:text-white',
      )}
    >
      {label}
    </button>
  );
}

interface MapToolbarProps {
  baseMode: 'mapa' | 'satelite';
  onBaseModeChange: (mode: 'mapa' | 'satelite') => void;
  showMyCountries: boolean;
  onToggleMyCountries: () => void;
  showPlaces: boolean;
  onTogglePlaces: () => void;
  showOsmPois?: boolean;
  loadingOsmPois?: boolean;
  onToggleOsmPois?: () => void;
  showTerrain: boolean;
  onToggleTerrain: () => void;
  view3dEnabled: boolean;
  onToggleView3d: () => void;
  legendOpen: boolean;
  onToggleLegend: () => void;
  drawingRoute: boolean;
  onToggleDrawingRoute: () => void;
  homeName: string;
  onFlyToHome: () => void;
  layerMenuOpen: boolean;
  onToggleLayerMenu: () => void;
  onCloseLayerMenu: () => void;
  show3dBuildings: boolean;
  onChangeShow3dBuildings: (val: boolean) => void;
  showRoutes: boolean;
  onChangeShowRoutes: (val: boolean) => void;
  terrainExaggeration: number;
  onChangeTerrainExaggeration: (val: number) => void;
}

export function MapToolbar({
  baseMode,
  onBaseModeChange,
  showMyCountries,
  onToggleMyCountries,
  showPlaces,
  onTogglePlaces,
  showOsmPois = false,
  loadingOsmPois = false,
  onToggleOsmPois,
  showTerrain,
  onToggleTerrain,
  view3dEnabled,
  onToggleView3d,
  legendOpen,
  onToggleLegend,
  drawingRoute,
  onToggleDrawingRoute,
  homeName,
  onFlyToHome,
  layerMenuOpen,
  onToggleLayerMenu,
  onCloseLayerMenu,
  show3dBuildings,
  onChangeShow3dBuildings,
  showRoutes,
  onChangeShowRoutes,
  terrainExaggeration,
  onChangeTerrainExaggeration,
}: MapToolbarProps) {
  const menuWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!layerMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseLayerMenu();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [layerMenuOpen, onCloseLayerMenu]);

  return (
    <div className="pointer-events-none absolute top-3 left-3 right-14 z-10 flex flex-wrap items-center gap-1.5">
      <div className="pointer-events-auto inline-flex rounded-full bg-[#123B41]/92 p-0.5 text-xs text-white shadow-md backdrop-blur-xs">
        <button
          type="button"
          onClick={() => onBaseModeChange('mapa')}
          aria-pressed={baseMode === 'mapa'}
          className={cn(
            'rounded-full px-3 py-1.5 font-medium transition cursor-pointer',
            baseMode === 'mapa' ? 'bg-white text-[#123B41]' : 'text-white/85 hover:text-white',
          )}
        >
          Mapa
        </button>
        <button
          type="button"
          onClick={() => onBaseModeChange('satelite')}
          aria-pressed={baseMode === 'satelite'}
          className={cn(
            'rounded-full px-3 py-1.5 font-medium transition cursor-pointer',
            baseMode === 'satelite' ? 'bg-white text-[#123B41]' : 'text-white/85 hover:text-white',
          )}
        >
          Satélite
        </button>
      </div>

      <MapTogglePill active={showMyCountries} label="Meus países" onClick={onToggleMyCountries} />
      <MapTogglePill active={showPlaces} label="Atrações" onClick={onTogglePlaces} />
      {onToggleOsmPois && (
        <MapTogglePill
          active={showOsmPois}
          label={loadingOsmPois ? 'Carregando POIs…' : 'Pontos OSM'}
          onClick={onToggleOsmPois}
        />
      )}
      <MapTogglePill active={showTerrain} label="Relevo" onClick={onToggleTerrain} />
      <MapTogglePill active={view3dEnabled} label="Vista 3D" onClick={onToggleView3d} />
      <MapTogglePill active={legendOpen} label="Legenda" onClick={onToggleLegend} />

      <button
        type="button"
        onClick={onToggleDrawingRoute}
        aria-pressed={drawingRoute}
        className={cn(
          'pointer-events-auto inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium shadow-md transition cursor-pointer backdrop-blur-xs',
          drawingRoute
            ? 'bg-[#C46D3B] text-white ring-1 ring-white/40'
            : 'bg-[#122427]/85 text-white/85 hover:text-white',
        )}
      >
        <Spline className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{drawingRoute ? 'Desenhando rota' : 'Desenhar linha'}</span>
      </button>

      <button
        type="button"
        onClick={onFlyToHome}
        title={`Voar para minha casa (${homeName})`}
        aria-label="Voar para minha casa"
        className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full bg-[#123B41]/92 text-white shadow-md hover:bg-[#165A62] cursor-pointer"
      >
        <Home className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <div ref={menuWrapperRef} className="relative pointer-events-auto">
        <button
          type="button"
          onClick={onToggleLayerMenu}
          title="Configurações de camadas 3D"
          aria-label="Configurações de camadas 3D"
          aria-expanded={layerMenuOpen}
          aria-controls="explore-layer-settings-menu"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#123B41]/92 text-white shadow-md hover:bg-[#165A62] cursor-pointer"
        >
          <SettingsIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {layerMenuOpen && (
          <div
            id="explore-layer-settings-menu"
            role="dialog"
            aria-label="Camadas 3D"
            className="atlas-card absolute top-10 left-0 z-30 w-64 bg-[var(--bg-card-solid)] p-3.5 text-xs shadow-xl"
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                Camadas 3D
              </span>
              <button
                type="button"
                onClick={onCloseLayerMenu}
                aria-label="Fechar menu de camadas"
                className="text-[var(--text-muted)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <label className="flex items-center justify-between py-1.5 cursor-pointer">
              <span>Prédios 3D (zoom alto)</span>
              <input
                type="checkbox"
                checked={show3dBuildings}
                onChange={(e) => onChangeShow3dBuildings(e.target.checked)}
                className="accent-[var(--primary)]"
              />
            </label>

            <label className="flex items-center justify-between py-1.5 cursor-pointer">
              <span>Rotas desenhadas</span>
              <input
                type="checkbox"
                checked={showRoutes}
                onChange={(e) => onChangeShowRoutes(e.target.checked)}
                className="accent-[var(--primary)]"
              />
            </label>

            <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
              <SectionLabel className="mb-1">
                Exagero do relevo ({terrainExaggeration.toFixed(1)}×)
              </SectionLabel>
              <input
                type="range"
                min={1}
                max={2.5}
                step={0.1}
                value={terrainExaggeration}
                onChange={(e) => onChangeTerrainExaggeration(Number(e.target.value))}
                className="w-full accent-[var(--primary)]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
