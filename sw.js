/* Gestão de Lajes — guarda o site no aparelho para abrir no canteiro sem rede.
   - Página: tenta a rede (até 4 s); sem rede, abre a cópia guardada.
   - Bibliotecas e fontes: usa a cópia guardada e atualiza quando há rede.
   - Banco do Hydra (dados.hydra.fgr.com.br): nunca guardado aqui; o próprio
     sistema guarda os lançamentos no aparelho e sincroniza quando a rede volta. */
const CACHE = 'gestao-lajes-v3';
const PAGINA = '/index.html';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/', PAGINA, '/manifest.json', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png', '/favicon.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function comPrazo(p, ms) {
  return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('prazo')), ms); p.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); }); });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'dados.hydra.fgr.com.br') return; // banco: sempre direto

  // A página do sistema: rede primeiro, cópia guardada se não houver rede
  if (req.mode === 'navigate' || (url.origin === location.origin && (url.pathname === '/' || url.pathname === PAGINA))) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const r = await comPrazo(fetch(req, { cache: 'no-store' }), 4000);
        if (r && r.ok) { cache.put(PAGINA, r.clone()); }
        return r;
      } catch (err) {
        return (await cache.match(PAGINA)) || (await cache.match('/')) || new Response('Sem rede e sem cópia guardada. Abra o site uma vez com rede FGR/VPN.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  // Bibliotecas (cdnjs), fontes (Google) e demais arquivos: cópia guardada + atualização
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardada = await cache.match(req);
    const daRede = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) cache.put(req, r.clone()); return r; }).catch(() => null);
    return guardada || (await daRede) || new Response('', { status: 504 });
  })());
});
