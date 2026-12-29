'use client';
import { useEffect, useState } from 'react';
import { isMediaRef, mediaUrl } from '@/lib/api/real/media';

/** Affiche une image : adresse directe, photo locale (data:) ou fichier privé du serveur (« media:<id> », lu avec la connexion). */
export function SecureImage({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(src && !isMediaRef(src) ? src : null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!src) { setUrl(null); return; }
    if (!isMediaRef(src)) { setUrl(src); return; }
    let live = true; setFailed(false); setUrl(null);
    mediaUrl(src).then((u) => { if (live) setUrl(u); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [src]);
  if (failed) return <p className="text-xs text-muted">Photo indisponible.</p>;
  if (!url) return <div className={`${className ?? ''} animate-pulse bg-surface-2`} style={{ minHeight: 64, minWidth: 96 }} aria-label="Chargement de la photo" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className={className} />;
}
