'use client';
import Link from 'next/link';
import { useState } from 'react';
import { BookOpen, CheckCircle2, Gamepad2, Search } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAuth } from '@/context/AuthContext';
import { Badge, Card, Empty, PageHeader, Progress, Tabs } from '@/components/ui';
import { verificationMeta } from '@/config/labels';

export function GuideList() {
  const { guides, progress, base, members, role } = useFarm();
  const { me } = useAuth();
  const [filter, setFilter] = useState<'all' | 'broiler' | 'catfish' | 'sim'>('all');
  const [q, setQ] = useState('');
  const mine = progress.filter((p) => p.userId === me?.user.id);
  const list = guides.filter((g) => (filter === 'all' || (filter === 'sim' ? g.simulation : g.species === filter || g.species === 'all')) && `${g.title} ${g.summary}`.toLowerCase().includes(q.toLowerCase()));
  const read = guides.filter((g) => mine.some((p) => p.guideId === g.id)).length;
  return (
    <>
      <PageHeader title="Guides et cours" subtitle="Lire, s’entraîner en situation, puis vérifier avec un quiz." />
      <Card className="mb-4"><div className="flex justify-between text-sm font-semibold"><span>Ma progression</span><span>{read}/{guides.length} guides</span></div><div className="mt-2"><Progress value={guides.length ? (read / guides.length) * 100 : 0} /></div></Card>
      <Tabs value={filter} onChange={setFilter} items={[{ id: 'all', label: 'Tous' }, { id: 'broiler', label: 'Poulets' }, { id: 'catfish', label: 'Silures' }, { id: 'sim', label: 'Simulations' }]} />
      <div className="relative mb-4"><Search className="absolute left-3 top-3 size-4 text-muted" /><input className="field !pl-9" placeholder="Rechercher un guide" aria-label="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {!list.length && <Empty icon={<BookOpen className="size-8" />} title="Aucun guide trouvé" />}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((g) => {
          const p = mine.find((x) => x.guideId === g.id);
          return (
            <Link key={g.id} href={`${base}/guides/${g.id}`} className="animate-in flex flex-col rounded-2xl border border-line bg-surface p-4 hover:-translate-y-0.5 hover:border-primary hover:shadow-md">
              <div className="flex flex-wrap items-center gap-1.5"><Badge tone={g.species === 'catfish' ? 'info' : g.species === 'broiler' ? 'accent' : 'neutral'}>{g.category}</Badge>{g.simulation && <Badge tone="primary"><Gamepad2 className="size-3" />Simulation</Badge>}<Badge tone={verificationMeta[g.verification.status].tone}>{verificationMeta[g.verification.status].label}</Badge>{p && <CheckCircle2 className="ml-auto size-4 text-primary" aria-label="Lu" />}</div>
              <p className="mt-2 font-bold">{g.title}</p><p className="mt-1 flex-1 text-sm text-muted">{g.summary}</p>
              <p className="mt-3 text-xs text-muted">{g.minutes} min · {g.level}{p?.score != null ? ` · Quiz ${p.score} %` : ''}</p>
            </Link>
          );
        })}
      </div>
      {role !== 'agent' && (
        <Card title="Suivi de la formation de l’équipe" className="mt-4">
          <ul className="space-y-2">{members.filter((m) => m.role === 'agent').map((m) => { const done = progress.filter((p) => p.userId === m.userId); return <li key={m.id} className="text-sm"><div className="flex justify-between"><b>{m.user.name}</b><span className="text-muted">{done.length} guide(s) lu(s)</span></div><Progress value={(done.length / Math.max(1, guides.length)) * 100} /></li>; })}</ul>
        </Card>
      )}
    </>
  );
}
