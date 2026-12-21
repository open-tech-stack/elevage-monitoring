'use client';
import { Download, Printer } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { Button, Card, PageHeader, Stat, Table } from '@/components/ui';
import { batchStats, farmScore, finance, feedTotal } from '@/lib/calc';
import { addDays, fmtDate, money, num, today } from '@/lib/date';
import { downloadText, toCsv } from '@/lib/files';
import { speciesLabel, statusMeta } from '@/config/labels';
import { TasksChart } from '../dashboard/TasksChart';

export function Reports() {
  const { farm, batches, events, tasks, stock, transactions, template, userName, members, seesMargin } = useFarm();
  const week = tasks.filter((t) => t.date > addDays(today(), -7) && t.date <= today());
  const rows = batches.map((b) => {
    const s = batchStats(b, events, template(b.species));
    return { b, s, feed: feedTotal(b.id, events), margin: transactions.filter((t) => t.batchId === b.id).reduce((a, t) => a + (t.type === 'income' ? t.amount : -t.amount), 0) };
  });
  const exportBatches = () => downloadText('rapport-lots.csv', toCsv([['Lot', 'Élevage', 'Statut', 'Départ', 'Présents', 'Morts', 'Mortalité %', 'Poids g', 'Aliment kg'],
    ...rows.map(({ b, s, feed }) => [b.code, speciesLabel[b.species], b.status, s.initial, s.present, s.deaths, s.mortalityPct.toFixed(1), s.weightG, feed])]), 'text/csv');
  const exportTasks = () => downloadText('taches-7-jours.csv', toCsv([['Date', 'Heure', 'Tâche', 'Responsable', 'État'], ...week.map((t) => [t.date, t.time, t.title, userName(t.assigneeId), statusMeta[t.status].label])]), 'text/csv');
  const f = finance(transactions);
  return (
    <>
      <PageHeader title="Rapports" subtitle={`${farm.name} · édité le ${fmtDate(today(), { day: 'numeric', month: 'long', year: 'numeric' })}`} actions={<><Button variant="secondary" onClick={exportBatches}><Download className="size-4" />Lots (CSV)</Button><Button variant="secondary" onClick={exportTasks}><Download className="size-4" />Tâches (CSV)</Button><Button onClick={() => window.print()}><Printer className="size-4" />Imprimer / PDF</Button></>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Score de la ferme" value={`${farmScore(tasks, batches, events, stock).total}/100`} /><Stat label="Tâches validées (7 j)" value={`${week.filter((t) => t.status === 'done').length}/${week.length}`} /><Stat label="Lots suivis" value={batches.length} />{seesMargin && <Stat label="Solde" value={money(f.balance)} />}</div>
      <Card title="Activité de la semaine" className="mt-4"><TasksChart /></Card>
      <Card title="Résultats par lot" className="mt-4"><Table head={['Lot', 'Élevage', 'Départ', 'Morts', 'Mortalité', 'Poids', ...(seesMargin ? ['Résultat à ce jour'] : [])]} rows={rows.map(({ b, s, margin }) => [b.code, speciesLabel[b.species], num(s.initial), num(b.summary ? Math.round((b.summary.mortalityPct * s.initial) / 100) : s.deaths), `${num(b.summary?.mortalityPct ?? s.mortalityPct, 1)} %`, `${num(s.weightG)} g`, ...(seesMargin ? [money(b.summary?.margin ?? margin)] : [])])} /></Card>
      <Card title="Assiduité de l’équipe (7 jours)" className="mt-4"><Table head={['Personne', 'Tâches', 'Validées', 'Ratées']} rows={members.filter((m) => m.role === 'agent').map((m) => { const mine = week.filter((t) => t.assigneeId === m.userId); return [m.user.name, mine.length, mine.filter((t) => t.status === 'done').length, mine.filter((t) => t.status === 'missed').length]; })} /></Card>
    </>
  );
}
