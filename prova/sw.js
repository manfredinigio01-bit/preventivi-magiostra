// Service worker app Preventivi: prima la rete, poi la cache (funziona offline). Non tocca mai le richieste verso GitHub.
const PROVA=self.registration.scope.includes('/prova/');
const CACHE=(PROVA?'prova-':'')+'preventivi-v14';
const PREFISSO=PROVA?'prova-preventivi-':'preventivi-';
const FILES=['./','index.html','stile.css',...['base','foodcost','github','dati','calcolo','allergeni','blocco','schermate','stampa','avvio'].map(n=>`js/${n}.js`),'manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/favicon.png','icons/logo-scritta.png','icons/logo-verde.png','lib/html2canvas.min.js','lib/jspdf.umd.min.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith(PREFISSO)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope)) return;
  if(!PROVA&&u.pathname.includes('/prova/')) return;
  if(u.pathname.endsWith('version.json')) return;
  // no-cache: chiede sempre a GitHub se il file è cambiato (senza, la cache del browser tiene i file vecchi fino a 10 minuti)
  e.respondWith(fetch(e.request.url,{cache:'no-cache',credentials:'same-origin'}).then(r=>{ if(r.ok){const c=r.clone(); caches.open(CACHE).then(x=>x.put(e.request,c));} return r; }).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));
});
