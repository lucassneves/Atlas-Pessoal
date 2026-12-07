import { lazy } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';

const OverviewPage = lazy(() =>
  import('@/pages/OverviewPage').then((m) => ({ default: m.OverviewPage })),
);
const AtlasPage = lazy(() => import('@/pages/AtlasPage').then((m) => ({ default: m.AtlasPage })));
const ExploreMapPage = lazy(() =>
  import('@/pages/ExploreMapPage').then((m) => ({ default: m.ExploreMapPage })),
);
const TripsPage = lazy(() => import('@/pages/TripsPage').then((m) => ({ default: m.TripsPage })));
const TripDetailPage = lazy(() =>
  import('@/pages/TripDetailPage').then((m) => ({ default: m.TripDetailPage })),
);
const OnTripPage = lazy(() =>
  import('@/pages/OnTripPage').then((m) => ({ default: m.OnTripPage })),
);
const WishesPage = lazy(() =>
  import('@/pages/WishesPage').then((m) => ({ default: m.WishesPage })),
);
const ItinerariesPage = lazy(() =>
  import('@/pages/ItinerariesPage').then((m) => ({ default: m.ItinerariesPage })),
);
const ChecklistPage = lazy(() =>
  import('@/pages/ChecklistPage').then((m) => ({ default: m.ChecklistPage })),
);
const DocumentsPage = lazy(() =>
  import('@/pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage })),
);
const FinancePage = lazy(() =>
  import('@/pages/FinancePage').then((m) => ({ default: m.FinancePage })),
);
const DiaryPage = lazy(() => import('@/pages/DiaryPage').then((m) => ({ default: m.DiaryPage })));
const DataSettingsPage = lazy(() =>
  import('@/pages/DataSettingsPage').then((m) => ({ default: m.DataSettingsPage })),
);

export function AppRouter() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<OverviewPage />} />
          <Route path="/atlas" element={<AtlasPage />} />
          <Route path="/explorar" element={<ExploreMapPage />} />
          <Route path="/viagens" element={<TripsPage />} />
          <Route path="/viagens/:id/:aba?" element={<TripDetailPage />} />
          <Route path="/em-viagem" element={<OnTripPage />} />
          <Route path="/desejos" element={<WishesPage />} />
          <Route path="/roteiros" element={<ItinerariesPage />} />
          <Route path="/checklist" element={<ChecklistPage />} />
          <Route path="/documentos" element={<DocumentsPage />} />
          <Route path="/financeiro" element={<FinancePage />} />
          <Route path="/diario" element={<DiaryPage />} />
          <Route path="/dados" element={<DataSettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
