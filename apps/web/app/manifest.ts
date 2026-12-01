import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Questera',
    short_name: 'Questera',
    description: 'Create, discover and play real-world adventures.',
    lang: 'en',
    start_url: '/my-hunts',
    scope: '/',
    display: 'standalone',
    background_color: '#fafbfc',
    theme_color: '#20252b',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
