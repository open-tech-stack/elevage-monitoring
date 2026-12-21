'use client';
import { Copy, MessageCircle } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import type { Credentials } from '@/services/farm.service';

export function CredentialsModal({ list, onClose }: { list: Credentials[]; onClose: () => void }) {
  const toast = useToast();
  const message = (c: Credentials) => `Bonjour ${c.name}. Accès Élevage Manager : téléphone ${c.phone}, code ${c.code}. Ne partagez pas ce code.`;
  return (
    <Modal open={list.length > 0} onClose={onClose} title="Codes d’accès">
      <p className="mb-3 text-sm text-muted">Affichés une seule fois. Envoyez-les maintenant.</p>
      <ul className="space-y-3">
        {list.map((c) => (
          <li key={c.phone} className="rounded-xl border border-line p-3">
            <p className="font-bold">{c.name} <span className="text-xs font-normal text-muted">{c.phone}</span></p>
            {c.code ? <>
              <p className="my-1 text-3xl font-extrabold tracking-[.3em] text-primary">{c.code}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(message(c)).then(() => toast('Message copié'), () => toast('Copie impossible', 'error'))}><Copy className="size-3.5" />Copier</Button>
                <a className="inline-flex min-h-8 items-center gap-2 rounded-xl border border-line px-3 text-xs font-semibold hover:bg-surface-2" href={`https://wa.me/226${c.phone.slice(-8)}?text=${encodeURIComponent(message(c))}`} target="_blank" rel="noreferrer"><MessageCircle className="size-3.5" />WhatsApp</a>
                <a className="inline-flex min-h-8 items-center rounded-xl border border-line px-3 text-xs font-semibold hover:bg-surface-2" href={`sms:${c.phone}?body=${encodeURIComponent(message(c))}`}>SMS</a>
              </div>
            </> : <p className="text-sm">Ce numéro a déjà un compte : la personne garde son code.</p>}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
