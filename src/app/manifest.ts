import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'LIFT',
    short_name: 'LIFT',
    description: '오늘 할 루틴과 다음 무게',
    lang: 'ko',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#e9f4fc',
    theme_color: '#e9f4fc',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
