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
  <div><span>Evento</span><b>${esc(ev)}</b><br>${esc(p.luogo||'luogo da definire')}<br>${r.T} ospiti${n0(p.bambini)?` (di cui ${esc(p.bambini)} bambini)`:''}</div></div>
  <h2>Il menù</h2>${gruppiMenu(p).map(([c,ls])=>`<h3>${esc(NOMI_CAT[c]||c)}</h3><ul>${ls.map(l=>`<li>${esc(l.n)}</li>`).join('')}</ul>`).join('')||'<p>Da definire.</p>'}
  ${p.bevande.length?`<h3>Bevande</h3><ul>${p.bevande.map(l=>`<li>${esc(l.n)}</li>`).join('')}</ul>`:''}
  <p class="nota">Cucina vegetariana e vegana preparata nel nostro laboratorio con materie prime biologiche e senza pesticidi, da produttori di fiducia.</p>
  <h2>Servizio</h2><p>${p.presenti==='si'?'Allestimento, servizio con il nostro personale e riordino finale compresi.':'Consegna sul luogo dell\'evento; il servizio ai tavoli non è compreso.'}${p.allergie?`<br>Esigenze alimentari indicate: ${esc(p.allergie)}.`:''}</p>
  <div class="nobr"><h2>Costo</h2><table class="pt">${p.dettaglio==='voci'?voci.map(([t,v])=>`<tr><td>${t}</td><td class="n">${eur(v*k)}</td></tr>`).join(''):''}
  <tr class="tt"><td>Imponibile</td><td class="n">${eur(r.imp)}</td></tr><tr><td>IVA ${esc(n0(p.iva))}%</td><td class="n">${eur(r.ivaE)}</td></tr>
  <tr class="big"><td>Totale</td><td class="n">${eur(r.tot)}</td></tr><tr><td>Pari a</td><td class="n">${eur(r.pp)} a persona</td></tr></table></div>
  ${p.condizioni?`<h2>Condizioni</h2><p class="cond">${esc(p.condizioni)}</p>`:''}
  <div class="firma"><div>Per accettazione<br><span></span></div><div>Data<br><span></span></div></div>
  <div class="pf">${esc(DITTA)}</div></div>`;
  stampaHTML(h,`Preventivo ${p.numero} ${p.cliente||''}`);
}

function stampaInterno(){
  const p=P, r=calcPrev(p), w=avvisi(p,r);
  const h=`<div class="pv int"><div class="head"><b>La Magiostra · Scheda interna</b><span>Preventivo ${esc(p.numero)} · stato: ${esc(p.stato)} · stampata il ${new Date().toLocaleDateString('it-IT')}</span></div>
  <h1>${esc(p.cliente||'Senza cliente')}</h1><p><b>${esc(TIPI[p.tipo][0])}</b> · ${esc(p.data?dLungo(p.data):'data da fissare')}${p.ora?' ore '+esc(p.ora):''} · ${esc(p.luogo||'')} · <b>${r.T} ospiti</b>${n0(p.bambini)?' ('+esc(p.bambini)+' bambini)':''} · ${p.presenti==='si'?'con nostro personale':'solo consegna'}${n0(p.km)?' · '+esc(p.km)+' km':''}${p.telefono?' · tel. '+esc(p.telefono):''}</p>
  ${p.allergie?`<p class="alert">ATTENZIONE — allergie e richieste: ${esc(p.allergie)}</p>`:''}
  <div class="cols"><div><h2>Da preparare in cucina</h2><table><tr><th>☐</th><th>Piatto</th><th class="n">Quantità</th></tr>${p.piatti.map((l,i)=>`<tr><td>☐</td><td>${esc(l.n)}</td><td class="n"><b>${prodTxt(l,r.pi[i])}</b></td></tr>`).join('')}</table>
  ${p.bevande.length?`<h2>Bevande da comprare</h2><table>${p.bevande.map(l=>`<tr><td>☐</td><td>${esc(l.n)}</td><td class="n">${esc(l.q)}</td></tr>`).join('')}</table>`:''}</div>
  <div><h2>Da caricare</h2><table>${p.attr.filter(a=>a.porta).map(a=>`<tr><td>☐</td><td>${esc(a.n)}</td><td class="n">${n0(a.q)?esc(a.q):''}</td><td>${esc(a.f)}</td></tr>`).join('')||'<tr><td>Niente segnato</td></tr>'}</table>
  <h2>Persone</h2><table>${p.staff.map(s=>`<tr><td>${esc(s.n)} × ${esc(s.r)}</td><td class="n">${esc(s.hp)} h extra${p.presenti==='si'?' + '+esc(s.he)+' h all\'evento':''}</td></tr>`).join('')}</table></div></div>
  <h2>Tempi</h2><table>${p.tempi.map(t=>`<tr><td>${t.ok?'☑':'☐'}</td><td>${esc(t.t)}</td><td>${esc(quando(t,p))}</td></tr>`).join('')}</table>
  <div class="nobr"><h2>Conti (riservato)</h2><table><tr><th>Voce</th><th class="n">Ci costa</th><th class="n">Al cliente</th></tr>
  ${[['Cibo',r.cibo],['Bevande',r.bev],['Personale ('+fmt(r.pers.h)+' h)',r.pers],['Attrezzatura',r.att],['Trasporto',{c:r.tr,p:r.tr}]].map(([t,x])=>`<tr><td>${t}</td><td class="n">${eur(x.c)}</td><td class="n">${eur(x.p)}</td></tr>`).join('')}
  <tr><td>Imprevisti / sconto</td><td></td><td class="n">${eur(r.impr-r.sc)}</td></tr><tr class="tt"><td>Imponibile</td><td class="n">${eur(r.costi)}</td><td class="n">${eur(r.imp)}</td></tr>
  <tr><td>Totale IVA inclusa</td><td></td><td class="n">${eur(r.tot)} (${eur(r.pp)} a persona)</td></tr><tr class="tt"><td>Margine</td><td></td><td class="n">${eur(r.mg)} · ${pct(r.mgp)}</td></tr></table></div>
  ${w.length?`<ul class="small">${w.map(x=>`<li>${esc(x[0])}</li>`).join('')}</ul>`:''}
  ${p.appunti?`<h2>Appunti</h2><p class="cond">${esc(p.appunti)}</p>`:''}</div>`;
  stampaHTML(h,`Scheda interna ${p.numero} ${p.cliente||''}`);
}

function testoCliente(){ const p=P, r=calcPrev(p);
  return ['PREVENTIVO n. '+p.numero+' – La Magiostra','',`Cliente: ${p.cliente}`,`Evento: ${TIPI[p.tipo][0]}, ${p.data?dLungo(p.data):'data da definire'}${p.ora?' ore '+p.ora:''}`,`Luogo: ${p.luogo||'da definire'}`,`Ospiti: ${r.T}`,'','MENÙ',...gruppiMenu(p).flatMap(([c,ls])=>ls.map(l=>'• '+l.n)),
    ...(p.bevande.length?['','BEVANDE',...p.bevande.map(l=>'• '+l.n)]:[]),'',p.presenti==='si'?'Servizio con il nostro personale sul posto, allestimento e riordino compresi.':'Consegna sul luogo dell\'evento, servizio non compreso.',
    ...(p.allergie?['Esigenze alimentari: '+p.allergie]:[]),'',`Imponibile: ${eur(r.imp)}`,`IVA ${n0(p.iva)}%: ${eur(r.ivaE)}`,`TOTALE: ${eur(r.tot)} (${eur(r.pp)} a persona)`,'',p.condizioni,'',DITTA].join('\n'); }
async function copiaTesto(){ const t=testoCliente(); try{ await navigator.clipboard.writeText(t); toast('Copiato: incollalo in una mail o su WhatsApp'); }catch(e){ dialogo('Testo del preventivo',`<textarea class="i out" readonly>${esc(t)}</textarea><p class="mut small">Seleziona e copia (Cmd+C).</p>`); } }
function dialogo(t,body){ const d=$('#dlg'); d.innerHTML=`<div class="dh"><h3>${esc(t)}</h3><button class="b sm" data-act="dlgclose" aria-label="Chiudi">✕</button></div><div class="db">${body}</div>`; if(!d.open) d.showModal(); }
