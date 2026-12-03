'use strict';
/* ===================== STAMPA E PDF =====================
   Il PDF si fa dalla finestra di stampa del browser (stampante «Salva come PDF»):
   il titolo della pagina diventa il nome proposto per il file. */
const DITTA='La Magiostra di Aquilino e C. snc · Via Grado 1, 26100 Cremona (CR) · tel. 0372 21415';
const ORDINE_CAT=['Contorni, insalate e antipasti','Pizze e focacce','Torte salate, strudel e farinate','Panini e street food','Zuppe, vellutate e legumi','Primi e piatti di cereali','Gastronomia','Secondi','Dolci'];
function stampaHTML(html,titolo){
  $('#print').innerHTML=html; const t=document.title; document.title=titolo.replace(/[\\/:*?"<>|]+/g,' ').trim();
  const fine=()=>{ document.title=t; removeEventListener('afterprint',fine); };
  addEventListener('afterprint',fine); setTimeout(()=>{ window.print(); },60);
}
function gruppiMenu(p){ const g=new Map(); for(const l of p.piatti){ const c=l.c||'Altro'; if(!g.has(c)) g.set(c,[]); g.get(c).push(l); }
  return [...g.entries()].sort((a,b)=>{ const ia=ORDINE_CAT.indexOf(a[0]), ib=ORDINE_CAT.indexOf(b[0]); return (ia<0?99:ia)-(ib<0?99:ib); }); }
const NOMI_CAT={'Contorni, insalate e antipasti':'Antipasti, insalate e contorni','Primi e piatti di cereali':'Primi e cereali','Torte salate, strudel e farinate':'Torte salate e farinate','Zuppe, vellutate e legumi':'Zuppe e vellutate','Gastronomia':'Dalla gastronomia'};

function stampaCliente(){
  const p=P, r=calcPrev(p), oggi=new Date().toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'});
  const k=r.k; // imprevisti e sconto distribuiti sulle voci
  const voci=[['Menù e preparazione',r.cibo.p],['Bevande',r.bev.p],[p.presenti==='si'?'Servizio e personale':'Preparazione',r.pers.p],['Attrezzatura e materiale',r.att.p],['Trasporto',r.tr]].filter(v=>v[1]>0.004);
  const ev=[TIPI[p.tipo][0],p.data?dLungo(p.data):'data da definire',p.ora?'ore '+p.ora:''].filter(Boolean).join(' · ');
  const h=`<div class="pv">
  <div class="ph"><img src="icons/logo-scritta.png" alt="La Magiostra"><div class="pr"><b>Preventivo n. ${esc(p.numero)}</b><br>Cremona, ${esc(oggi)}</div></div>
  <div class="pc"><div><span>Per</span><b>${esc(p.cliente||'—')}</b>${p.telefono?`<br>${esc(p.telefono)}`:''}${p.email?`<br>${esc(p.email)}`:''}</div>
  <div><span>Evento</span><b>${esc(ev)}</b><br>${esc(p.luogo||(modo(p)==='ritiro'?'':'luogo da definire'))}${p.luogo||modo(p)!=='ritiro'?'<br>':''}${r.T} ospiti${n0(p.bambini)?` (di cui ${esc(p.bambini)} bambini)`:''}</div></div>
  <h2>Il menù</h2>${gruppiMenu(p).map(([c,ls])=>`<h3>${esc(NOMI_CAT[c]||c)}</h3><ul>${ls.map(l=>`<li>${esc(l.n)}</li>`).join('')}</ul>`).join('')||'<p>Da definire.</p>'}
  ${p.bevande.length?`<h3>Bevande</h3><ul>${p.bevande.map(l=>`<li>${esc(l.n)}</li>`).join('')}</ul>`:''}
  <p class="nota">Cucina vegetariana e vegana preparata nel nostro laboratorio con materie prime biologiche e senza pesticidi, da produttori di fiducia.</p>
  <h2>Servizio</h2><p>${{si:'Allestimento, servizio con il nostro personale e riordino finale compresi.'+(p.oraConsegna?' Arrivo sul posto alle ore '+esc(p.oraConsegna)+'.':''),consegna:'Consegna sul luogo dell\'evento'+(p.oraConsegna?' alle ore '+esc(p.oraConsegna):'')+'; il servizio ai tavoli non è compreso.',ritiro:'Ritiro a cura del cliente presso la nostra bottega in Via Grado 1, Cremona'+(p.oraConsegna?', alle ore '+esc(p.oraConsegna):'')+'.'}[modo(p)]}${p.allergie?`<br>Esigenze alimentari indicate: ${esc(p.allergie)}.`:''}</p>
  <div class="nobr"><h2>Costo</h2><table class="pt">${p.dettaglio==='voci'?voci.map(([t,v])=>`<tr><td>${t}</td><td class="n">${eur(v*k)}</td></tr>`).join(''):''}
  <tr class="tt"><td>Imponibile</td><td class="n">${eur(r.imp)}</td></tr><tr><td>IVA ${esc(n0(p.iva))}%</td><td class="n">${eur(r.ivaE)}</td></tr>
  <tr class="big"><td>Totale</td><td class="n">${eur(r.tot)}</td></tr><tr><td>Pari a</td><td class="n">${eur(r.pp)} a persona</td></tr></table></div>
  ${p.condizioni?`<h2>Condizioni</h2><p class="cond">${esc(p.condizioni)}</p>`:''}
  <div class="firma"><div>Per accettazione<br><span></span></div><div>Data<br><span></span></div></div>
  <div class="pf">${esc(DITTA)}</div></div>`;
  stampaHTML(h,`Preventivo ${p.numero} ${p.cliente||''}`);
}

// intestazione comune ai due fogli interni: solo i dati essenziali
function datiEssenziali(p,r){ const M=modo(p);
  return `<table class="ess"><tr><td><span>Data</span>${esc(p.data?dLungo(p.data):'da fissare')}</td><td><span>Inizio catering</span>${esc(p.ora||'–')}</td><td><span>${esc(ORA_LAB[M])}</span><b>${esc(p.oraConsegna||'–')}</b></td></tr>
  <tr><td><span>Modalità</span><b>${esc(MODI[M])}</b></td><td><span>Luogo</span>${esc(M==='ritiro'?'Ritiro in bottega':(p.luogo||'–'))}</td><td><span>Ospiti</span><b>${r.T}</b>${n0(p.bambini)?' (di cui '+esc(p.bambini)+' bambini)':''}</td></tr></table>
  <div class="all ${p.allergie?'si':''}"><span>Allergie, intolleranze, richieste</span>${p.allergie?esc(p.allergie):'Nessuna segnalata'}</div>`; }
const RIGHE=n=>'<div class="righe">'+'<span></span>'.repeat(n)+'</div>';

// FOGLIO CUCINA: niente prezzi, costi o margine
function stampaCucina(){
  const p=P, r=calcPrev(p), M=modo(p);
  const h=`<div class="pv int"><div class="head"><b>La Magiostra · Foglio cucina</b><span>Preventivo ${esc(p.numero)} · ${esc(TIPI[p.tipo][0])}</span></div>
  <h1>${esc(p.cliente||'Senza cliente')}</h1>${datiEssenziali(p,r)}
  <h2>Preparazioni</h2><table class="spunta"><tr><th>Fatto</th><th>Piatto</th><th class="n">Quantità</th><th>Note</th></tr>${p.piatti.map((l,i)=>`<tr><td class="box">☐</td><td>${esc(l.n)}</td><td class="n"><b>${prodTxt(l,r.pi[i])}</b></td><td class="nota-c"></td></tr>`).join('')||'<tr><td></td><td>Nessun piatto</td><td></td><td></td></tr>'}</table>
  ${p.bevande.length?`<h2>Bevande</h2><table class="spunta">${p.bevande.map(l=>`<tr><td class="box">☐</td><td>${esc(l.n)}</td><td class="n">${esc(l.q)}</td><td class="nota-c"></td></tr>`).join('')}</table>`:''}
  ${p.attr.some(a=>a.porta)?`<h2>${M==='ritiro'?'Da preparare per il ritiro':'Da caricare'}</h2><table class="spunta">${p.attr.filter(a=>a.porta).map(a=>`<tr><td class="box">☐</td><td>${esc(a.n)}</td><td class="n">${n0(a.q)?esc(a.q):''}</td><td class="nota-c"></td></tr>`).join('')}</table>`:''}
  ${M==='si'&&p.staff.length?`<h2>Chi va</h2><p>${p.staff.map(s=>`${esc(s.n)} × ${esc(s.r)}`).join(' · ')}</p>`:''}
  <h2>Appunti</h2>${RIGHE(8)}</div>`;
  stampaHTML(h,`Cucina ${p.numero} ${p.cliente||''}`);
}

// FOGLIO PER NOI (Giovanni e Chiara): piatti, dati principali e tutti i conti
function stampaGestione(){
  const p=P, r=calcPrev(p), w=avvisi(p,r);
  const fonte={cucina:'Cucina','parziale':'incompleto','stima':'stimato','a mano':'a mano'};
  const h=`<div class="pv int"><div class="head"><b>La Magiostra · Foglio per noi — riservato</b><span>Preventivo ${esc(p.numero)} · stato: ${esc(p.stato)} · stampato il ${new Date().toLocaleDateString('it-IT')}</span></div>
  <h1>${esc(p.cliente||'Senza cliente')}</h1><p class="small">${esc(TIPI[p.tipo][0])}${p.telefono?' · tel. '+esc(p.telefono):''}${p.email?' · '+esc(p.email):''}</p>${datiEssenziali(p,r)}
  <div class="tot3"><div><span>Prezzo al cliente</span><b>${eur(r.tot)}</b>IVA ${esc(n0(p.iva))}% inclusa · ${eur(r.pp)} a persona</div><div><span>Ci costa</span><b>${eur(r.costi)}</b>imponibile ${eur(r.imp)}</div><div><span>Margine</span><b>${eur(r.mg)}</b>${pct(r.mgp)} (obiettivo ${esc(n0(p.obiettivo))}%)</div></div>
  <h2>Piatti</h2><table><tr><th>Piatto</th><th class="n">Quantità</th><th class="n">Al cliente</th><th class="n">Costo</th><th>Costo da</th></tr>${p.piatti.map((l,i)=>`<tr><td>${esc(l.n)}</td><td class="n">${prodTxt(l,r.pi[i])}</td><td class="n">${eur(r.pi[i].lordo)}</td><td class="n">${eur(r.pi[i].costo)}</td><td>${fonte[r.pi[i].fonte]||''}</td></tr>`).join('')}
  <tr class="tt"><td>Cibo</td><td></td><td class="n">${eur(r.cibo.lordo)}</td><td class="n">${eur(r.cibo.c)}</td><td>prezzi IVA inclusa</td></tr></table>
  <div class="nobr"><h2>Costi e prezzo</h2><table><tr><th>Voce</th><th class="n">Ci costa</th><th class="n">Al cliente (IVA esclusa)</th></tr>
  ${[['Cibo',r.cibo],['Bevande',r.bev],['Personale ('+fmt(r.pers.h)+' h)',r.pers],['Attrezzatura e materiale',r.att],['Trasporto ('+fmt(r.kmTot)+' km)',{c:r.tr,p:r.tr}]].map(([t,x])=>`<tr><td>${t}</td><td class="n">${eur(x.c)}</td><td class="n">${eur(x.p)}</td></tr>`).join('')}
  <tr><td>Imprevisti ${esc(n0(p.impr))}%${r.sc?' / sconto '+esc(n0(p.sconto))+'%':''}</td><td></td><td class="n">${eur(r.impr-r.sc)}</td></tr><tr class="tt"><td>Totale</td><td class="n">${eur(r.costi)}</td><td class="n">${eur(r.imp)}</td></tr>
  <tr><td>IVA ${esc(n0(p.iva))}%</td><td></td><td class="n">${eur(r.ivaE)}</td></tr><tr class="tt"><td>Prezzo al cliente</td><td></td><td class="n">${eur(r.tot)}</td></tr></table></div>
  ${p.staff.length?`<h2>Personale</h2><table>${p.staff.map((s,i)=>`<tr><td>${esc(s.n)} × ${esc(s.r)}</td><td>${esc(s.hp)} h extra${modo(p)==='si'?' + '+esc(s.he)+' h evento':''}</td><td class="n">costo ${eur(r.sf[i].c)}</td><td class="n">prezzo ${eur(r.sf[i].p)}</td></tr>`).join('')}</table>`:''}
  ${w.length?`<h2>Da controllare</h2><ul class="small">${w.map(x=>`<li>${esc(x[0])}</li>`).join('')}</ul>`:''}
  ${p.appunti?`<h2>Appunti</h2><p class="cond">${esc(p.appunti)}</p>`:'<h2>Appunti</h2>'}${RIGHE(6)}</div>`;
  stampaHTML(h,`Conti ${p.numero} ${p.cliente||''}`);
}

function testoCliente(){ const p=P, r=calcPrev(p);
  return ['PREVENTIVO n. '+p.numero+' – La Magiostra','',`Cliente: ${p.cliente}`,`Evento: ${TIPI[p.tipo][0]}, ${p.data?dLungo(p.data):'data da definire'}${p.ora?' ore '+p.ora:''}`,`Luogo: ${p.luogo||'da definire'}`,`Ospiti: ${r.T}`,'','MENÙ',...gruppiMenu(p).flatMap(([c,ls])=>ls.map(l=>'• '+l.n)),
    ...(p.bevande.length?['','BEVANDE',...p.bevande.map(l=>'• '+l.n)]:[]),'',modoTxt(p)+'.',
    ...(p.allergie?['Esigenze alimentari: '+p.allergie]:[]),'',`Imponibile: ${eur(r.imp)}`,`IVA ${n0(p.iva)}%: ${eur(r.ivaE)}`,`TOTALE: ${eur(r.tot)} (${eur(r.pp)} a persona)`,'',p.condizioni,'',DITTA].join('\n'); }
async function copiaTesto(){ const t=testoCliente(); try{ await navigator.clipboard.writeText(t); toast('Copiato: incollalo in una mail o su WhatsApp'); }catch(e){ dialogo('Testo del preventivo',`<textarea class="i out" readonly>${esc(t)}</textarea><p class="mut small">Seleziona e copia (Cmd+C).</p>`); } }
function dialogo(t,body){ const d=$('#dlg'); d.innerHTML=`<div class="dh"><h3>${esc(t)}</h3><button class="b sm" data-act="dlgclose" aria-label="Chiudi">✕</button></div><div class="db">${body}</div>`; if(!d.open) d.showModal(); }
