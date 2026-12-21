'use client';
import { useFarm } from '@/context/FarmContext';
import { Badge, Card, PageHeader, Table } from '@/components/ui';
import { batchStats, feedTotal } from '@/lib/calc';
import { fmtDate, num } from '@/lib/date';
import { speciesLabel } from '@/config/labels';

export function Production() {
  const { batches, events, template, userName, batch } = useFarm();
  const water = events.filter((e) => e.type === 'water').sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 14);
  const range = template('catfish')?.water;
  return (
    <>
      <PageHeader title="Production" subtitle="Croissance, biomasse, consommation et qualité de l’eau." />
      <Card title="Par lot">
        <Table head={['Lot', 'Élevage', 'Présents', 'Poids moyen', 'Biomasse', 'Aliment consommé', 'Indice (IC)']} rows={batches.filter((b) => b.status === 'active').map((b) => {
          const s = batchStats(b, events, template(b.species)), feed = feedTotal(b.id, events);
          return [b.code, speciesLabel[b.species], num(s.present), `${num(s.weightG)} g`, `${num(s.biomassKg)} kg`, `${num(feed)} kg`, s.biomassKg ? num(feed / s.biomassKg, 2) : '—'];
        })} />
        <p className="mt-2 text-xs text-muted">L’indice affiché porte sur les quantités saisies dans l’application.</p>
      </Card>
      {water.length > 0 && range && (
        <Card title="Relevés d’eau" className="mt-4">
          <Table head={['Date', 'Bassin', 'Température', 'pH', 'Oxygène', 'État', 'Par']} rows={water.map((e) => {
            const d = e.data!;
            const ok = d.o2! >= range.o2Min && d.ph! >= range.phMin && d.ph! <= range.phMax && d.temp! >= range.tempMin && d.temp! <= range.tempMax;
            return [fmtDate(e.date), batch(e.batchId)?.building, `${d.temp} °C`, d.ph, `${d.o2} mg/L`, <Badge key="s" tone={ok ? 'primary' : 'danger'}>{ok ? 'Dans la plage' : 'À corriger'}</Badge>, userName(e.by)];
          })} />
        </Card>
      )}
    </>
  );
}
