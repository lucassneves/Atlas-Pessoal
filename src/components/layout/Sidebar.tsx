import { NavLink } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  Briefcase,
  CheckSquare,
  Compass,
  Database,
  FileText,
  Globe,
  HardDrive,
  LayoutDashboard,
  Map,
  Moon,
  Navigation,
  Route,
  Search,
  Sparkles,
  Sun,
  SunMoon,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/db/database';
import { useTheme } from '@/hooks/useTheme';
import { useUIStore } from '@/stores/uiStore';
import { cn } from '@/utils/cn';
import { resolveActiveOnTrip } from '@/utils/onTripMode';
import type { ThemePreference } from '@/types/models';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
}

const PRIMARY_NAV: NavItem[] = [
  { to: '/', label: 'Visão geral', icon: LayoutDashboard, end: true },
  { to: '/em-viagem', label: 'Em viagem', icon: Navigation },
  { to: '/atlas', label: 'Meu atlas', icon: Globe },
  { to: '/explorar', label: 'Explorar mapa', icon: Compass },
  { to: '/viagens', label: 'Viagens', icon: Briefcase },
  { to: '/desejos', label: 'Lista de desejos', icon: Sparkles },
];

const PLANNING_NAV: NavItem[] = [
  { to: '/roteiros', label: 'Roteiros', icon: Route },
  { to: '/checklist', label: 'Checklist', icon: CheckSquare },
  { to: '/documentos', label: 'Documentos', icon: FileText },
  { to: '/financeiro', label: 'Financeiro', icon: Wallet },
  { to: '/diario', label: 'Diário de viagem', icon: BookOpen },
];

const THEME_ICONS: Record<ThemePreference, typeof SunMoon> = {
  auto: SunMoon,
  claro: Sun,
  escuro: Moon,
};

const THEME_TOAST_LABELS: Record<ThemePreference, string> = {
  auto: 'Tema Automático ativado',
  claro: 'Tema Claro ativado',
  escuro: 'Tema Escuro ativado',
};

export function Sidebar() {
  const { mobileSidebarOpen, setMobileSidebarOpen, setSearchOpen, isOffline } = useUIStore();
  const { preference, label, cycleTheme } = useTheme();
  const trips = useLiveQuery(() => db.trips.toArray(), [], []);
  const settings = useLiveQuery(() => db.settings.get('singleton'));
  const hasActiveOnTrip = Boolean(resolveActiveOnTrip(trips, settings));

  const ThemeIcon = THEME_ICONS[preference];

  const handleCycleTheme = async () => {
    const next = await cycleTheme();
    if (next) {
      toast.success(THEME_TOAST_LABELS[next]);
    }
  };

  const handleQuickSearchClick = () => {
    setMobileSidebarOpen(false);
    setSearchOpen(true);
  };

  const closeOnMobile = () => setMobileSidebarOpen(false);

  return (
    <>
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-xs lg:hidden"
          onClick={closeOnMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Navegação principal"
        className={cn(
          'no-print atlas-sidebar-gradient fixed inset-y-0 left-0 z-50 flex w-64 flex-col text-[var(--sidebar-text)] shadow-xl transition-transform duration-200 lg:static lg:translate-x-0',
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {/* Logotipo + botão fechar mobile */}
        <div className="flex items-center justify-between px-4 pt-5 pb-4">
          <NavLink
            to="/"
            onClick={closeOnMobile}
            className="flex items-center gap-2.5 rounded-xl focus-visible:outline-white"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--accent-gold-soft)] bg-white/10">
              <Map className="h-4.5 w-4.5 text-[#ebd39d]" aria-hidden="true" />
            </span>
            <span className="font-serif text-xl tracking-tight text-white">
              <strong className="font-semibold">Atlas</strong>{' '}
              <em className="font-normal italic text-[#ebd39d]">Pessoal</em>
            </span>
          </NavLink>

          <button
            type="button"
            onClick={closeOnMobile}
            aria-label="Fechar menu"
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Busca global */}
        <div className="px-3.5 pb-4">
          <button
            type="button"
            onClick={handleQuickSearchClick}
            className="flex w-full items-center justify-between rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-left text-xs text-white/80 transition hover:bg-white/15 cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0 text-white/70" aria-hidden="true" />
              <span className="truncate">Buscar viagens, países...</span>
            </span>
            <kbd className="ml-2 hidden rounded border border-white/20 bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-white/75 sm:inline-block">
              Ctrl+K
            </kbd>
          </button>
        </div>

        {/* Links */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
          <ul className="space-y-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={closeOnMobile}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-full px-3.5 py-2 text-sm transition-colors',
                        isActive
                          ? 'bg-[var(--sidebar-pill-bg)] text-[var(--sidebar-pill-text)] font-semibold shadow-xs'
                          : 'text-[var(--sidebar-text)] hover:bg-white/10',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate flex-1">{item.label}</span>
                    {item.to === '/em-viagem' && hasActiveOnTrip && (
                      <span
                        title="Viagem ativa"
                        className="h-2 w-2 shrink-0 rounded-full bg-emerald-400"
                      />
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>

          <div>
            <p className="px-3.5 pb-1.5 text-[10px] font-semibold tracking-[0.1em] text-[var(--sidebar-muted)] uppercase">
              Planejamento e registro
            </p>
            <ul className="space-y-1">
              {PLANNING_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={closeOnMobile}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-full px-3.5 py-2 text-sm transition-colors',
                          isActive
                            ? 'bg-[var(--sidebar-pill-bg)] text-[var(--sidebar-pill-text)] font-semibold shadow-xs'
                            : 'text-[var(--sidebar-text)] hover:bg-white/10',
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        {/* Rodapé */}
        <div className="border-t border-white/15 px-3 py-3 space-y-1">
          <button
            type="button"
            onClick={handleCycleTheme}
            className="flex w-full items-center gap-2.5 rounded-full px-3.5 py-2 text-sm text-[var(--sidebar-text)] transition hover:bg-white/10 cursor-pointer"
          >
            <ThemeIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
          </button>

          <NavLink
            to="/dados"
            onClick={closeOnMobile}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-full px-3.5 py-2 text-sm transition-colors',
                isActive
                  ? 'bg-[var(--sidebar-pill-bg)] text-[var(--sidebar-pill-text)] font-semibold shadow-xs'
                  : 'text-[var(--sidebar-text)] hover:bg-white/10',
              )
            }
          >
            <Database className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Dados e backup</span>
          </NavLink>

          <div className="flex items-center gap-1.5 px-3.5 pt-2 text-[11px] text-[var(--sidebar-muted)]">
            {isOffline ? (
              <>
                <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-200" aria-hidden="true" />
                <span>Offline · dados locais ativos</span>
              </>
            ) : (
              <>
                <HardDrive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Dados salvos neste aparelho</span>
              </>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
