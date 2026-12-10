/* Tiene in memoria l'app perché si apra subito, anche con poca rete. I dati non passano mai di qui. */
const NOME = 'gestionale-versione-19';
const GUSCIO = ['./', 'manifest.webmanifest', 'icona-192.png', 'icona-180.png', 'risposte.html', 'risposte.webmanifest', 'risposte-192.png', 'risposte-180.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(NOME).then(c => c.addAll(GUSCIO)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== NOME).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  /* Le pagine per gli ospiti (checkin.html e chat.html) non passano di qui: si prendono sempre dalla rete e non si conservano, altrimenti finirebbero al posto del gestionale. */
  if (/\/(checkin|chat)\.html$/.test(u.pathname)) return;
  const nostro = u.origin === location.origin, libreria = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(u.hostname);
  if (!nostro && !libreria) return;
  /* Le pagine sono due: il gestionale e l'assistente per le risposte. Ognuna ha la sua copia in memoria. */
  if (r.mode === 'navigate') { const pagina = /\/risposte\.html$/.test(u.pathname) ? 'risposte.html' : './'; e.respondWith(fetch(r).then(x => { if (x.ok) { const copia = x.clone(); caches.open(NOME).then(c => c.put(pagina, copia)); } return x; }).catch(() => caches.match(pagina))); return; }
  e.respondWith(caches.match(r).then(m => { const rete = fetch(r).then(x => { if (x.ok || x.type === 'opaque') { const copia = x.clone(); caches.open(NOME).then(c => c.put(r, copia)); } return x; }).catch(() => m); return m || rete; }));
});
