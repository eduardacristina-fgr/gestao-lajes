/* Gestão de Lajes — service worker v5
   - Página: SEMPRE busca a versão do servidor (sem prazo). Só usa a cópia guardada
     quando o aparelho está sem rede. Assim o app nunca fica preso numa versão antiga.
   - Ao instalar uma versão nova, recarrega as janelas abertas do app.
   - Bibliotecas e fontes: cópia guardada + atualização em segundo plano.
   - Banco do Hydra (dados.hydra.fgr.com.br): nunca passa por aqui. */
const CACHE = 'gestao-lajes-v5';
const PAGINA = '/index.html';
const EXTRAS = ['/manifest.json', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png', '/favicon.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  // aquece a cópia offline sem travar a instalação (se falhar, tenta na próxima abertura)
  e.waitUntil(caches.open(CACHE).then(c => Promise.all([PAGINA].concat(EXTRAS).map(u => fetch(u, { cache: 'no-store' }).then(r => r.ok ? c.put(u, r) : null).catch(() => null)))).catch(() => null));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const ks = await caches.keys();
    await Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
    // recarrega as janelas abertas para já usarem a versão nova
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    cs.forEach(c => { try { c.postMessage({ tipo: 'nova-versao' }); if ('navigate' in c) c.navigate(c.url).catch(() => null); } catch (err) { } });
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'dados.hydra.fgr.com.br') return; // banco: sempre direto

  if (req.mode === 'navigate' || (url.origin === location.origin && (url.pathname === '/' || url.pathname === PAGINA))) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const r = await fetch(req, { cache: 'no-store' });
        if (r && r.ok) cache.put(PAGINA, r.clone()).catch(() => null);
        return r;
      } catch (err) {
        return (await cache.match(PAGINA)) || new Response('Sem rede e sem cópia guardada. Abra o app uma vez com internet (rede FGR/VPN).', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  if (url.origin !== location.origin && !/cdnjs|fonts\.(googleapis|gstatic)/.test(url.hostname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardada = await cache.match(req);
    const daRede = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) cache.put(req, r.clone()).catch(() => null); return r; }).catch(() => null);
    return guardada || (await daRede) || new Response('', { status: 504 });
  })());
});
