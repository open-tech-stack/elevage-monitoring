'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Bell, ChevronsLeft, Lock, LogOut, Megaphone, Menu, Moon, Sun, X } from 'lucide-react';
import { navigation, homeOf } from '@/config/navigation';
import { roleLabel } from '@/config/labels';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { cx } from '@/components/ui';
import type { Announcement, Role } from '@/types';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2 font-extrabold tracking-tight">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" className="size-8 shrink-0" />
      {!compact && <span className="sb-label whitespace-nowrap">Élevage Manager</span>}
    </span>
  );
}
export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button onClick={toggle} aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'} title={theme === 'dark' ? 'Mode clair' : 'Mode sombre'}
      className="rounded-xl border border-transparent p-2 text-muted hover:border-line hover:bg-surface-2 hover:text-fg">
      {theme === 'dark' ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </button>
  );
}

const KEY = 'em-sidebar';
/** La barre est réglée par l'attribut data-sidebar de <html> (lu par le CSS) ; ici on le change et on s'en souvient. */
function useSidebar() {
  const [collapsed, setCollapsed] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- l'état n'existe que côté navigateur
  useEffect(() => { setCollapsed(document.documentElement.dataset.sidebar === 'collapsed'); }, []);
  const toggle = useCallback(() => {
    const next = document.documentElement.dataset.sidebar !== 'collapsed';
    if (next) document.documentElement.dataset.sidebar = 'collapsed'; else delete document.documentElement.dataset.sidebar;
    try { localStorage.setItem(KEY, next ? 'collapsed' : 'open'); } catch { /* navigation privée */ }
    setCollapsed(next);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const field = (e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]');
      if (e.key === '[' && !field && !e.ctrlKey && !e.metaKey && !e.altKey) toggle();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [toggle]);
  return { collapsed, toggle };
}

const bannerTone = { info: 'border-info/50 bg-info-soft', warning: 'border-warn/50 bg-warn-soft', critical: 'border-danger/60 bg-danger-soft' } as const;

export function AppShell({ role, unread = 0, badges = {}, banners, hidden = [], children }: { role: Role; unread?: number; badges?: Record<string, number>; banners?: { announcements: Announcement[]; lockReason: string | null }; hidden?: string[]; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { me, farmId, switchFarm, logout } = useAuth();
  const { collapsed, toggle } = useSidebar();
  const items = navigation[role].filter((i) => !hidden.includes(i.path));
  const active = (path: string) => pathname === `/${role}/${path}` || pathname.startsWith(`/${role}/${path}/`);
  const bottom = items.filter((i) => i.bottom);
  const count = (path: string) => (path === 'notifications' ? unread : badges[path]);

  const menu = (
    <nav aria-label="Menu principal" className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4">
      {items.map((item, i) => {
        const on = active(item.path);
        const n = count(item.path);
        return (
          <div key={item.path}>
            {item.group && item.group !== items[i - 1]?.group && <p className="sb-group-title mt-4 mb-1 px-3 text-[10px] font-bold uppercase tracking-widest text-muted">{item.group}</p>}
            <Link href={`/${role}/${item.path}`} onClick={() => setOpen(false)} aria-current={on ? 'page' : undefined} aria-label={item.label} title={item.label}
              className={cx('sb-link group relative my-0.5 flex items-center gap-3 rounded-xl border px-3 py-2 text-sm font-medium', on ? 'keep-solid border-primary/50 bg-primary-soft font-semibold text-primary' : 'border-transparent text-muted hover:border-line hover:bg-surface-2 hover:text-fg')}>
              {on && <span aria-hidden className="absolute -left-3 top-1.5 bottom-1.5 w-1 rounded-r-full bg-primary" />}
              <item.icon className="size-[1.1rem] shrink-0" />
              <span className="sb-label flex-1 truncate">{item.label}</span>
              {!!n && <span className="sb-badge rounded-full bg-accent px-1.5 text-[10px] font-bold text-white">{n}</span>}
              {!!n && <span aria-hidden className="sb-dot absolute right-2 top-1.5 size-2 rounded-full bg-accent" />}
            </Link>
          </div>
        );
      })}
    </nav>
  );
  const account = (
    <div className="border-t border-line p-3">
      <div className="sb-account flex items-center gap-3 rounded-xl px-2">
        <span title={me?.user.name} className="keep-solid grid size-9 shrink-0 place-items-center rounded-full border border-primary bg-primary text-sm font-bold text-primary-fg">{me?.user.name.slice(0, 1)}</span>
        <div className="sb-account-text min-w-0 flex-1"><p className="truncate text-sm font-semibold">{me?.user.name}</p><p className="text-xs text-muted">{roleLabel[role]}</p></div>
        <button aria-label="Se déconnecter" title="Se déconnecter" onClick={() => { logout(); router.replace('/login'); }} className="rounded-lg border border-transparent p-2 text-muted hover:border-danger/40 hover:bg-danger-soft hover:text-danger"><LogOut className="size-4" /></button>
      </div>
    </div>
  );

  return (
    <div className="app-main min-h-dvh">
      <aside className="app-sidebar fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface lg:flex">
        <div className="sb-head flex h-14 shrink-0 items-center justify-between gap-2 border-b border-line px-4">
          <Link href={homeOf(role)} aria-label="Accueil"><Logo /></Link>
          <button onClick={toggle} aria-label={collapsed ? 'Déplier le menu' : 'Réduire le menu'} aria-expanded={!collapsed} title={`${collapsed ? 'Déplier' : 'Réduire'} le menu ( [ )`}
            className="sb-label rounded-lg border border-transparent p-1.5 text-muted hover:border-line hover:bg-surface-2 hover:text-fg"><ChevronsLeft className="sb-collapse-icon size-4" /></button>
        </div>
        {menu}{account}
      </aside>
      {open && (
        <div className="animate-fade fixed inset-0 z-40 bg-black/55 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="animate-slide keep-mobile flex h-full w-72 max-w-[85vw] flex-col border-r border-line bg-surface" onClick={(e) => e.stopPropagation()}>
            <div className="flex h-14 items-center justify-between border-b border-line px-4"><Logo /><button aria-label="Fermer le menu" onClick={() => setOpen(false)}><X className="size-5" /></button></div>
            {menu}{account}
          </aside>
        </div>
      )}
      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-bg/90 px-3 backdrop-blur sm:px-6">
        <button aria-label="Ouvrir le menu" onClick={() => setOpen(true)} className="rounded-xl p-2 hover:bg-surface-2 lg:hidden"><Menu className="size-5" /></button>
        <button onClick={toggle} aria-label={collapsed ? 'Déplier le menu' : 'Réduire le menu'} title="Réduire ou déplier le menu ( [ )" className="hidden rounded-xl border border-transparent p-2 text-muted hover:border-line hover:bg-surface-2 hover:text-fg lg:block"><Menu className="size-5" /></button>
        {role !== 'platform' && me && me.farms.length > 0 ? (
          <select aria-label="Ferme active" value={farmId ?? ''} onChange={(e) => { switchFarm(e.target.value); router.push('/'); }}
            className="min-w-0 max-w-[55vw] truncate rounded-xl border border-line bg-surface px-3 py-1.5 text-sm font-semibold hover:border-primary">
            {me.farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        ) : <span className="font-bold">{role === 'platform' ? 'Administration de la plateforme' : 'Élevage Manager'}</span>}
        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          {role !== 'platform' && (
            <Link href={`/${role}/notifications`} aria-label={`Notifications (${unread} non lues)`} className="relative rounded-xl border border-transparent p-2 text-muted hover:border-line hover:bg-surface-2 hover:text-fg">
              <Bell className="size-5" />
              {unread > 0 && <span className="absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread}</span>}
            </Link>
          )}
        </div>
      </header>
      <main key={pathname} className="animate-fade w-full px-3 py-5 pb-24 sm:px-6 lg:px-8 lg:pb-10 2xl:px-12">
        {banners?.announcements.map((a) => (
          <div key={a.id} role="alert" className={cx('mb-3 flex items-start gap-3 rounded-xl border p-3 text-sm', bannerTone[a.level])}>
            <Megaphone className="mt-0.5 size-4 shrink-0" /><span><b>{a.title}.</b> {a.body}</span>
          </div>
        ))}
        {banners?.lockReason && <div role="alert" className="mb-3 flex items-start gap-3 rounded-xl border border-danger/60 bg-danger-soft p-3 text-sm font-semibold"><Lock className="mt-0.5 size-4 shrink-0" />{banners.lockReason}</div>}
        {children}
      </main>
      <nav aria-label="Raccourcis" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {bottom.map((item) => (
          <Link key={item.path} href={`/${role}/${item.path}`} className={cx('relative flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-semibold', active(item.path) ? 'text-primary' : 'text-muted')}>
            {active(item.path) && <span aria-hidden className="absolute inset-x-4 top-0 h-0.5 rounded-b-full bg-primary" />}
            <item.icon className="size-5" /><span className="max-w-full truncate px-1">{item.label}</span>
            {!!badges[item.path] && <span className="absolute right-1/4 top-1 size-2 rounded-full bg-accent" />}
          </Link>
        ))}
      </nav>
    </div>
  );
}
