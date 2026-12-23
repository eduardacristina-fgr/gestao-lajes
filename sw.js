/* Gestão de Lajes — guarda o site no aparelho para abrir no canteiro sem rede.
   - Página: tenta a rede (até 4 s); sem rede, abre a cópia guardada.
   - Bibliotecas e fontes: usa a cópia guardada e atualiza quando há rede.
   - Banco do Hydra (dados.hydra.fgr.com.br): nunca guardado aqui; o próprio
     sistema guarda os lançamentos no aparelho e sincroniza quando a rede volta. */
const CACHE = 'gestao-lajes-v4';
const PAGINA = '/index.html';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/', PAGINA, '/manifest.json', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png', '/favicon.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function avisar() { self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage({ tipo: 'nova-versao' }))); }

function comPrazo(p, ms) {
  return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('prazo')), ms); p.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); }); });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'dados.hydra.fgr.com.br') return; // banco: sempre direto

  // A página do sistema: rede primeiro (até 8 s); se a rede demorar, abre a cópia guardada
  // e continua baixando a versão nova em segundo plano, avisando a tela quando chegar.
  if (req.mode === 'navigate' || (url.origin === location.origin && (url.pathname === '/' || url.pathname === PAGINA))) {
    let usouCopia = false;
    const tag = r => r ? (r.headers.get('etag') || r.headers.get('last-modified') || '') : '';
    const rede = (async () => {
      const cache = await caches.open(CACHE);
      const r = await fetch(req, { cache: 'no-store' });
      if (r && r.ok) {
        const velha = await cache.match(PAGINA);
        await cache.put(PAGINA, r.clone());
        if (usouCopia && velha && tag(velha) !== tag(r)) avisar();
      }
      return r;
    })();
    e.waitUntil(rede.catch(() => null));
    e.respondWith((async () => {
      try { return await comPrazo(rede, 8000); }
      catch (err) {
        usouCopia = true;
        const cache = await caches.open(CACHE);
        return (await cache.match(PAGINA)) || (await cache.match('/')) || (await rede.catch(() => null)) || new Response('Sem rede e sem cópia guardada. Abra o site uma vez com rede FGR/VPN.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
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
