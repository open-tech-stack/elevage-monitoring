import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import './globals.css';
import { Providers } from '@/context/Providers';

export const metadata: Metadata = {
  title: 'Élevage Manager',
  description: 'Suivi d’élevage : tâches, santé, stock, finances et formation.',
  applicationName: 'Élevage Manager',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#1c6b46' };

const themeScript = `try{var t=localStorage.getItem('em-theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark');if(localStorage.getItem('em-sidebar')==='collapsed')document.documentElement.dataset.sidebar='collapsed'}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body className="min-h-dvh"><Providers>{children}</Providers></body>
    </html>
  );
}
