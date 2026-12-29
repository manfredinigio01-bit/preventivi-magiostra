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
// allergeni che risultano dagli ingredienti di adesso, come allerAuto() della Cucina (le basi confermate valgono come confermate)
function alAuto(r,stack){
  stack=stack||new Set([r.id]); const k=new Set();
  for(const x of r.righe||[]){ if(!x||!x.nome) continue;
    if(x.ric){ const b=getR(x.ric); if(!b||stack.has(b.id)) continue; const st=new Set(stack); st.add(b.id);
      (num(b.allergeniOk)?(b.allergeniK||[]):alAuto(b,st)).forEach(y=>k.add(y)); continue; }
    const i=x.ing?IMAP.get(x.ing):null; alScan(((i&&i.nomeEtichetta)||x.nome)+' '+((i&&i.composizione)||'')).forEach(y=>k.add(y)); }
  return [...k];
}
// ricetta confermata, ma poi è entrato un ingrediente con un allergene in più: la conferma non vale finché non la rifà nella Cucina
const alNuovi=r=>alAuto(r).filter(k=>!(r.allergeniK||[]).includes(k)&&!(r.allergeniNo||[]).includes(k));
// allergeni di un piatto: {stato:'cucina'|'mano'|'verifica', k:[], nota, ingr, r}
function alDi(l){
  const r=ricDiPiatto(l), ingR=r?ingTesto(r):'';
  if(r&&num(r.allergeniOk)){ const nuovi=alNuovi(r); if(nuovi.length) return {stato:'verifica',k:[],nuovi,nota:'',ingr:ingR||l.ingr||'',r}; }
  if(r&&num(r.allergeniOk)) return {stato:'cucina',k:alOrd(r.allergeniK),nota:String(r.allergeni||''),ingr:ingR||l.ingr||'',r};
  if(l.alOk) return {stato:'mano',k:alOrd(l.al),nota:'',ingr:l.ingr||ingR,r};
  return {stato:'verifica',k:[],nota:'',ingr:l.ingr||ingR,r};
}
const labK=()=>S&&Array.isArray(S.allergeniLab)?alOrd(S.allergeniLab):[];
function alBadge(l,i){
  const a=alDi(l);
  if(a.stato==='cucina') return `<div class="alr"><span class="chip ok" title="Confermati nella Cucina">allergeni Cucina</span> ${a.k.length?esc(alNomi(a.k)):'<span class="mut">nessuno dei 14</span>'}</div>`;
  if(a.stato==='mano') return `<div class="alr"><span class="chip" title="Segnati in questo preventivo">allergeni a mano</span> ${a.k.length?esc(alNomi(a.k)):'<span class="mut">nessuno dei 14</span>'} <button class="b sm x" data-act="aldlg" data-i="${i}">Cambia</button></div>`;
  return `<div class="alr"><span class="chip r">allergeni da verificare</span>${a.nuovi?` <span class="small">nella Cucina la ricetta è cambiata: ora risulta anche <b>${esc(alNomi(a.nuovi))}</b></span>`:''}${a.r?' <span class="mut small">confermali nella ricetta della Cucina, oppure</span>':''} <button class="b sm" data-act="aldlg" data-i="${i}">Segna allergeni…</button></div>`;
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

// SCHEDA INGREDIENTI E ALLERGENI (0.3.1, 16/12/2026: nel formato della scheda SICIM voluto da Giovanni).
// Un riquadro per piatto: ingredienti con gli allergeni in MAIUSCOLO GRASSETTO, poi "Allergeni: GLUTINE · SOIA". Niente prezzi.
// Parole degli allergeni ed esclusioni copiate dall'app Cucina (allergeni.js 1.6.0) — servono SOLO a evidenziare il testo:
// gli allergeni del piatto restano quelli confermati (Cucina o segnati a mano).
const AL_PAROLE={glutine:['grano duro','grano tenero','grano','farina tipo 00','farina tipo 0','farina tipo 1','farina tipo 2','farina 00','farina 0','farina 1','farina 2','farina integrale','frumento','segale','orzo','avena','farro','kamut','khorasan','spelta','glutine','seitan','semola','semolato','semolino','triticale','bulgur','couscous','cous cous','cuscus','pangrattato','pan grattato','pane grattugiato'],
 crostacei:['crostacei','gambero','gamberi','gamberetti','scampi','scampo','aragosta','astice','granchio','granchi','mazzancolle'],uova:['uovo','uova','albume','albumi','tuorlo','tuorli','ovoprodotti'],
 pesce:['pesce','acciuga','acciughe','alici','tonno','salmone','merluzzo','baccalà','sgombro','sardine','colatura di alici'],arachidi:['arachide','arachidi','noccioline'],
 soia:['soia','soya','soja','tofu','tempeh','edamame','tamari','shoyu','miso'],
 latte:['latte','lattosio','burro','panna','formaggio','formaggi','ricotta','mozzarella','parmigiano','grana padano','caseina','caseinato','siero di latte','yogurt','mascarpone','stracchino','crescenza','gorgonzola','pecorino','provola','scamorza'],
 guscio:['frutta a guscio','mandorla','mandorle','nocciola','nocciole','noce','noci','anacardo','anacardi','pistacchio','pistacchi','noci pecan','pecan','macadamia','noci del brasile'],
 sedano:['sedano rapa','sedano'],senape:['senape'],sesamo:['sesamo','tahina','tahin','gomasio'],
 solfiti:['anidride solforosa','solfiti','solfito','metabisolfito','vino','vino rosso','vino bianco','aceto di vino','aceto balsamico','marsala'],lupini:['lupini','lupino'],
 molluschi:['molluschi','cozze','vongole','calamari','calamaro','polpo','seppia','seppie','ostriche']};
const AL_ESCLUSE=['latte di cocco','latte di riso','latte di soia','latte di mandorla','latte di mandorle','latte di avena','latte di nocciola','latte di nocciole','latte di anacardi','latte vegetale','latte di canapa','latte di miglio','latte di farro','burro di cacao','burro di karité','burro di arachidi','burro di mandorle','burro vegetale','burro di cocco','burro di nocciole','panna vegetale','panna di soia','panna di cocco','panna di riso','panna di avena','panna di mandorle','formaggio vegetale','formaggio vegano','formaggi vegetali','yogurt di soia','yogurt di soya','yogurt vegetale','yogurt di cocco','noce moscata','noce di cocco','noci di cocco','semola di riso','semola di mais','grano saraceno','farina di grano saraceno','burro di anacardi','burro di karitè','burro di karite','yogurt di anacardi','latte di soya','crema di soia','crema di soya'];
const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const AL_RE_P=new RegExp('(?<!\\p{L})('+Object.values(AL_PAROLE).flat().sort((a,b)=>b.length-a.length).map(reEsc).join('|')+')(?!\\p{L})','giu');
const AL_RE_X=new RegExp('(?<!\\p{L})('+AL_ESCLUSE.map(reEsc).join('|')+')(?!\\p{L})','giu');
// testo degli ingredienti → HTML con gli allergeni in MAIUSCOLO GRASSETTO. Le frasi escluse proteggono la loro prima parola
// ("latte di SOIA"); dopo "può contenere" (tracce) fino al punto non si evidenzia niente.
function alEvid(t){
  const s=String(t||''), prot=[]; let m;
  AL_RE_X.lastIndex=0; while((m=AL_RE_X.exec(s))){ const ph=m[1].toLowerCase(); const fw=ph.startsWith('farina di grano saraceno')?'farina di grano':ph.startsWith('grano saraceno')?'grano':ph.split(' ')[0]; prot.push([m.index,m.index+fw.length]); }
  const tr=/pu[òo] contenere[^.]*/gi; while((m=tr.exec(s))) prot.push([m.index,m.index+m[0].length]);
  let out='', da=0; AL_RE_P.lastIndex=0;
  while((m=AL_RE_P.exec(s))){ const a=m.index,b=a+m[1].length; if(prot.some(([x,y])=>a<y&&b>x)) continue; out+=esc(s.slice(da,a))+'<b>'+esc(m[1].toUpperCase())+'</b>'; da=b; }
  return out+esc(s.slice(da));
}
// chiavi degli allergeni trovati in un testo; le tracce dichiarate dai fornitori non sono ingredienti (come allerScan della Cucina)
const AL_P2K={}; for(const k in AL_PAROLE) AL_PAROLE[k].forEach(w=>AL_P2K[w]=k);
const AL_RE_TR=/(?:^|[\s,;.(\-–])(?:pu[oò]'?|potrebbe)\s+contenere\b[^.;)]*|(?:^|[\s,;.(\-–])(?:eventuali\s+|possibili\s+)?tracce\s+di\b[^.;)]*/giu;
function alScan(t){
  const s=String(t||'').replace(/\*/g,'').replace(AL_RE_TR,' '), out=new Set(), prot=[]; let m;
  AL_RE_X.lastIndex=0; while((m=AL_RE_X.exec(s))){ const ph=m[1].toLowerCase(); const fw=ph.startsWith('farina di grano saraceno')?'farina di grano':ph.startsWith('grano saraceno')?'grano':ph.split(' ')[0]; prot.push([m.index,m.index+fw.length]); }
  AL_RE_P.lastIndex=0; while((m=AL_RE_P.exec(s))){ const a=m.index,b=a+m[1].length; if(!prot.some(([x,y])=>a<y&&b>x)) out.add(AL_P2K[m[1].toLowerCase()]); }
  return out;
}
const AL_CORTO={solfiti:'Solfiti',sesamo:'Sesamo'};
const alMaiu=ks=>alOrd(ks).map(k=>(AL_CORTO[k]||AL_NOME[k]).toUpperCase()).join(' · ');
function stampaAllergeni(){
  const p=P, L=p.piatti.map(l=>[l,alDi(l)]), lab=labK(), nv=L.filter(([,a])=>a.stato==='verifica').length;
  const tit=[TIPI[p.tipo]?TIPI[p.tipo][0]:'',p.data?dLungo(p.data):''].filter(Boolean).join(' · ');
  const ing=t=>{ t=String(t||'').trim().replace(/\.+$/,''); return t?alEvid(t.charAt(0).toUpperCase()+t.slice(1))+'.':'<i>ingredienti da scrivere</i>'; };
  const h=`<div class="pv alsch"><div class="ash"><div class="asd">La Magiostra</div><h1>${esc(p.cliente?'Catering '+p.cliente:'Catering')}</h1>
  <div class="ass">Ingredienti e allergeni dei piatti${tit?' · '+esc(tit):''}</div></div>
  <p class="asi">Gli allergeni (Reg. UE 1169/2011) sono scritti in MAIUSCOLO GRASSETTO dentro gli ingredienti.</p>
  ${nv?`<div class="alert dv">${nv===1?'1 piatto ha':nv+' piatti hanno'} gli allergeni DA VERIFICARE (riquadri in giallo): controllali prima di consegnare la scheda.</div>`:''}
  ${p.allergie?`<div class="all si"><span>Allergie e richieste del cliente</span>${esc(p.allergie)}</div>`:''}
  ${L.map(([l,a])=>`<div class="nobr abox ${a.stato==='verifica'?'dv':''}"><div class="abt">${esc(l.n)}</div>
    <div class="abi"><b>Ingredienti:</b> ${ing(a.ingr)}</div>
    <div class="aba">Allergeni: ${a.stato==='verifica'?'DA VERIFICARE':a.k.length?esc(alMaiu(a.k)):'nessuno dei 14 allergeni di legge'}${a.nota?`<span class="abn"> — ${esc(a.nota)}</span>`:''}</div></div>`).join('')||'<p>Nessun piatto nel menù.</p>'}
  <div class="nobr asf">${lab.length?`<p><b>Possibili tracce:</b> nel laboratorio de La Magiostra si lavorano anche ${esc(lab.map(k=>(AL_LUNGO[k]).toUpperCase()).join(', '))}. Tutti i piatti possono contenerne tracce.</p>`:'<p class="dv"><b>DA VERIFICARE:</b> allergeni del laboratorio non indicati (app Cucina → Impostazioni → Allergeni presenti in laboratorio).</p>'}
  <p class="asi">Per qualsiasi dubbio su ingredienti o allergeni rivolgersi al personale o contattare La Magiostra.</p></div></div>`;
  stampaHTML(h,`Ingredienti e allergeni ${p.numero} ${p.cliente||''}`);
}

// CARTELLINI DA VASSOIO (15/12; dalla 0.3.1 solo nome e allergeni, gli ingredienti stanno nella scheda: richiesta di Giovanni 16/12).
// Un rettangolo per piatto da ritagliare (bordo tratteggiato) e appoggiare accanto al vassoio. Due per riga.
function stampaCartellini(){
  const p=P, L=p.piatti.map(l=>[l,alDi(l)]), lab=labK();
  const card=([l,a])=>`<div class="cart ${a.stato==='verifica'?'dv':''}"><div class="cn">${esc(l.n)}</div>
    <div class="ca">${a.stato==='verifica'?'<span class="cal">Allergeni</span><b>DA VERIFICARE</b>':a.k.length?`<span class="cal">Allergeni</span><b>${esc(alNomi(a.k,true))}</b>`:'<span class="cal">Allergeni</span>Nessuno dei 14 allergeni di legge'}</div>
    <div class="cf"><img src="icons/logo-scritta.png" alt="La Magiostra"></div></div>`;
  const righe=[]; for(let i=0;i<L.length;i+=2) righe.push(`<div class="crow nobr">${card(L[i])}${L[i+1]?card(L[i+1]):'<div></div>'}</div>`);
  const h=`<div class="pv cartellini">${righe.join('')||'<p>Nessun piatto nel menù.</p>'}
  ${lab.length?`<p class="small cnota">Nota per chi serve: in laboratorio si lavorano anche ${esc(alNomi(lab,true).toLowerCase())}; possibili tracce. Gli ingredienti sono nella scheda ingredienti e allergeni.</p>`:''}</div>`;
  stampaHTML(h,`Cartellini ${p.numero} ${p.cliente||''}`);
}

