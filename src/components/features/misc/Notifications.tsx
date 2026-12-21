'use client';
import { useRouter } from 'next/navigation';
import { BellOff, CheckCheck } from 'lucide-react';
import { useFarm } from '@/context/FarmContext';
import { useAction } from '@/hooks/useAction';
import { operationService } from '@/services/operation.service';
import { Button, Empty, PageHeader, cx } from '@/components/ui';

export function Notifications() {
  const { notifications, base } = useFarm();
  const { run } = useAction();
  const router = useRouter();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Notifications" actions={notifications.some((n) => !n.read) && <Button variant="secondary" onClick={() => run(() => operationService.readNotifications())}><CheckCheck className="size-4" />Tout marquer lu</Button>} />
      {!notifications.length && <Empty icon={<BellOff className="size-8" />} title="Rien de nouveau" />}
      <ul className="space-y-2">
        {notifications.slice(0, 50).map((n) => (
          <li key={n.id}>
            <button onClick={async () => { if (!n.read) await run(() => operationService.readNotifications([n.id])); if (n.href !== undefined) router.push(n.href ? `${base}/${n.href.split('/').map(encodeURIComponent).join('/')}` : base); }}
              className={cx('animate-in flex w-full items-start gap-3 rounded-xl border p-3 text-left hover:border-primary', n.read ? 'border-line bg-surface' : 'border-primary/40 bg-primary-soft')}>
              <span className={cx('mt-1.5 size-2.5 shrink-0 rounded-full', { info: 'bg-info', warning: 'bg-accent', urgent: 'bg-danger' }[n.level])} />
              <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{n.title}</span><span className="block text-sm text-muted">{n.body}</span></span>
              <span className="text-xs tabular-nums text-muted">{n.at}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
