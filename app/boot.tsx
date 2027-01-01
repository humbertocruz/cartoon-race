'use client';
import { useEffect } from 'react';

let started = false;
export function Boot() {
  useEffect(() => {
    if (started) return;
    started = true;
    install();
    import('../game/main.js').then(m => m.startGame()).then(offline);
  }, []);
  return null;
}

type InstallPrompt = Event & { prompt(): Promise<unknown> };

// Botão "Instalar": no Android e no computador abre o pedido do navegador; no iPhone só dá para explicar o caminho.
function install() {
  const button = document.getElementById('install') as HTMLButtonElement;
  if (matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) return;
  let prompt: InstallPrompt | null = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e as InstallPrompt; button.hidden = false; });
  addEventListener('appinstalled', () => { button.hidden = true; });
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) button.hidden = false;
  button.addEventListener('click', async () => {
    if (ios) { button.textContent = 'Compartilhar → Tela de Início'; return; }
    await prompt?.prompt(); prompt = null; button.hidden = true;
  });
}

// Depois que o jogo carregou, guarda o que foi usado para abrir sem internet. Só no site publicado.
async function offline() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const used = performance.getEntriesByType('resource').map(r => r.name)
      .filter(u => u.startsWith(location.origin) && !/\/api\/|\.mp3/.test(u));
    const cache = await caches.open('cartoonrace-1');
    await Promise.allSettled([...new Set(['/', ...used])].map(u => cache.add(u)));
  } catch { /* navegador sem suporte ou modo privado: o jogo segue normal */ }
}
