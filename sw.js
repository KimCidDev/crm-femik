// Service worker do CRM Femik: guarda a "casca" da aplicação para abrir rápido
// e funcionar como app instalada. Os dados (Supabase) passam sempre pela rede.
const CACHE = 'crm-femik-v0.8.1';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/config.js', 'js/data.js', 'js/store.js', 'js/ui.js', 'js/forms.js', 'js/install.js', 'js/flow.js', 'js/flow-rules.js', 'js/tz.js', 'js/zoho.js', 'js/drag.js',
  'js/views/dashboard.js', 'js/views/pipeline.js', 'js/views/leads.js', 'js/views/tasks.js', 'js/views/calendar.js',
  'js/views/proposals.js', 'js/views/clients.js', 'js/views/reports.js', 'js/views/team.js', 'js/views/settings.js', 'js/views/programacao.js', 'js/views/limbo.js', 'js/views/raiox-panel.js', 'js/raio-x.js', 'js/i18n.js', 'js/access-code.js', 'js/vendor/raiox-evaluate.js', 'js/vendor/raiox-evaluate-site.js', 'js/vendor/raiox-questions-site.js',
  'icons/logo.svg', 'icons/logo-escuro.svg', 'icons/logo-pdf.jpg', 'js/vendor/jspdf.umd.min.js', 'icons/simbolo.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Mesmo domínio: responde do cache e atualiza em segundo plano.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
