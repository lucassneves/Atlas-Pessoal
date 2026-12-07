import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { AtlasPage } from '@/pages/AtlasPage';
import { ChecklistPage } from '@/pages/ChecklistPage';
import { DataSettingsPage } from '@/pages/DataSettingsPage';
import { DiaryPage } from '@/pages/DiaryPage';
import { DocumentsPage } from '@/pages/DocumentsPage';
import { ExploreMapPage } from '@/pages/ExploreMapPage';
import { FinancePage } from '@/pages/FinancePage';
import { ItinerariesPage } from '@/pages/ItinerariesPage';
import { OnTripPage } from '@/pages/OnTripPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { TripDetailPage } from '@/pages/TripDetailPage';
import { TripsPage } from '@/pages/TripsPage';
import { WishesPage } from '@/pages/WishesPage';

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
