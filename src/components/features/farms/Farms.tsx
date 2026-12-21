'use client';
import { Building2, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useFarm } from '@/context/FarmContext';
import { Badge, Button, Card, LinkButton, PageHeader } from '@/components/ui';
import { speciesLabel } from '@/config/labels';

export function Farms() {
  const { me, farmId, switchFarm } = useAuth();
  const { base } = useFarm();
  const router = useRouter();
  return (
    <>
      <PageHeader title="Mes fermes" subtitle="Une seule ferme active à la fois." actions={<LinkButton href={`${base}/farms/new`}><Plus className="size-4" />Nouvelle ferme</LinkButton>} />
      <div className="grid gap-3 md:grid-cols-2">
        {me?.farms.map((f) => (
          <Card key={f.id} title={<span className="flex items-center gap-2"><Building2 className="size-4 text-primary" />{f.name}</span>} action={f.id === farmId && <Badge tone="primary">Active</Badge>}>
            <p className="text-sm text-muted">{f.region} · eau : {f.water} · électricité : {f.power}</p>
            <p className="mt-2 flex flex-wrap gap-1">{f.species.map((s) => <Badge key={s} tone="accent">{speciesLabel[s]}</Badge>)}</p>
            {f.id !== farmId && <Button size="sm" variant="secondary" className="mt-3" onClick={() => { switchFarm(f.id); router.push('/'); }}>Ouvrir</Button>}
          </Card>
        ))}
      </div>
    </>
  );
}
