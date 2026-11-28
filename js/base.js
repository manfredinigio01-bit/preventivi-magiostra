/* Preventivi La Magiostra — preventivi per cene, eventi e catering.
   Piatti, prezzi al banco e food cost: letti (SOLA LETTURA) dal ricettario dell'app Cucina.
   Preventivi: file preventivi.json nello stesso archivio GitHub PRIVATO; copia locale CIFRATA con la password (AES-GCM 256, PBKDF2-SHA256).
   Nessuna dipendenza esterna. */
'use strict';
// Versione di PROVA (cartella prova/): dati locali separati, GitHub in sola lettura.
const PROVA=/\/prova\//.test(location.pathname);
const PFX=PROVA?'prova_':'';
if(PROVA){
  document.title='PROVA – '+document.title;
  document.querySelector('link[rel="manifest"]')?.remove();
  document.body.insertAdjacentHTML('afterbegin','<div id="provabar">VERSIONE DI PROVA — dati separati da quelli veri; GitHub si legge ma non si modifica.</div>');
}
const APP_VERSION='0.1.0';
const DEF_REPO='manfredinigio01-bit/magiostra-cucina-dati';
const DATA_FILE='preventivi.json';   // scritto da questa app
const CUC_FILE='ricettario.json';    // dell'app Cucina: solo lettura
const GH_API='https://api.github.com';
const PBKDF2_ITER=600000;
const LOCK_MIN=30;
const REPO_OK=/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;
const ID_OK=/^[A-Za-z0-9_-]{1,80}$/;

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const now=()=>Date.now();
const uid=p=>p+now().toString(36)+Math.random().toString(36).slice(2,6);
const num=v=>{ if(v===''||v==null) return null; const n=typeof v==='number'?v:parseFloat(String(v).replace(',','.')); return Number.isFinite(n)?n:null; };
const n0=v=>num(v)||0;
const eur=v=>v==null||!Number.isFinite(v)?'–':v.toLocaleString('it-IT',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:2});
const pct=v=>v==null||!Number.isFinite(v)?'–':(Math.round(v*10)/10).toLocaleString('it-IT')+'%';
const fmt=(v,d=1)=>v==null||!Number.isFinite(v)?'':(+v.toFixed(d)).toLocaleString('it-IT',{maximumFractionDigits:d});
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const normN=s=>norm(String(s||'').replace(/\([^)]*\)/g,''));
const dLungo=s=>{ if(!s) return ''; const d=new Date(s+'T12:00'); return isNaN(d)?String(s):d.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long',year:'numeric'}); };
const dCorto=s=>{ if(!s) return ''; const d=new Date(s+'T12:00'); return isNaN(d)?String(s):d.toLocaleDateString('it-IT',{day:'numeric',month:'short',year:'numeric'}); };
function toast(t,ms=2400){ const e=$('#toast'); e.textContent=t; e.classList.add('on'); clearTimeout(toast.t); toast.t=setTimeout(()=>e.classList.remove('on'),ms); }

/* ===================== CIFRATURA (come nella Cucina) ===================== */
const TE=new TextEncoder(), TD=new TextDecoder();
function b64(u8){ let s=''; for(let i=0;i<u8.length;i+=0x8000) s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000)); return btoa(s); }
function unb64(s){ const b=atob(s); const u=new Uint8Array(b.length); for(let i=0;i<b.length;i++) u[i]=b.charCodeAt(i); return u; }
async function deriveKey(pw,salt,iter){
  const base=await crypto.subtle.importKey('raw',TE.encode(pw),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(key,obj){ const iv=crypto.getRandomValues(new Uint8Array(12)); const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,TE.encode(JSON.stringify(obj))); return {iv:b64(iv),ct:b64(new Uint8Array(ct))}; }
async function unseal(key,box){ const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(box.iv)},key,unb64(box.ct)); return JSON.parse(TD.decode(pt)); }

/* ===================== IndexedDB (chiave/valore) ===================== */
const IDB={db:null};
function idb(){ return IDB.db||(IDB.db=new Promise((res,rej)=>{ const r=indexedDB.open(PFX+'preventivi-magiostra',1); r.onupgradeneeded=()=>r.result.createObjectStore('kv'); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); })); }
async function kvGet(k){ const db=await idb(); return new Promise((res,rej)=>{ const r=db.transaction('kv').objectStore('kv').get(k); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); }
async function kvSet(k,v){ const db=await idb(); return new Promise((res,rej)=>{ const t=db.transaction('kv','readwrite'); t.objectStore('kv').put(v,k); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); }); }
async function kvDel(k){ const db=await idb(); return new Promise((res,rej)=>{ const t=db.transaction('kv','readwrite'); t.objectStore('kv').delete(k); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); }); }

// Legge la cassaforte della Cucina installata su QUESTO computer (stesso sito), senza mai crearla né modificarla.
// Serve solo al primo avvio per riusare la chiave GitHub della Cucina con la sua password.
async function cucinaVault(){
  try{
    if(!indexedDB.databases) return null;
    const nome=PFX+'cucina-magiostra';
    if(!(await indexedDB.databases()).some(d=>d.name===nome)) return null; // non esiste: non aprirla (la creerebbe vuota)
    const db=await new Promise((res,rej)=>{ const r=indexedDB.open(nome); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); r.onupgradeneeded=()=>{ r.transaction.abort(); }; });
    if(!db.objectStoreNames.contains('kv')){ db.close(); return null; }
    const v=await new Promise((res,rej)=>{ const r=db.transaction('kv').objectStore('kv').get('vault'); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); });
    db.close(); return v&&v.box&&v.salt?v:null;
  }catch(e){ return null; }
}
