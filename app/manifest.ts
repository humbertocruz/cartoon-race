import type { MetadataRoute } from 'next';

// O que o navegador usa para instalar o jogo na tela de início ou no computador.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: 'CarToon Race', short_name: 'CarToon Race', lang: 'pt-BR',
    description: 'Corrida de resistência com cara de fliperama.',
    start_url: '/', scope: '/', display: 'fullscreen', orientation: 'any',
    background_color: '#02022b', theme_color: '#4a1220', categories: ['games'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
