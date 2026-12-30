'use client';
import { useState } from 'react';
import { Phone, Store } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { operationService } from '@/services/operation.service';
import { Badge, Button, Card, Empty, PageHeader, Tabs } from '@/components/ui';
import { speciesLabel } from '@/config/labels';

export function Partners() {
  const { partners } = useFarm();
  const { run } = useAction();
  const [kind, setKind] = useState<'vendor' | 'buyer'>('vendor');
  const [shown, setShown] = useState<string[]>([]);
  const [phones, setPhones] = useState<Record<string, string>>({});
  const list = partners.filter((p) => p.kind === kind);
  return (
    <>
      <PageHeader title="Partenaires" subtitle="Des contacts seulement : aucune vente ni paiement dans l’application." />
      <Tabs value={kind} onChange={setKind} items={[{ id: 'vendor', label: 'Vendeurs de matériel' }, { id: 'buyer', label: 'Acheteurs' }]} />
      {!list.length && <Empty icon={<Store className="size-8" />} title="Aucun partenaire pour le moment" />}
      <div className="grid gap-3 md:grid-cols-2">
        {list.map((p) => (
          <Card key={p.id} title={p.name} action={<Badge>{p.region}</Badge>}>
            <p className="text-sm">{p.description}</p>
            <p className="my-2 flex flex-wrap gap-1">{p.species.map((s) => <Badge key={s} tone="accent">{speciesLabel[s]}</Badge>)}</p>
            {shown.includes(p.id)
              ? <a href={`tel:${(phones[p.id] ?? p.phone).replace(/\s/g, '')}`} className="inline-flex items-center gap-2 text-lg font-extrabold text-primary"><Phone className="size-4" />{phones[p.id] ?? p.phone}</a>
              : <Button size="sm" onClick={async () => { const r = await run(() => operationService.contactPartner(p.id)); if (r) { if (typeof r === 'object' && 'phone' in r) setPhones({ ...phones, [p.id]: String(r.phone) }); setShown([...shown, p.id]); } }}><Phone className="size-3.5" />Voir le numéro</Button>}
          </Card>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">La présence d’un partenaire dans ce répertoire ne vaut pas garantie.</p>
    </>
  );
}
