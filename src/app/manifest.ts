import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Horas de Estudo',
    short_name: 'Estudo',
    description: 'Controle pessoal de horas de estudo, revisão e questões',
    start_url: '/',
    display: 'standalone',
    background_color: '#F7F7F5',
    theme_color: '#F7F7F5',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  }
}
