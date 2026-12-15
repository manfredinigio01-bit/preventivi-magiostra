'use strict';
/* ===================== ALLERGENI DEL CATERING (0.3.0, 15/12/2026) =====================
   Da dove arrivano, per ogni piatto del preventivo:
   1. ricetta della Cucina con allergeni CONFERMATI (r.allergeniK + r.allergeniOk, dalla Cucina 1.6.0) → valgono quelli;
   2. altrimenti quelli segnati a mano in questo preventivo (l.al + l.alOk) — per i piatti senza ricetta;
   3. altrimenti "DA VERIFICARE" (giallo in tutte le stampe).
   La Cucina resta l'unico posto dove si confermano gli allergeni delle ricette (regola "un solo padrone"): qui non si cambiano.
   Allergeni del laboratorio (nota tracce) = S.allergeniLab, dalle Impostazioni della Cucina. */
const AL=[['glutine','Glutine','Glutine'],['crostacei','Crostacei','Crostacei'],['uova','Uova','Uova'],['pesce','Pesce','Pesce'],['arachidi','Arachidi','Arachidi'],['soia','Soia','Soia'],['latte','Latte','Latte'],
  ['guscio','Frutta a guscio','Frutta a guscio'],['sedano','Sedano','Sedano'],['senape','Senape','Senape'],['sesamo','Sesamo','Semi di sesamo'],['solfiti','Solfiti','Anidride solforosa e solfiti'],['lupini','Lupini','Lupini'],['molluschi','Molluschi','Molluschi']];
const AL_KEYS=AL.map(a=>a[0]), AL_NOME=Object.fromEntries(AL.map(a=>[a[0],a[1]])), AL_LUNGO=Object.fromEntries(AL.map(a=>[a[0],a[2]]));
const alOrd=ks=>AL_KEYS.filter(k=>(ks||[]).includes(k));
const alNomi=(ks,lungo)=>alOrd(ks).map(k=>(lungo?AL_LUNGO:AL_NOME)[k]).join(', ');
// la ricetta da cui viene il piatto (NON quella scelta solo per il costo)
function ricDiPiatto(l){
  if(!S) return null; const s=fonteDi(l);
  if(s.startsWith('r:')) return getR(s.slice(2))||null;
  if(s.startsWith('a:')){ const a=AMAP.get(s.slice(2)); return a&&a.ricetta?getR(a.ricetta)||null:null; }
  return null;
}
// ingredienti di una ricetta in ordine di peso, basi e prodotti composti con i loro ingredienti tra parentesi (come le etichette della Cucina)
function ingTesto(r,stack){
  stack=stack||new Set([r.id]);
  const peso=x=>{ const i=x.ing?IMAP.get(x.ing):null; return (num(x.dose)||0)*(i&&i.unita==='pz'?(num(i.pesoPezzo)||0):1); };
  return (r.righe||[]).filter(x=>x&&x.nome).slice().sort((a,b)=>peso(b)-peso(a)).map(x=>{
    if(x.ric){ const b=getR(x.ric); const n=String(b?b.nome:x.nome).replace(/^base:\s*/i,'').replace(/\s*\([^)]*\)/g,'').trim().toLowerCase();
      if(!b||stack.has(b.id)) return n; const st=new Set(stack); st.add(b.id); const sub=ingTesto(b,st); return n+(sub?' ('+sub+')':''); }
    const i=x.ing?IMAP.get(x.ing):null; const n=String((i&&i.nomeEtichetta)||x.nome).replace(/\s*\(semilavorato\)/gi,'').toLowerCase();
    return n+(i&&i.composizione?' ('+String(i.composizione).replace(/\*/g,'').replace(/\s+/g,' ').trim()+')':'');
  }).join(', ');
}
// allergeni di un piatto: {stato:'cucina'|'mano'|'verifica', k:[], nota, ingr, r}
function alDi(l){
  const r=ricDiPiatto(l), ingR=r?ingTesto(r):'';
  if(r&&num(r.allergeniOk)) return {stato:'cucina',k:alOrd(r.allergeniK),nota:String(r.allergeni||''),ingr:ingR||l.ingr||'',r};
  if(l.alOk) return {stato:'mano',k:alOrd(l.al),nota:'',ingr:l.ingr||ingR,r};
  return {stato:'verifica',k:[],nota:'',ingr:l.ingr||ingR,r};
}
const labK=()=>S&&Array.isArray(S.allergeniLab)?alOrd(S.allergeniLab):[];
function alBadge(l,i){
  const a=alDi(l);
  if(a.stato==='cucina') return `<div class="alr"><span class="chip ok" title="Confermati nella Cucina">allergeni Cucina</span> ${a.k.length?esc(alNomi(a.k)):'<span class="mut">nessuno dei 14</span>'}</div>`;
  if(a.stato==='mano') return `<div class="alr"><span class="chip" title="Segnati in questo preventivo">allergeni a mano</span> ${a.k.length?esc(alNomi(a.k)):'<span class="mut">nessuno dei 14</span>'} <button class="b sm x" data-act="aldlg" data-i="${i}">Cambia</button></div>`;
  return `<div class="alr"><span class="chip r">allergeni da verificare</span>${a.r?' <span class="mut small">confermali nella ricetta della Cucina, oppure</span>':''} <button class="b sm" data-act="aldlg" data-i="${i}">Segna allergeni…</button></div>`;
}
function alDialog(i){
  const l=P.piatti[i]; if(!l) return; const a=alDi(l);
  dialogo('Allergeni: '+l.n,`<p class="small">${a.r?`Questo piatto viene dalla ricetta <b>${esc(a.r.nome)}</b>: è meglio confermare gli allergeni nella <b>Cucina</b> (apri la ricetta → Allergeni), così valgono per tutti i preventivi. Quello che segni qui vale solo per questo preventivo.`:'Il piatto non ha una ricetta nella Cucina: quello che segni qui vale solo per questo preventivo.'}</p>
  <p class="small">Spunta gli allergeni <b>contenuti</b> nel piatto. Le tracce del laboratorio le aggiunge da sola la scheda.</p>
  <div class="algrid">${AL.map(([k,n])=>`<label class="chk"><input type="checkbox" data-alk="${k}" ${(l.al||[]).includes(k)?'checked':''}> ${esc(n)}</label>`).join('')}</div>
  <label class="f" style="margin-top:8px">Ingredienti (per la scheda allergeni)<textarea class="i" id="aling" placeholder="es. ceci, cavolo nero, brisée (farina di frumento, olio di girasole, vino bianco, sale)">${esc(l.ingr||'')}</textarea></label>
  <div class="row" style="margin-top:10px"><button class="b p" data-act="alok" data-i="${i}">Conferma per questo piatto</button>${l.alOk?`<button class="b" data-act="alvia" data-i="${i}">Torna a "da verificare"</button>`:''}</div>`);
}
function alOk(i){ const l=P.piatti[i]; if(!l) return; l.al=AL_KEYS.filter(k=>document.querySelector(`#dlg [data-alk="${k}"]`)?.checked); l.ingr=str(($('#aling')||{}).value||'',2000).trim(); l.alOk=true; $('#dlg').close(); commit(); render(); toast('Allergeni segnati: '+(l.al.length?alNomi(l.al):'nessuno')); }
function alVia(i){ const l=P.piatti[i]; if(!l) return; l.alOk=false; $('#dlg').close(); commit(); render(); }
const nAlVerifica=p=>p.piatti.filter(l=>alDi(l).stato==='verifica').length;

// SCHEDA INGREDIENTI E ALLERGENI: per il cliente, per chi serve e per la cucina. Niente prezzi.
function stampaAllergeni(){
  const p=P, r=calcPrev(p), L=p.piatti.map(l=>[l,alDi(l)]), lab=labK(), nv=L.filter(([,a])=>a.stato==='verifica').length;
  const ev=[TIPI[p.tipo][0],p.data?dLungo(p.data):'data da definire',p.ora?'ore '+p.ora:''].filter(Boolean).join(' · ');
  const h=`<div class="pv int alsch"><div class="head"><b>La Magiostra · Ingredienti e allergeni</b><span>Preventivo ${esc(p.numero)} · preparata il ${new Date().toLocaleDateString('it-IT')}</span></div>
  <h1>${esc(p.cliente||'Senza cliente')}</h1><p class="small">${esc(ev)}${p.luogo?' · '+esc(p.luogo):''} · ${r.T} ospiti</p>
  ${nv?`<div class="alert dv">${nv===1?'1 piatto ha':nv+' piatti hanno'} gli allergeni DA VERIFICARE (righe in giallo): controllali prima di consegnare la scheda.</div>`:''}
  ${p.allergie?`<div class="all si"><span>Allergie e richieste del cliente</span>${esc(p.allergie)}</div>`:''}
  <h2>Allergeni nei piatti</h2>
  <table class="alm"><tr><th class="pi">Piatto</th>${AL.map(([,n])=>`<th>${esc(n)}</th>`).join('')}</tr>
  ${L.map(([l,a])=>`<tr class="${a.stato==='verifica'?'dv':''}"><td class="pi">${esc(l.n)}${a.stato==='verifica'?' <b>— DA VERIFICARE</b>':''}</td>${AL_KEYS.map(k=>`<td>${a.k.includes(k)?'●':''}</td>`).join('')}</tr>`).join('')||'<tr><td class="pi">Nessun piatto</td></tr>'}</table>
  <p class="small">● = allergene contenuto nel piatto (Reg. UE 1169/2011, allegato II).</p>
  <h2>Ingredienti dei piatti</h2>
  ${L.map(([l,a])=>`<div class="nobr alpi ${a.stato==='verifica'?'dv':''}"><b>${esc(l.n)}</b>: ${a.ingr?esc(a.ingr):'<i>ingredienti da scrivere</i>'}.<br><span class="small">Contiene: ${a.stato==='verifica'?'<b>DA VERIFICARE</b>':a.k.length?`<b>${esc(alNomi(a.k,true))}</b>`:'nessuno dei 14 allergeni'}${a.nota?' — '+esc(a.nota):''}</span></div>`).join('')}
  <div class="nobr"><h2>Tracce</h2>${lab.length?`<p>Tutti i piatti sono preparati nel nostro laboratorio, dove si lavorano anche: <b>${esc(alNomi(lab,true))}</b>. Non possiamo escludere la presenza di tracce di questi allergeni.</p>`:'<p class="dv"><b>DA VERIFICARE:</b> allergeni del laboratorio non indicati (app Cucina → Impostazioni → Allergeni presenti in laboratorio).</p>'}</div>
  <div class="pf">${esc(DITTA)}</div></div>`;
  stampaHTML(h,`Allergeni ${p.numero} ${p.cliente||''}`);
}

// CARTELLINI DA VASSOIO (richiesta di Giovanni 15/12): un rettangolo per piatto con nome, ingredienti e allergeni,
// da ritagliare (bordo tratteggiato) e appoggiare accanto al vassoio. Due per riga, righe intere sulla stessa pagina.
function stampaCartellini(){
  const p=P, L=p.piatti.map(l=>[l,alDi(l)]), lab=labK();
  const card=([l,a])=>{ const ing=a.ingr||''; const fs=ing.length>420?'7.5pt':ing.length>260?'8.5pt':'9.5pt';
    return `<div class="cart ${a.stato==='verifica'?'dv':''}"><div class="cn">${esc(l.n)}</div>
    <div class="ci" style="font-size:${fs}">${ing?esc(ing.charAt(0).toUpperCase()+ing.slice(1))+'.':'<i>Ingredienti da scrivere</i>'}</div>
    <div class="ca">${a.stato==='verifica'?'<b>Allergeni: DA VERIFICARE</b>':a.k.length?`Contiene: <b>${esc(alNomi(a.k,true))}</b>`:'Senza allergeni tra i 14 di legge'}</div>
    <div class="cf"><img src="icons/logo-scritta.png" alt="La Magiostra"></div></div>`; };
  const righe=[]; for(let i=0;i<L.length;i+=2) righe.push(`<div class="crow nobr">${card(L[i])}${L[i+1]?card(L[i+1]):'<div></div>'}</div>`);
  const h=`<div class="pv cartellini">${righe.join('')||'<p>Nessun piatto nel menù.</p>'}
  ${lab.length?`<p class="small cnota">Nota per chi serve: in laboratorio si lavorano anche ${esc(alNomi(lab,true).toLowerCase())}; possibili tracce (vedi la scheda ingredienti e allergeni).</p>`:''}</div>`;
  stampaHTML(h,`Cartellini ${p.numero} ${p.cliente||''}`);
}
