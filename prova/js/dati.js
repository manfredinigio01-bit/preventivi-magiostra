'use strict';
/* ===================== STATO ===================== */
let KEY=null;      // chiave AES in memoria, solo ad app sbloccata
let CFG=null;      // {token, repo, nome}
let PV=null;       // {version, updatedAt, preventivi:[]}  ← questa app
let S=null;        // ricettario della Cucina (SOLA LETTURA): serve a foodcost.js
let CUC_AT=null;   // quando è stato letto il ricettario
let CAT=[];        // piatti tra cui scegliere
let P=null;        // preventivo aperto
let TAB='elenco', Q='', CF='tutte';
let dirty=false, syncing=false, pending=false;

/* ===================== PREVENTIVI: pulizia e unione ===================== */
const str=(v,max=4000)=>String(v??'').slice(0,max);
const nn=(v,min=-1e9,max=1e9)=>{ const n=num(v); return n==null?null:Math.min(max,Math.max(min,n)); };
// date delle modifiche in millesimi di secondo: il limite di nn() (un miliardo) le schiacciava tutte allo stesso valore,
// così non si capiva più quale modifica era la più recente e l'archivio veniva riscritto uguale a ogni giro (corretto il 29/12/2026)
const dataMod=v=>nn(v,0,9e15)||0;
const okid=(v,p)=>ID_OK.test(String(v||''))?String(v):uid(p);
const TIPI={cena:['Cena servita',1],buffet:['Buffet / aperitivo',.6],catering:['Catering in consegna',.8],evento:['Evento / festa',.7]};
const STATI=['bozza','inviato','confermato','fatto','perso'];
const UNITA=['etto','pz','porz'];
const FONTI=['nostra','noleggio','usa e getta','del cliente'];
const MODI={si:'Servizio con nostro personale sul posto',consegna:'Consegna nostra (senza servizio)',ritiro:'Ritiro in bottega dal cliente'};
const modo=p=>p.presenti==='no'?'consegna':(MODI[p.presenti]?p.presenti:'si');
// i campi numerici restano testo finché li scrivi (per non perdere la virgola), il calcolo li legge con num()
const nstr=v=>v==null?'':str(v,20);
function emptyPV(){ return {version:1,updatedAt:0,preventivi:[],impostazioni:sanitizeImp(null)}; }
function sanitizeImp(m){
  m=m&&typeof m==='object'?m:{}; const d=IMP_DEF();
  const o={updatedAt:dataMod(m.updatedAt)};
  for(const k of ['costoOrario','prezzoCuoco','prezzoServizio','eurkm','iva','impr','fc','obiettivo']) o[k]=m[k]!=null&&String(m[k]).trim()!==''?nstr(m[k]):d[k];
  o.condizioni=typeof m.condizioni==='string'?str(m.condizioni,3000):d.condizioni;
  o.attrezzatura=(Array.isArray(m.attrezzatura)?m.attrezzatura:d.attrezzatura).slice(0,80).map(a=>({n:str(a.n,120),f:FONTI.includes(a.f)?a.f:'nostra',c:nstr(a.c),p:nstr(a.p)})).filter(a=>a.n);
  o.bevande=(Array.isArray(m.bevande)?m.bevande:d.bevande).slice(0,40).map(b=>({n:str(b.n,120),x:nstr(b.x),c:nstr(b.c),p:nstr(b.p)})).filter(b=>b.n);
  return o;
}
function sanitizeP(p){
  p=p&&typeof p==='object'?p:{};
  const arr=(a,n)=>(Array.isArray(a)?a:[]).slice(0,n);
  return {id:okid(p.id,'pv-'),numero:str(p.numero,20),creato:dataMod(p.creato)||now(),updatedAt:dataMod(p.updatedAt),deleted:!!p.deleted,
    stato:STATI.includes(p.stato)?p.stato:'bozza',cliente:str(p.cliente,120),telefono:str(p.telefono,40),email:str(p.email,120),
    tipo:TIPI[p.tipo]?p.tipo:'cena',data:/^\d{4}-\d{2}-\d{2}$/.test(p.data||'')?p.data:'',ora:/^\d{2}:\d{2}$/.test(p.ora||'')?p.ora:'',luogo:str(p.luogo,200),
    km:nstr(p.km),ospiti:nstr(p.ospiti),bambini:nstr(p.bambini),presenti:modo(p),oraConsegna:/^\d{2}:\d{2}$/.test(p.oraConsegna||'')?p.oraConsegna:'',allergie:str(p.allergie,1500),
    piatti:arr(p.piatti,80).map(l=>({n:str(l.n,160),c:str(l.c,60),g:str(l.g,60),src:/^[ra]:[A-Za-z0-9_-]{1,80}$/.test(l.src||'')?l.src:'',u:UNITA.includes(l.u)?l.u:'porz',p:nstr(l.p),q:nstr(l.q),rid:l.rid&&ID_OK.test(l.rid)?l.rid:'',aid:l.aid&&ID_OK.test(l.aid)?l.aid:'',cu:nstr(l.cu),m:l.m==='tot'?'tot':'',pers:nstr(l.pers),al:(Array.isArray(l.al)?l.al:[]).filter((k,j,a)=>AL_KEYS.includes(k)&&a.indexOf(k)===j),alOk:!!l.alOk,ingr:str(l.ingr,2000)})).filter(l=>l.n),
    bevande:arr(p.bevande,40).map(l=>({n:str(l.n,120),q:nstr(l.q),c:nstr(l.c),p:nstr(l.p)})),
    staff:arr(p.staff,30).map(l=>({r:str(l.r,60),n:nstr(l.n),hp:nstr(l.hp),he:nstr(l.he),c:nstr(l.c),p:nstr(l.p)})),
    attr:arr(p.attr,80).map(l=>({n:str(l.n,120),f:FONTI.includes(l.f)?l.f:'nostra',q:nstr(l.q),c:nstr(l.c),p:nstr(l.p),porta:l.porta!==false})),
    tempi:arr(p.tempi,30).map(t=>({t:str(t.t,80),d:nstr(t.d),h:nstr(t.h),ok:!!t.ok})),
    viaggi:nstr(p.viaggi),eurkm:nstr(p.eurkm),fc:nstr(p.fc),impr:nstr(p.impr),sconto:nstr(p.sconto),iva:nstr(p.iva),obiettivo:nstr(p.obiettivo),
    dettaglio:p.dettaglio==='voci'?'voci':'totale',appunti:str(p.appunti,6000),condizioni:str(p.condizioni,3000)};
}
function sanitizePV(D){ const o=emptyPV(); if(!D||typeof D!=='object') return o; o.preventivi=(Array.isArray(D.preventivi)?D.preventivi:[]).slice(0,5000).map(sanitizeP); o.impostazioni=sanitizeImp(D.impostazioni); o.updatedAt=dataMod(D.updatedAt); return o; }
function mergePV(a,b){ // b = archivio online: a parità vince b
  const m=new Map(); for(const x of a.preventivi) m.set(x.id,x); for(const y of b.preventivi){ const x=m.get(y.id); if(!x||(y.updatedAt||0)>=(x.updatedAt||0)) m.set(y.id,y); }
  const ia=a.impostazioni||sanitizeImp(null), ib=b.impostazioni||sanitizeImp(null);
  return {version:1,updatedAt:Math.max(a.updatedAt||0,b.updatedAt||0),preventivi:[...m.values()],impostazioni:(ib.updatedAt||0)>=(ia.updatedAt||0)?ib:ia};
}
const canon=d=>{ const m=mergePV(d,{version:1,updatedAt:0,preventivi:[],impostazioni:{updatedAt:-1}}); return JSON.stringify([m.preventivi.sort((x,y)=>x.id<y.id?-1:1),m.impostazioni]); };
const touch=x=>{ x.updatedAt=Math.max(now(),(x.updatedAt||0)+1); };
const lista=()=>PV.preventivi.filter(p=>!p.deleted);
const getP=id=>PV.preventivi.find(p=>p.id===id);

/* ===================== RICETTARIO DELLA CUCINA (sola lettura) ===================== */
function sanitizeCuc(D){
  const o={parametri:{costoOrario:18,energiaOra:5,affittoMese:400,settimaneMese:4,giorniSettimana:5,oreGiorno:6,quotaAffitto:.5,iva:.1,ricaricoDef:.7,packagingDef:.1,altriFissiMese:230},ingredienti:[],packaging:[],ricette:[],archivio:[]};
  if(!D||typeof D!=='object') return o;
  for(const k in o.parametri){ const v=nn(D.parametri&&D.parametri[k],0,100000); if(v!=null) o.parametri[k]=v; }
  for(const k of ['ingredienti','packaging','ricette','archivio']) o[k]=(Array.isArray(D[k])?D[k]:[]).filter(x=>x&&typeof x==='object'&&!x.deleted);
  for(const r of o.ricette) if(!Array.isArray(r.righe)) r.righe=[];
  // allergeni presenti in laboratorio (Impostazioni della Cucina, dalla 1.6.0): nota sulle tracce nella scheda allergeni
  o.allergeniLab=Array.isArray(D.parametri&&D.parametri.allergeniLab)?D.parametri.allergeniLab.filter(k=>AL_KEYS.includes(k)):[];
  return o;
}
let IMAP=new Map(), RMAP=new Map(), AMAP=new Map(), CCACHE=new Map();
function reindex(){ IMAP=new Map(S.ingredienti.map(i=>[i.id,i])); RMAP=new Map(S.ricette.map(r=>[r.id,r])); AMAP=new Map(S.archivio.map(a=>[a.id,a])); CCACHE=new Map(); buildCat(); aggiornaNomi(); }
/* I piatti presi dalla Cucina seguono il nome che hanno nella Cucina (es. "Salame di cioccolato (Laura)" → "Salame di cioccolato").
   src = da dove è stato preso il piatto: 'r:<ricetta>' o 'a:<archivio>'; vuoto = piatto scritto a mano (il nome non si tocca).
   Non si toccano i preventivi "fatto" o "perso": restano come erano. */
function fonteDi(l){
  if(l.src) return l.src;
  const r=l.rid&&getR(l.rid), it=l.rid&&CAT.find(d=>d.key==='r:'+l.rid);
  if(l.aid&&it&&it.aid===l.aid) return 'r:'+l.rid;
  if(l.aid&&AMAP.has(l.aid)) return 'a:'+l.aid;
  if(r&&normN(r.nome)===normN(l.n)) return 'r:'+l.rid;
  return '';
}
function nomeDaCucina(src){ const id=src.slice(2); const x=src[0]==='r'?getR(id):AMAP.get(id); return x&&x.nome?String(x.nome).slice(0,160):''; }
function aggiornaNomi(){
  if(!PV||!S) return 0; let n=0;
  for(const p of lista()){ if(p.stato==='fatto'||p.stato==='perso') continue; let cambiato=false;
    for(const l of p.piatti){ const src=fonteDi(l); if(src!==l.src){ l.src=src; cambiato=true; } if(!src) continue;
      const nuovo=nomeDaCucina(src); if(nuovo&&nuovo!==l.n){ l.n=nuovo; n++; cambiato=true; } }
    if(cambiato) touch(p); }
  if(n){ PV.updatedAt=now(); dirty=true; clearTimeout(saveT); saveT=setTimeout(async()=>{ await saveLocal(); sync(); },700); setTimeout(()=>toast(`Aggiornat${n===1?'o 1 nome':'i '+n+' nomi'} di piatti dalla Cucina`),300); }
  return n;
}
const getI=id=>IMAP.get(id);
const getR=id=>RMAP.get(id);
const unitCost=i=>i&&i.prezzo!=null&&i.formato?i.prezzo/i.formato:null;

// prezzo al banco → unità del preventivo (il kg diventa etto)
function unitPrice(pb,ub,vendita){
  const p=num(pb); const u=String(ub||'');
  if(/etto/i.test(u)) return {u:'etto',p};
  if(/kg/i.test(u)) return {u:'etto',p:p!=null?p/10:null};
  if(/porz/i.test(u)) return {u:'porz',p};
  if(/pz|uno|pezzo/i.test(u)) return {u:'pz',p};
  return {u:vendita==='kg'?'etto':'porz',p};
}
const CAT_RIC={'Dolci':'Dolci','Forno salato':'Torte salate, strudel e farinate','Gastronomia':'Gastronomia'};
function buildCat(){
  const A=S.archivio, usati=new Set(), out=[];
  const byRic=new Map(A.filter(a=>a.ricetta).map(a=>[a.ricetta,a])), byNome=new Map(A.map(a=>[normN(a.nome),a]));
  for(const r of S.ricette){
    if(/^(basi|composte)/i.test(r.categoria||'')) continue;
    const a=byRic.get(r.id)||byNome.get(normN(r.nome));
    let pb=r.prezzoBanco, ub=r.unitaBanco; if(pb==null&&a){ pb=a.ultimoPrezzo; ub=a.unita; }
    if(a) usati.add(a.id);
    out.push({key:'r:'+r.id,n:r.nome,cat:(a&&a.categoria)||(a&&a.tipo==='dolce'?'Dolci':'')||CAT_RIC[r.categoria]||'Gastronomia',rid:r.id,aid:a?a.id:'',volte:a?a.volte||0:0,...unitPrice(pb,ub,r.vendita)});
  }
  for(const a of A){ if(usati.has(a.id)) continue;
    out.push({key:'a:'+a.id,n:a.nome,cat:a.categoria||(a.tipo==='dolce'?'Dolci':'Gastronomia'),rid:a.ricetta&&RMAP.has(a.ricetta)?a.ricetta:'',aid:a.id,volte:a.volte||0,...unitPrice(a.ultimoPrezzo,a.unita)}); }
  CAT=out.sort((x,y)=>(y.volte-x.volte)||x.n.localeCompare(y.n,'it'));
}
// costo vero di un'unità (etto, pezzo o porzione) dal food cost della Cucina; null = non disponibile
function costoRicetta(rid,u){
  if(!rid||!S) return null; const k=rid+'|'+u; if(CCACHE.has(k)) return CCACHE.get(k);
  let out=null; const r=getR(rid);
  if(r){ try{ const c=calc(r);
    if(c.ckg!=null&&!c.manc){
      if(u==='etto') out={v:c.ckg/10,stato:c.stato};
      else if((r.confezione||0)>0) out={v:c.ckg*r.confezione/1000+c.pcost,stato:c.stato,g:r.confezione};
      else out={v:null,stato:'Manca la pezzatura'};
    } else out={v:null,stato:c.stato};
  }catch(e){ out=null; } }
  CCACHE.set(k,out); return out;
}
const ricetteConCosto=()=>S?S.ricette.filter(r=>!/^(basi|composte)/i.test(r.categoria||'')).filter(r=>{ const c=costoRicetta(r.id,'etto'); return c&&c.v!=null; }).sort((a,b)=>a.nome.localeCompare(b.nome,'it')):[];

/* ===================== SALVATAGGIO E SINCRONIZZAZIONE ===================== */
async function saveLocal(){ if(KEY&&PV) await kvSet('cache',await seal(KEY,PV)); }
async function saveCucLocal(raw){ if(KEY&&raw) await kvSet('cucina',await seal(KEY,{at:CUC_AT,data:raw})); }
let saveT=null;
function commit(soloImp){ if(soloImp) touch(PV.impostazioni); else if(P) touch(P); PV.updatedAt=now(); dirty=true; setStatus('Da salvare…'); clearTimeout(saveT); saveT=setTimeout(async()=>{ await saveLocal(); sync(); },700); }
async function sync(){
  if(!CFG||!KEY) return; if(syncing){ pending=true; return; } syncing=true;
  try{
    for(let k=0;k<4;k++){
      const {data,sha}=await ghReadJSON(CFG.repo,DATA_FILE);
      const remote=data?sanitizePV(data):null;
      const before=canon(PV);
      const merged=remote?mergePV(PV,remote):PV;
      if(canon(merged)!==before){ const id=P&&P.id; PV=merged; P=id?getP(id)||null:null; await saveLocal(); if(!document.activeElement||!document.activeElement.matches('input,textarea,select')) render(); }
      if(remote&&canon(merged)===canon(remote)) break;
      const w=await ghWriteJSON(CFG.repo,DATA_FILE,merged,sha,`Preventivi: salvataggio da ${CFG.nome||'postazione'}`);
      if(w.ok) break;
      if(w.status===409||w.status===422) continue;
      throw new Error(ghErr(w));
    }
    dirty=false; setStatus('Salvato ✓ '+new Date().toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}));
  }catch(e){
    const off=!navigator.onLine||e instanceof TypeError;
    setStatus(off?'Senza rete: salvo appena torna la connessione':'Archivio: '+e.message,true);
  }finally{ syncing=false; if(pending){ pending=false; setTimeout(sync,400); } }
}
async function loadCucina(){
  if(!CFG) return;
  try{ const {data}=await ghReadJSON(CFG.repo,CUC_FILE); if(!data) throw new Error('ricettario non trovato');
    S=sanitizeCuc(data); CUC_AT=now(); reindex(); await saveCucLocal(data); render();
  }catch(e){ if(!S) setStatus('Ricettario della Cucina non raggiungibile: '+e.message,true); }
}
