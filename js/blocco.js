'use strict';
/* ===================== BLOCCO / PRIMO AVVIO ===================== */
let lockT=null;
function armLock(){ clearTimeout(lockT); if(RICORDATO) return; lockT=setTimeout(lockNow,LOCK_MIN*60000); }
['pointerdown','keydown','wheel','touchstart'].forEach(ev=>addEventListener(ev,()=>{ if(KEY) armLock(); },{passive:true}));
async function lockNow(){ if(dirty){ try{ await saveLocal(); }catch(e){} } KEY=null; CFG=null; PV=null; location.reload(); }
function failDelay(){ const f=+(localStorage.getItem(PFX+'prev_fail')||0); return f<3?0:Math.min(300,2**(f-2)); }

const RICORDA_GG=30; let RICORDATO=false;
async function ricordaSalva(){ if($('#rem')&&$('#rem').checked){ await kvSet('ricorda',{key:KEY,scade:now()+RICORDA_GG*864e5}); RICORDATO=true; } }
async function apriCache(){
  const c=await kvGet('cache'); try{ PV=c?sanitizePV(await unseal(KEY,c)):emptyPV(); }catch(e){ PV=emptyPV(); }
  const k=await kvGet('cucina'); try{ if(k){ const x=await unseal(KEY,k); S=sanitizeCuc(x.data); CUC_AT=x.at; reindex(); } }catch(e){ S=null; }
}
async function ricordaApri(vault,prestato){ // prestato = "ricorda" della versione vera (solo in prova): non si cancella mai da qui
  const p=prestato!==undefined, r=p?prestato:await kvGet('ricorda'); if(!r||!r.key||!(r.scade>now())){ if(r&&!p) await kvDel('ricorda'); return false; }
  try{ CFG=await unseal(r.key,vault.box); KEY=r.key; }catch(e){ if(!p) await kvDel('ricorda'); CFG=null; return false; }
  RICORDATO=true; await apriCache(); await start(); return true;
}
const REM=`<label class="row small rem"><input type="checkbox" id="rem"> <span><b>Ricorda questo computer per ${RICORDA_GG} giorni</b>: non chiede più la password. Solo sul tuo computer personale, mai sui PC del negozio.</span></label>`;
async function showLock(){
  let vault=await kvGet('vault');
  // prova: si entra con l'accesso della versione vera (stessa chiave, stessa password; se è "ricordata" niente password)
  const vero=PROVA?await kvGetVero('vault'):null;
  if(vero){ vault=vero; if(await ricordaApri(vero,(await kvGetVero('ricorda'))||null)) return; }
  if(vault&&await ricordaApri(vault)) return;
  const box=$('#lockbox');
  if(vault){
    box.innerHTML=`<img src="icons/icon-192.png" alt=""><h2>Preventivi La Magiostra</h2><p class="mut small">App protetta. Inserisci la password dei Preventivi.${vero?' <b>Versione di prova: è la stessa password della versione vera</b>, la chiave GitHub non serve. Se lì hai scelto "Ricorda questo computer", la prova si apre da sola.':''}</p>
    <label class="f">Password<input class="i" id="pw" type="password" autocomplete="current-password"></label>${REM}
    <div class="row"><button class="b p" data-act="unlock">Apri</button></div><div id="lmsg"></div>
    <p class="small mut" style="margin-top:18px">Password dimenticata? Su questo computer si può solo <a href="#" data-act="reset">cancellare l'accesso</a> e ricollegarlo con la chiave GitHub: i preventivi restano al sicuro nell'archivio online.</p>`;
    $('#pw').focus();
  } else {
    box.innerHTML=`<img src="icons/icon-192.png" alt=""><h2>Preventivi La Magiostra</h2>
    <p class="mut small">Primo avvio su questo computer. Scegli una password <b>solo per i Preventivi</b> e incolla la chiave GitHub. L'app è separata dalla Cucina: password e accesso sono suoi. La chiave resta qui <b>cifrata con la password</b>.</p>
    <label class="f">Password dei Preventivi (almeno 10 caratteri)<input class="i" id="pw1" type="password" autocomplete="new-password"></label>
    <label class="f">Ripeti la password<input class="i" id="pw2" type="password" autocomplete="new-password"></label>
    <label class="f">Chiave GitHub<input class="i" id="tok" type="password" placeholder="github_pat_…" autocomplete="off"></label>
    <label class="f">Archivio (dove leggo il ricettario e salvo i preventivi)<input class="i" id="repo" value="${esc(DEF_REPO)}"></label>
    <label class="f">Nome di questo computer<input class="i" id="nome" placeholder="es. Mac Giovanni"></label>${REM}
    <div class="row"><button class="b p" data-act="setup">Collega e apri</button></div><div id="lmsg"></div>`;
    $('#pw1').focus();
  }
}
function lmsg(t,cl='err'){ const e=$('#lmsg'); if(e) e.innerHTML=t?`<div class="${cl}">${esc(t)}</div>`:''; }
async function verificaArchivio(){
  const r=await gh('GET',`/repos/${CFG.repo}`); if(!r.ok) return 'Collegamento non riuscito: '+ghErr(r);
  const j=await r.json(); if(!j.private) return 'Questo archivio è PUBBLICO: prezzi e preventivi sarebbero visibili a tutti. Rendilo privato su GitHub.';
  if(j.permissions&&!j.permissions.push) return 'La chiave può solo leggere: serve Contents "Read and write".';
  return '';
}
async function creaVault(pw){
  const salt=crypto.getRandomValues(new Uint8Array(16));
  KEY=await deriveKey(pw,salt,PBKDF2_ITER);
  await kvSet('vault',{v:1,salt:b64(salt),iter:PBKDF2_ITER,box:await seal(KEY,CFG)});
  await ricordaSalva(); PV=emptyPV(); await saveLocal(); await start();
}
async function doSetup(){
  const p1=$('#pw1').value, p2=$('#pw2').value, tok=$('#tok').value.trim(), repo=$('#repo').value.trim().replace(/^https?:\/\/github\.com\//,'').replace(/\/$/,''), nome=$('#nome').value.trim().slice(0,40);
  if(p1.length<10) return lmsg('La password deve avere almeno 10 caratteri.');
  if(p1!==p2) return lmsg('Le due password non sono uguali.');
  if(!/^[A-Za-z0-9_]{20,255}$/.test(tok)) return lmsg('Incolla la chiave GitHub (inizia con github_pat_).');
  if(!REPO_OK.test(repo)) return lmsg('Archivio non valido: scrivilo come utente/nome.');
  lmsg('Controllo la chiave…','good'); CFG={token:tok,repo,nome};
  try{ const m=await verificaArchivio(); if(m){ CFG=null; return lmsg(m); } }catch(e){ CFG=null; return lmsg('Nessuna connessione: per il primo collegamento serve internet.'); }
  lmsg('Cifro e salvo…','good'); await creaVault(p1);
}
async function doUnlock(){
  const d=failDelay(); const last=+(localStorage.getItem(PFX+'prev_failt')||0);
  if(d&&now()-last<d*1000) return lmsg(`Troppi tentativi: riprova tra ${Math.ceil((d*1000-(now()-last))/1000)} secondi.`);
  const pw=$('#pw').value; if(!pw) return; lmsg('Apro…','good');
  const v=(PROVA&&await kvGetVero('vault'))||await kvGet('vault');
  try{ const k=await deriveKey(pw,unb64(v.salt),v.iter); CFG=await unseal(k,v.box); KEY=k; }
  catch(e){ localStorage.setItem(PFX+'prev_fail',String(+(localStorage.getItem(PFX+'prev_fail')||0)+1)); localStorage.setItem(PFX+'prev_failt',String(now())); return lmsg('Password sbagliata.'); }
  localStorage.removeItem(PFX+'prev_fail'); await ricordaSalva(); await apriCache(); await start();
}
function pwDialog(){
  dialogo('Cambia password dei Preventivi',`<label class="f">Password attuale<input class="i" type="password" id="pwo" autocomplete="current-password"></label><label class="f">Nuova password (almeno 10 caratteri)<input class="i" type="password" id="pwn1" autocomplete="new-password"></label><label class="f">Ripeti la nuova<input class="i" type="password" id="pwn2" autocomplete="new-password"></label><div id="pwmsg"></div><div class="row top"><button class="b p" data-act="pwsave">Cambia</button></div>`);
}
async function pwSave(){
  const m=t=>$('#pwmsg').innerHTML=`<div class="err small">${esc(t)}</div>`;
  const v=await kvGet('vault'); try{ await unseal(await deriveKey($('#pwo').value,unb64(v.salt),v.iter),v.box); }catch(e){ return m('Password attuale sbagliata.'); }
  const p1=$('#pwn1').value; if(p1.length<10) return m('Almeno 10 caratteri.'); if(p1!==$('#pwn2').value) return m('Le due password non coincidono.');
  const salt=crypto.getRandomValues(new Uint8Array(16)); KEY=await deriveKey(p1,salt,PBKDF2_ITER);
  await kvSet('vault',{v:1,salt:b64(salt),iter:PBKDF2_ITER,box:await seal(KEY,CFG)}); await saveLocal();
  const raw=await kvGet('cucina'); if(raw&&S) await kvDel('cucina'); // la copia del ricettario si riscarica con la nuova chiave
  if(RICORDATO){ const r=await kvGet('ricorda'); await kvSet('ricorda',{key:KEY,scade:(r&&r.scade)||now()+RICORDA_GG*864e5}); }
  $('#dlg').close(); toast('Password cambiata su questo computer'); loadCucina();
}
async function doReset(){
  if(!confirm('Cancello da questo computer la chiave e la copia locale. I preventivi online NON vengono toccati. Procedo?')) return;
  for(const k of ['vault','cache','cucina','ricorda']) await kvDel(k); location.reload();
}
async function start(){
  $('#lock').classList.add('hidden'); $('#hdr').classList.remove('hidden'); $('#app').classList.remove('hidden');
  armLock(); render(); setStatus('Sincronizzo…');
  await Promise.all([loadCucina(),sync()]); render();
  setInterval(()=>{ if(KEY) sync(); },60000);
  setInterval(()=>{ if(KEY) loadCucina(); },10*60000);
  const rileggi=()=>{ if(KEY&&!document.hidden&&(!CUC_AT||now()-CUC_AT>60000)) loadCucina(); };
  addEventListener('focus',rileggi); document.addEventListener('visibilitychange',rileggi);
  addEventListener('online',()=>sync());
}
