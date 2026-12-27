'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import type { Tone } from '@/config/labels';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

const variants = {
  primary: 'border border-primary bg-primary text-primary-fg hover:brightness-110 shadow-sm',
  secondary: 'border border-line bg-surface hover:border-primary hover:bg-surface-2',
  ghost: 'hover:bg-surface-2 text-muted hover:text-fg',
  danger: 'bg-danger-soft text-danger border border-danger/30 hover:border-danger',
};
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants; size?: 'sm' | 'md' | 'lg'; loading?: boolean };
const btn = (variant: keyof typeof variants, size: 'sm' | 'md' | 'lg') =>
  cx('inline-flex items-center justify-center gap-2 rounded-xl font-semibold active:scale-[.98] disabled:opacity-50', variants[variant],
    size === 'sm' ? 'min-h-8 px-3 text-xs' : size === 'lg' ? 'min-h-12 px-5 text-base' : 'min-h-10 px-4 text-sm');

export function Button({ variant = 'primary', size = 'md', loading, children, className, disabled, type = 'button', ...props }: BtnProps) {
  return (
    <button type={type} className={cx(btn(variant, size), className)} disabled={disabled || loading} {...props}>
      {loading && <Loader2 className="size-4 animate-spin" />}{children}
    </button>
  );
}
export function LinkButton({ href, variant = 'primary', size = 'md', className, children }: { href: string; variant?: keyof typeof variants; size?: 'sm' | 'md' | 'lg'; className?: string; children: React.ReactNode }) {
  return <Link href={href} className={cx(btn(variant, size), className)}>{children}</Link>;
}

export function Card({ title, action, children, className }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx('animate-in min-w-0 card-shadow rounded-2xl border border-line bg-surface p-4 sm:p-5', className)}>
      {(title || action) && (
        <header className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line-soft pb-3">
          <h2 className="text-sm font-bold tracking-tight">{title}</h2>{action}
        </header>
      )}
      {children}
    </section>
  );
}

const tones: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-muted', primary: 'bg-primary-soft text-primary', accent: 'bg-accent-soft text-accent',
  danger: 'bg-danger-soft text-danger', warn: 'bg-warn-soft text-warn', info: 'bg-info-soft text-info',
};
const bars: Record<Tone, string> = { neutral: 'bg-line', primary: 'bg-primary', accent: 'bg-accent', danger: 'bg-danger', warn: 'bg-warn', info: 'bg-info' };
export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: React.ReactNode }) => (
  <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-current/25 px-2.5 py-0.5 text-[11px] font-semibold', tones[tone])}>{children}</span>
);

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone = 'neutral', icon }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: Tone; icon?: React.ReactNode }) {
  return (
    <div className="animate-in card-shadow relative min-w-0 overflow-hidden rounded-2xl border border-line bg-surface p-4 pl-5"><span aria-hidden className={cx('absolute inset-y-0 left-0 w-1', bars[tone])} />
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted">{label}{icon && <span className={cx('rounded-lg p-1.5', tones[tone])}>{icon}</span>}</div>
      <div className="mt-1 text-xl font-extrabold tabular-nums tracking-tight sm:text-2xl">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export const Progress = ({ value, tone = 'primary' }: { value: number; tone?: 'primary' | 'accent' | 'danger' | 'warn' }) => (
  <div className="h-2.5 overflow-hidden rounded-full border border-line-soft bg-surface-2">
    <div className={cx('h-full rounded-full transition-all duration-700', { primary: 'bg-primary', accent: 'bg-accent', danger: 'bg-danger', warn: 'bg-warn' }[tone])} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
  </div>
);

export function ScoreRing({ value }: { value: number }) {
  const r = 42, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 100 100" className="size-28 shrink-0" role="img" aria-label={`Score ${value} sur 100`}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="10" />
      <circle cx="50" cy="50" r={r} fill="none" stroke={value >= 75 ? 'var(--primary)' : value >= 50 ? 'var(--accent)' : 'var(--danger)'} strokeWidth="10" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c - (c * value) / 100} transform="rotate(-90 50 50)" style={{ transition: 'stroke-dashoffset .8s ease' }} />
      <text x="50" y="56" textAnchor="middle" fill="var(--fg)" fontSize="24" fontWeight="800">{value}</text>
    </svg>
  );
}

export const Empty = ({ icon, title, children }: { icon?: React.ReactNode; title: string; children?: React.ReactNode }) => (
  <div className="animate-fade flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-6 py-10 text-center">
    {icon && <span className="text-muted">{icon}</span>}
    <p className="font-semibold">{title}</p>
    {children && <div className="max-w-sm text-sm text-muted">{children}</div>}
  </div>
);

export const Skeleton = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Chargement">
    <div className="skeleton h-8 w-52 rounded-lg" />
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}</div>
    <div className="skeleton h-64 rounded-2xl" />
  </div>
);

export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', key);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="animate-fade fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="animate-in max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-line bg-surface p-5 shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button onClick={onClose} aria-label="Fermer" className="rounded-lg p-1.5 text-muted hover:bg-surface-2"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <label className="block"><span className="mb-1 block text-xs font-semibold text-muted">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}</label>
);

export function Tabs<T extends string>({ items, value, onChange }: { items: { id: T; label: string; count?: number }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div role="tablist" className="no-print mb-4 flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface-2 p-1">
      {items.map((t) => (
        <button key={t.id} role="tab" aria-selected={t.id === value} onClick={() => onChange(t.id)}
          className={cx('flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold', t.id === value ? 'keep-solid border border-line bg-surface shadow-sm' : 'text-muted hover:text-fg')}>
          {t.label}{!!t.count && <Badge tone="accent">{t.count}</Badge>}
        </button>
      ))}
    </div>
  );
}

export function Table({ head, rows, empty = 'Aucune donnée.' }: { head: string[]; rows: React.ReactNode[][]; empty?: string }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted">{empty}</p>;
  return (
    <>
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-line bg-surface-2/60 text-xs text-muted">{head.map((h) => <th key={h} className="px-2 py-2 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line-soft last:border-0 hover:bg-surface-2/60">{r.map((c, j) => <td key={j} className="px-2 py-2.5 align-middle">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <ul className="space-y-2 sm:hidden">
        {rows.map((r, i) => (
          <li key={i} className="rounded-xl border border-line p-3 text-sm">
            {r.map((c, j) => <div key={j} className="flex items-center justify-between gap-3 py-0.5"><span className="text-xs text-muted">{head[j]}</span><span className="min-w-0 text-right">{c}</span></div>)}
          </li>
        ))}
      </ul>
    </>
  );
}
