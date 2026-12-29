'use client';
import { Plus } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { operationService } from '@/services/operation.service';
import { Badge, Button, Card, Empty, PageHeader, Stat, Table } from '@/components/ui';
import { fmtDate, money } from '@/lib/date';
import type { Payslip } from '@/types';

export function Payroll() {
  const { payslips, userName, farm } = useFarm();
  const { run } = useAction();
  const net = (p: Payslip) => p.salary + p.bonus - p.advance;
  const edit = (p: Payslip, key: 'advance' | 'bonus') => (
    <input key={key} type="number" min="0" aria-label={key === 'advance' ? 'Avance' : 'Prime'} className="field !min-h-8 !w-24 !py-1" defaultValue={p[key]} disabled={p.paid}
      onBlur={(e) => Number(e.target.value) !== p[key] && run(() => operationService.payslip(p.id, { [key]: e.target.value }), 'Mis à jour')} />
  );
  const month = new Date().toISOString().slice(0, 7);
  const generate = () => run(() => operationService.generatePayslips(farm.id, month), 'Fiches du mois créées');
  return (
    <>
      <PageHeader title="Paie" subtitle="Le paiement se fait en dehors ; marquez-le ici une fois effectué." actions={<Button variant="secondary" onClick={generate}><Plus className="size-4" />Fiches du mois</Button>} />
      {!payslips.length ? <Empty title="Aucune fiche de paie">Ajoutez un salaire en créant un membre de l’équipe, puis créez les fiches du mois.</Empty> : <>
        <div className="mb-4 grid grid-cols-2 gap-3"><Stat label="Reste à payer" value={money(payslips.filter((p) => !p.paid).reduce((a, p) => a + net(p), 0))} /><Stat label="Déjà payé" value={money(payslips.filter((p) => p.paid).reduce((a, p) => a + net(p), 0))} /></div>
        <Card title={`Mois de ${fmtDate(`${payslips[0].month}-15`, { month: 'long', year: 'numeric' })}`}>
          <Table head={['Personne', 'Salaire', 'Avance', 'Prime', 'Net', '']} rows={payslips.map((p) => [userName(p.userId), money(p.salary), edit(p, 'advance'), edit(p, 'bonus'), <b key="n">{money(net(p))}</b>,
            p.paid ? <Badge key="b" tone="primary">Payé</Badge> : <Button key="b" size="sm" onClick={() => confirm(`Marquer ${money(net(p))} comme payé à ${userName(p.userId)} ?`) && run(() => operationService.payslip(p.id, { pay: true }), 'Paiement noté dans les dépenses')}>Marquer payé</Button>])} />
        </Card>
      </>}
    </>
  );
}
