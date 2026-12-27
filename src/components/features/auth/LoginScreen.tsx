'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart3, BookOpen, ClipboardCheck, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useAction } from '@/hooks/useAction';
import { Button, Field } from '@/components/ui';
import { Logo, ThemeToggle } from '@/components/layout/AppShell';
import { resetDb } from '@/lib/api/mock/db';
import { realMode } from '@/lib/api/config';
import { homeOf } from '@/config/navigation';
import { roleLabel } from '@/config/labels';

const demo = [
  { label: 'Propriétaire', name: 'Adama', phone: '70000001', code: '111111' },
  { label: 'Superviseur', name: 'Issa', phone: '70000002', code: '222222' },
  { label: 'Agent volaille', name: 'Awa', phone: '70000003', code: '333333' },
  { label: 'Agent poisson', name: 'Paul', phone: '70000004', code: '444444' },
  { label: 'Open Numeric', name: 'Plateforme', phone: '70000009', code: '999999' },
];

export function LoginScreen() {
  const { login, register, me, role } = useAuth();
  const router = useRouter();
  const { run, pending } = useAction();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [form, setForm] = useState({ name: '', phone: '', code: '' });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      if (mode === 'register') { await register(form); router.replace('/onboarding'); }
      else router.replace(homeOf(await login(form.phone, form.code)));
    });
  };
  const quick = (d: (typeof demo)[number]) => run(async () => router.replace(homeOf(await login(d.phone, d.code))), `Connecté : ${d.name}`);

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[#123f2b] p-12 text-white lg:flex">
        <div aria-hidden className="absolute -right-24 -top-24 size-96 rounded-full bg-[#1c6b46] opacity-60" />
        <div aria-hidden className="absolute -bottom-32 left-10 size-80 rounded-full bg-[#b96a12] opacity-25" />
        <div className="relative"><Logo /></div>
        <div className="relative max-w-md">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight">Votre élevage, suivi jour par jour.</h1>
          <p className="mt-3 text-white/75">Poulets de chair et silures : tâches, santé, stock, argent et formation au même endroit.</p>
          <ul className="mt-8 space-y-3 text-sm">
            {[[ClipboardCheck, 'L’agent fait, le superviseur valide, vous voyez tout'], [ShieldCheck, 'Alertes santé et délais avant vente'], [BarChart3, 'Marge prévue et caisse réelle'], [BookOpen, 'Cours, quiz et mises en situation']].map(([Icon, text]) => {
              const I = Icon as typeof ClipboardCheck;
              return <li key={text as string} className="flex items-center gap-3"><span className="rounded-lg bg-white/10 p-2"><I className="size-4" /></span>{text as string}</li>;
            })}
          </ul>
        </div>
        <p className="relative text-xs text-white/55">Open Numeric · Burkina Faso</p>
      </section>
      <section className="flex flex-col p-4 sm:p-8">
        <div className="flex items-center justify-between"><span className="lg:invisible"><Logo /></span><ThemeToggle /></div>
        <div className="animate-in m-auto w-full max-w-sm py-8">
          <h2 className="text-2xl font-extrabold tracking-tight">{mode === 'login' ? 'Connexion' : 'Créer mon compte'}</h2>
          <p className="mt-1 text-sm text-muted">{mode === 'login' ? 'Avec votre numéro et votre code à 6 chiffres.' : 'Vous serez propriétaire de la ferme que vous créez.'}</p>
          {me && role && (
            <button onClick={() => router.push('/')} className="animate-in mt-4 w-full rounded-xl border border-primary bg-primary-soft p-3 text-left text-sm">
              Continuer en tant que <b>{me.user.name}</b> ({roleLabel[role]})
            </button>
          )}
          <form onSubmit={submit} className="mt-5 space-y-3">
            {mode === 'register' && <Field label="Nom complet"><input className="field" value={form.name} onChange={set('name')} required autoComplete="name" /></Field>}
            <Field label="Téléphone"><input className="field" value={form.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="70 00 00 01" required /></Field>
            <Field label="Code à 6 chiffres"><input className="field tracking-[.4em]" value={form.code} onChange={set('code')} inputMode="numeric" type="password" maxLength={6} autoComplete="current-password" required /></Field>
            <Button type="submit" size="lg" className="w-full" loading={pending}>{mode === 'login' ? 'Se connecter' : 'Créer le compte'}</Button>
          </form>
          <button onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="mt-3 text-sm font-semibold text-primary hover:underline">
            {mode === 'login' ? 'Nouveau ? Créer un compte propriétaire' : 'J’ai déjà un compte'}
          </button>
          {!realMode && <div className="mt-8 rounded-2xl border border-line bg-surface p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-muted">Comptes de démonstration</p>
            <p className="mt-1 text-xs text-muted">Ouvrez plusieurs onglets avec des rôles différents : ils se répondent.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {demo.map((d) => (
                <button key={d.phone} onClick={() => quick(d)} disabled={pending} className="rounded-xl border border-line p-2.5 text-left hover:border-primary hover:bg-primary-soft">
                  <span className="block text-sm font-bold">{d.label}</span><span className="block text-[11px] text-muted">{d.name} · {d.phone} · {d.code}</span>
                </button>
              ))}
            </div>
            <button onClick={() => run(async () => resetDb(), 'Données de démonstration réinitialisées')} className="mt-3 text-xs text-muted underline">Réinitialiser les données</button>
          </div>}
        </div>
      </section>
    </div>
  );
}
