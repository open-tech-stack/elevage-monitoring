import Link from 'next/link';
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div><p className="text-5xl font-extrabold text-primary">404</p><p className="mt-2 text-muted">Cette page n’existe pas.</p><Link href="/" className="mt-4 inline-block font-semibold text-primary underline">Retour à l’accueil</Link></div>
    </main>
  );
}
