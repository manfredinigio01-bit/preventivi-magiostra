'use strict';
/* ===================== AZIONI ===================== */
function apri(p,tab){ P=p; TAB=tab; render(); scrollTo(0,0); }
function cambia(){ commit(); outs(); }
// da "a ospite" a "in tutto" e ritorno: la quantità totale resta la stessa
function cambiaModo(i,m){ const l=P.piatti[i], N=calcPrev(P).N; m=m==='tot'?'tot':''; if((l.m||'')===m) return;
  if(m==='tot'){ const t=n0(l.q)*persDi(l,N); l.q=String(l.u==='etto'?Math.round(t):Math.ceil(t-1e-9)); }
  else { const k=persDi(l,N); l.q=k>0?String(l.u==='etto'?Math.round(n0(l.q)/k):Math.round(n0(l.q)/k*100)/100):l.q; }
  l.m=m; commit(); render(); }

document.addEventListener('input',e=>{ const t=e.target;
  if(P&&t.dataset.l&&/^piatti\.\d+\.m$/.test(t.dataset.l)){ cambiaModo(+t.dataset.l.split('.')[1],t.value); return; }
  if(P&&t.dataset.l&&/^piatti\.\d+\.u$/.test(t.dataset.l)){ const l=P.piatti[+t.dataset.l.split('.')[1]]; if(l.u!==t.value){ l.u=t.value; commit(); render(); toast('Controlla il prezzo: ora è '+UP[l.u]); } return; }
  if(t.id==='q'){ Q=t.value; renderRes(); return; }
  const v=t.type==='checkbox'?t.checked:t.value;
  if(t.dataset.s){ PV.impostazioni[t.dataset.s]=v; commit(true); return; }
  if(t.dataset.sl){ const [a,i,k]=t.dataset.sl.split('.'); PV.impostazioni[a][i][k]=v; commit(true); return; }
  if(!P) return;
  if(t.dataset.f){ P[t.dataset.f]=v; cambia(); }
  else if(t.dataset.l){ const [a,i,k]=t.dataset.l.split('.'); P[a][i][k]=v; cambia(); }
});
document.addEventListener('change',e=>{ const t=e.target;
  if(t.dataset.f==='presenti'&&P){ // tempistiche: se non le hai toccate, prendono quelle della nuova modalità
    const prima=P.tempi.length?Object.keys(TEMPI).find(m=>JSON.stringify(P.tempi)===JSON.stringify(tempiDi(m))):null; if(prima&&prima!==t.value){ P.tempi=tempiDi(t.value); commit(); } }
  if(!P) return;
  // cambi che modificano le schermate: si ridisegnano quando il campo è stato lasciato
  if(t.dataset.f==='presenti'||t.dataset.f==='tipo'||(t.dataset.l&&/\.(rid|pers)$/.test(t.dataset.l))||(TAB==='riepilogo'&&(t.dataset.f||t.dataset.l))) render();
});
document.addEventListener('keydown',e=>{ if(e.key==='Enter'&&e.target.id==='q'){ const b=document.querySelector('#res [data-act=add]'); if(b){ e.preventDefault(); b.click(); } }
  if(e.key==='Enter'&&$('#lock')&&!$('#lock').classList.contains('hidden')){ const b=$('#lockbox [data-act=unlock],#lockbox [data-act=setup]'); if(b){ e.preventDefault(); b.click(); } } });

document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-tab],[data-act]'); if(!b||b.disabled) return;
  if(b.dataset.tab){ TAB=b.dataset.tab; render(); scrollTo(0,0); return; }
  const a=b.dataset.act, i=+b.dataset.i;
  switch(a){
    case 'unlock': return doUnlock();
    case 'setup': return doSetup();
    case 'pwchange': return pwDialog();
    case 'pwsave': return pwSave();
    case 'lock': return lockNow();
    case 'reset': e.preventDefault(); return doReset();
    case 'aggiorna': b.disabled=true; b.textContent='Aggiorno…'; try{ if(window.caches) for(const k of await caches.keys()) if(k.startsWith(PFX?'prova-preventivi-':'preventivi-')) await caches.delete(k); if('serviceWorker' in navigator){ const rg=await navigator.serviceWorker.getRegistration(); if(rg) await rg.update(); } }catch(err){} location.reload(); return;
    case 'dlgclose': $('#dlg').close(); return;
    case 'new': { const p=nuovo(); PV.preventivi.push(p); apri(p,'evento'); commit(); return; }
    case 'open': return apri(getP(b.dataset.id),'evento');
    case 'dup': { const s=getP(b.dataset.id); const p=sanitizeP(JSON.parse(JSON.stringify(s))); Object.assign(p,{id:uid('pv-'),numero:prossimoNumero(),creato:now(),stato:'bozza',cliente:(s.cliente||'')+' (copia)',updatedAt:0}); p.tempi.forEach(t=>t.ok=false); PV.preventivi.push(p); apri(p,'evento'); commit(); toast('Copia creata: cambia cliente e data'); return; }
    case 'delq': if(!b.dataset.sure){ b.dataset.sure='1'; b.textContent='Sicuro? Premi ancora'; return; } { const p=getP(b.dataset.id); p.deleted=true; P=p; commit(); P=null; render(); toast('Preventivo eliminato'); return; }
  }
  if(a==='sadd'){ PV.impostazioni[b.dataset.arr].push(b.dataset.arr==='bevande'?{n:'Nuova bevanda',x:'0',c:'',p:''}:{n:'Nuova attrezzatura',f:'nostra',c:'0',p:'0'}); commit(true); render(); return; }
  if(a==='sdel'){ PV.impostazioni[b.dataset.arr].splice(i,1); commit(true); render(); return; }
  if(!P) return;
  switch(a){
    case 'add': { const it=CAT.find(d=>d.key===b.dataset.k); if(!it) return; P.piatti.push(lineaDa(it,P)); commit(); render(); toast('Aggiunto: '+it.n); return; }
    case 'custom': P.piatti.push({n:'Nuovo piatto',c:'Gastronomia',u:'porz',p:'',q:'1',rid:'',aid:'',cu:'',m:'',pers:''}); commit(); render(); return;
    case 'std': P.piatti.forEach(l=>{ if(l.m!=='tot') l.q=stdQ(l,P); }); commit(); render(); toast('Porzioni standard per '+TIPI[P.tipo][0]+(P.piatti.some(l=>l.m==='tot')?' (i piatti "in tutto" restano come sono)':'')); return;
    case 'cf': CF=b.dataset.c; document.querySelectorAll('[data-act=cf]').forEach(c=>c.classList.toggle('on',c===b)); renderRes(); return;
    case 'del': P[b.dataset.arr].splice(i,1); commit(); render(); return;
    case 'su': case 'giu': { const j=a==='su'?i-1:i+1; if(j<0||j>=P.piatti.length) return; [P.piatti[i],P.piatti[j]]=[P.piatti[j],P.piatti[i]]; commit(); render(); return; }
    case 'nogruppi': P.piatti.forEach(l=>l.g=''); commit(); render(); toast('Tutti i piatti in un unico elenco'); return;
    case 'bev': { const x=IMP().bevande[i]||{n:'Bevanda',x:'0',c:'',p:''}; P.bevande.push({n:x.n,q:String(Math.ceil(teste(P)*n0(x.x))),c:x.c,p:x.p}); commit(); render(); return; }
    case 'att': { const x=IMP().attrezzatura[i]||{n:'Materiale',f:'nostra',c:'0',p:'0'}; P.attr.push({n:x.n,f:x.f,q:String(x.f==='usa e getta'?teste(P):1),c:x.c,p:x.p,porta:true}); commit(); render(); return; }
    case 'qn': P.attr[i].q=String(teste(P)); commit(); render(); return;
    case 'addstaff': P.staff.push({r:'Aiuto',n:'1',hp:'0',he:'4',c:IMP().costoOrario,p:IMP().prezzoServizio}); commit(); render(); return;
    case 'svuotatempi': P.tempi=[]; commit(); render(); return;
    case 'addstep': P.tempi.push({t:'Nuovo passaggio',d:'0',h:'0',ok:false}); commit(); render(); return;
    case 'print': return sceltaStampa(b.dataset.t);
    case 'aldlg': return alDialog(i);
    case 'alok': return alOk(i);
    case 'alvia': return alVia(i);
    case 'antstampa': return antStampa();
    case 'antpdf': return antPDF();
    case 'antchiudi': return chiudiAnteprima();
    case 'antrifai': return sceltaStampa(ANT_TIPO);
    case 'copycli': return copiaTesto();
  }
});

/* ===================== AGGIORNAMENTI ===================== */
async function checkUpdate(){
  try{ const r=await fetch('version.json?'+Date.now(),{cache:'no-store'}); const j=await r.json();
    if(!j.version||j.version===APP_VERSION) return;
    let bar=$('#updbar'); if(!bar){ bar=document.createElement('div'); bar.id='updbar'; document.body.prepend(bar); }
    bar.innerHTML=`È pronta la versione <b>${esc(j.version)}</b>${j.note?' — '+esc(j.note):''} <button class="b sm p" data-act="aggiorna">Aggiorna ora</button>`;
  }catch(e){}
}
$('#ver').textContent='v'+APP_VERSION;
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost')) navigator.serviceWorker.register('sw.js').catch(()=>{});
checkUpdate(); setInterval(checkUpdate,5*60000);
addEventListener('focus',checkUpdate); document.addEventListener('visibilitychange',()=>{ if(!document.hidden) checkUpdate(); });
showLock();
