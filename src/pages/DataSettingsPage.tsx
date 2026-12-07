import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Calendar, Compass, FileSpreadsheet, Home } from 'lucide-react';
import slugify from 'slugify';
import { toast } from 'sonner';
import { db } from '@/db/database';
import { useTheme } from '@/hooks/useTheme';
import { isBackupReminderDue } from '@/services/backupService';
import { buildExpensesCsv, buildTripIcs, downloadTextFile } from '@/services/exportService';
import { DangerZoneCard } from '@/pages/settings/DangerZoneCard';
import { ExportBackupCard } from '@/pages/settings/ExportBackupCard';
import { ImportBackupCard } from '@/pages/settings/ImportBackupCard';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { ThemePreference } from '@/types/models';
import { cn } from '@/utils/cn';
import { parseDecimalPtBr } from '@/utils/parseDecimal';

export function DataSettingsPage() {
  const settings = useLiveQuery(() => db.settings.get('singleton'));
  const trips = useLiveQuery(() => db.trips.orderBy('nome').toArray(), [], []);
  const { preference, setTheme } = useTheme();

  // Rascunhos opcionais sobre settings para evitar sincronização via setState em useEffect
  const [casaNomeDraft, setCasaNomeDraft] = useState<string | null>(null);
  const [casaLatDraft, setCasaLatDraft] = useState<string | null>(null);
  const [casaLonDraft, setCasaLonDraft] = useState<string | null>(null);
  const [limiteDiaCargaHDraft, setLimiteDiaCargaHDraft] = useState<string | null>(null);
  const [raioSugestaoKmDraft, setRaioSugestaoKmDraft] = useState<string | null>(null);
  const [modoEmViagemDraft, setModoEmViagemDraft] = useState<string | null>(null);

  const casaNome = casaNomeDraft ?? settings?.casa.nome ?? '';
  const casaLat = casaLatDraft ?? (settings ? String(settings.casa.lat) : '');
  const casaLon = casaLonDraft ?? (settings ? String(settings.casa.lon) : '');
  const limiteDiaCargaH = limiteDiaCargaHDraft ?? String(settings?.limiteDiaCargaH ?? 10);
  const raioSugestaoKm = raioSugestaoKmDraft ?? String(settings?.raioSugestaoKm ?? 3);
  const modoEmViagem = modoEmViagemDraft ?? settings?.modoEmViagem ?? 'auto';

  // Exportações CSV & ICS
  const [csvTripId, setCsvTripId] = useState('');
  const [icsTripId, setIcsTripId] = useState('');
  const effectiveIcsTripId = icsTripId || trips[0]?.id || '';

  const counts = useLiveQuery(async () => {
    const [countries, subdivisions, cities, tripsCount, places, activities, docs, expenses] =
      await Promise.all([
        db.countries.count(),
        db.subdivisions.count(),
        db.cities.count(),
        db.trips.count(),
        db.places.count(),
        db.activities.count(),
        db.travelDocs.count(),
        db.expenses.count(),
      ]);
    return { countries, subdivisions, cities, trips: tripsCount, places, activities, docs, expenses };
  });

  const reminder = useMemo(() => isBackupReminderDue(settings), [settings]);

  const handleSaveHome = async (e: React.FormEvent) => {
    e.preventDefault();
    const lat = parseDecimalPtBr(casaLat);
    const lon = parseDecimalPtBr(casaLon);
    if (
      !casaNome.trim() ||
      lat === undefined ||
      lon === undefined ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      toast.error('Informe nome, latitude (-90 a 90) e longitude (-180 a 180) válidos.');
      return;
    }

    try {
      await db.settings.update('singleton', {
        casa: { nome: casaNome.trim(), lat, lon },
        updatedAt: new Date().toISOString(),
      });
      setCasaNomeDraft(null);
      setCasaLatDraft(null);
      setCasaLonDraft(null);
      toast.success('Localização de casa atualizada.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar localização de casa.');
    }
  };

  const handleSaveSmartSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const hours = parseDecimalPtBr(limiteDiaCargaH);
    const radius = parseDecimalPtBr(raioSugestaoKm);
    if (hours === undefined || hours < 1 || hours > 24) {
      toast.error('Limite de horas por dia deve ficar entre 1 e 24 h.');
      return;
    }
    if (radius === undefined || radius < 0.5 || radius > 50) {
      toast.error('Raio de sugestão deve ficar entre 0,5 e 50 km.');
      return;
    }

    try {
      await db.settings.update('singleton', {
        limiteDiaCargaH: hours,
        raioSugestaoKm: radius,
        modoEmViagem,
        updatedAt: new Date().toISOString(),
      });
      setLimiteDiaCargaHDraft(null);
      setRaioSugestaoKmDraft(null);
      setModoEmViagemDraft(null);
      toast.success('Preferências de roteiro e modo Em viagem salvas.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar preferências.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const [allExpenses, allTrips, allCities] = await Promise.all([
        db.expenses.toArray(),
        db.trips.toArray(),
        db.cities.toArray(),
      ]);
      const filtered = csvTripId
        ? allExpenses.filter((e) => e.tripId === csvTripId)
        : allExpenses;

      const csv = buildExpensesCsv(filtered, allTrips, allCities);
      const slug = new Date().toISOString().slice(0, 10);
      downloadTextFile(csv, `atlas-pessoal-despesas-${slug}.csv`, 'text/csv;charset=utf-8');
      toast.success(`CSV exportado (${filtered.length} lançamentos).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao exportar CSV.');
    }
  };

  const handleExportIcs = async () => {
    const trip = trips.find((t) => t.id === effectiveIcsTripId);
    if (!trip) {
      toast.info('Selecione uma viagem para exportar o calendário .ics.');
      return;
    }

    try {
      const [activities, legs, lodgings, cities] = await Promise.all([
        db.activities.where('tripId').equals(trip.id).toArray(),
        db.transportLegs.where('tripId').equals(trip.id).toArray(),
        db.lodgings.where('tripId').equals(trip.id).toArray(),
        db.cities.toArray(),
      ]);

      const ics = buildTripIcs(trip, activities, legs, lodgings, cities);
      const safeName = slugify(trip.nome, { lower: true, strict: true });
      downloadTextFile(ics, `${safeName || 'viagem'}.ics`, 'text/calendar;charset=utf-8');
      toast.success(`Calendário .ics de "${trip.nome}" exportado.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao exportar calendário .ics.');
    }
  };

  const themes: { value: ThemePreference; label: string }[] = [
    { value: 'auto', label: 'Automático (sistema)' },
    { value: 'claro', label: 'Claro (pergaminho)' },
    { value: 'escuro', label: 'Escuro (noturno)' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dados e backup"
        subtitle="Backup completo com criptografia opcional, exportações CSV e .ics, armazenamento local e preferências."
      />

      {reminder.due && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-[var(--text-primary)]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            Seu último backup completo foi há <strong>{reminder.daysSince} dias</strong>.
            Recomendamos exportar uma nova cópia JSON para manter seus dados protegidos.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Coluna Esquerda: Backup JSON + Exportações */}
        <div className="lg:col-span-7 space-y-5">
          <ExportBackupCard settings={settings} />

          <ImportBackupCard />

          {/* Exportações CSV e Calendário .ics */}
          <Card className="space-y-4">
            <h2 className="font-serif text-lg font-semibold text-[var(--text-primary)]">
              Exportar planilhas e calendário
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3.5">
                <SectionLabel>Despesas em CSV</SectionLabel>
                <select
                  aria-label="Filtrar viagens para exportar CSV"
                  value={csvTripId}
                  onChange={(e) => setCsvTripId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
                >
                  <option value="">Todas as despesas</option>
                  {trips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
                <Button variant="secondary" size="sm" onClick={() => void handleExportCsv()}>
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  Exportar despesas (CSV)
                </Button>
              </div>

              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3.5">
                <SectionLabel>Calendário por viagem (.ics)</SectionLabel>
                <select
                  aria-label="Selecionar viagem para exportar calendário"
                  value={effectiveIcsTripId}
                  onChange={(e) => setIcsTripId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
                >
                  {trips.length === 0 && <option value="">Nenhuma viagem</option>}
                  {trips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
                <Button variant="secondary" size="sm" onClick={() => void handleExportIcs()}>
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  Exportar calendário (.ics)
                </Button>
              </div>
            </div>
          </Card>
        </div>

        {/* Coluna Direita: Banco local, Aparência, Casa e Roteiro inteligente */}
        <div className="lg:col-span-5 space-y-5">
          <DangerZoneCard counts={counts} />

          <Card className="space-y-3">
            <h2 className="font-serif text-lg font-semibold">Aparência</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Escolha entre o modo pergaminho claro, modo escuro ou seguir o sistema operacional.
            </p>
            <div className="flex flex-wrap gap-2">
              {themes.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => {
                    setTheme(item.value);
                    toast.success(`Tema alterado para: ${item.label}`);
                  }}
                  className={cn(
                    'rounded-full px-3.5 py-2 text-xs font-medium transition cursor-pointer',
                    preference === item.value
                      ? 'bg-[var(--primary)] text-white'
                      : 'border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)]',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <form onSubmit={(e) => void handleSaveHome(e)} className="space-y-3">
              <h2 className="font-serif text-lg font-semibold flex items-center gap-2">
                <Home className="h-4.5 w-4.5 text-[var(--primary)]" aria-hidden="true" />
                Minha casa (ponto de partida)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Usada para calcular a distância geodésica dos lugares no mapa.
              </p>

              <label className="block">
                <SectionLabel className="mb-1">Cidade / nome</SectionLabel>
                <input
                  type="text"
                  value={casaNome}
                  onChange={(e) => setCasaNomeDraft(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <SectionLabel className="mb-1">Latitude</SectionLabel>
                  <input
                    type="text"
                    value={casaLat}
                    onChange={(e) => setCasaLatDraft(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <SectionLabel className="mb-1">Longitude</SectionLabel>
                  <input
                    type="text"
                    value={casaLon}
                    onChange={(e) => setCasaLonDraft(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <div className="pt-1">
                <Button type="submit" size="sm">
                  Salvar localização
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <form onSubmit={(e) => void handleSaveSmartSettings(e)} className="space-y-3">
              <h2 className="font-serif text-lg font-semibold flex items-center gap-2">
                <Compass className="h-4.5 w-4.5 text-[var(--primary)]" aria-hidden="true" />
                Roteiro inteligente e Modo Em viagem
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Ajuste quando exibir alertas de carga diária, distância das sugestões próximas e
                comportamento do painel Em viagem.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <SectionLabel className="mb-1">Limite dia intenso (h)</SectionLabel>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    step={0.5}
                    value={limiteDiaCargaH}
                    onChange={(e) => setLimiteDiaCargaHDraft(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                  />
                </label>
                <label className="block">
                  <SectionLabel className="mb-1">Raio sugestões (km)</SectionLabel>
                  <input
                    type="number"
                    min={0.5}
                    max={50}
                    step={0.5}
                    value={raioSugestaoKm}
                    onChange={(e) => setRaioSugestaoKmDraft(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <label className="block">
                <SectionLabel className="mb-1">Modo Em viagem</SectionLabel>
                <select
                  value={modoEmViagem}
                  onChange={(e) => setModoEmViagemDraft(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                >
                  <option value="auto">Automático (pela data da viagem)</option>
                  <option value="off">Desativado</option>
                  {trips
                    .filter((t) => t.status !== 'cancelada')
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        Forçar viagem: {t.nome}
                      </option>
                    ))}
                </select>
              </label>

              <div className="pt-1">
                <Button type="submit" size="sm">
                  Salvar preferências
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
