import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Élevage Manager', short_name: 'Élevage', start_url: '/', display: 'standalone',
    background_color: '#f5f6f1', theme_color: '#1c6b46', icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
