'use strict';
/* ===================== SCHERMATE ===================== */
const TABS=[['elenco','Preventivi'],['evento','Evento e tempi'],['menu','Menù e bevande'],['servizio','Personale e attrezzatura'],['riepilogo','Riepilogo e prezzo']];
const CATS=['tutte','Primi e piatti di cereali','Secondi','Contorni, insalate e antipasti','Zuppe, vellutate e legumi','Torte salate, strudel e farinate','Pizze e focacce','Panini e street food','Gastronomia','Dolci'];

function render(){
  if(!PV) return;
  if(TAB!=='elenco'&&!P) TAB='elenco';
  $('#nav').innerHTML=TABS.map(([k,t])=>`<button class="${TAB===k?'on':''}" data-tab="${k}" ${k!=='elenco'&&!P?'disabled':''}>${t}</button>`).join('');
  const y=scrollY; $('#main').innerHTML=V[TAB](); if(TAB==='menu') renderRes(); outs(); ticket(); scrollTo(0,y);
}
const V={};
V.elenco=()=>{ const a=lista().sort((x,y)=>(y.updatedAt||0)-(x.updatedAt||0));
  const cuc=S?`Ricettario della Cucina: ${CAT.length} piatti, letto alle ${new Date(CUC_AT).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})}.`:'Ricettario della Cucina non ancora letto.';
  return `<div class="row between"><h2>I tuoi preventivi</h2><button class="b p" data-act="new">+ Nuovo preventivo</button></div><p class="mut small">${esc(cuc)}</p>
  ${a.length?`<div class="cards">${a.map(p=>{ const r=calcPrev(p); return `<div class="card"><div class="row between"><b>${esc(p.cliente||'Senza cliente')}</b><span class="st ${esc(p.stato)}">${esc(p.stato)}</span></div>
  <span class="mut small">n. ${esc(p.numero)} · ${esc(TIPI[p.tipo][0])} · ${p.data?esc(dCorto(p.data)):'data da fissare'} · ${r.T} ospiti</span>
  <span class="tot">${eur(r.tot)}</span><span class="mut small">${eur(r.pp)} a persona · margine ${pct(r.mgp)}</span>
  <div class="row"><button class="b p" data-act="open" data-id="${esc(p.id)}">Apri</button><button class="b" data-act="dup" data-id="${esc(p.id)}">Duplica</button><button class="b sm d" data-act="delq" data-id="${esc(p.id)}">Elimina</button></div></div>`; }).join('')}</div>`
  :`<div class="empty"><h3>Nessun preventivo ancora</h3><p class="mut">Crea il primo: i piatti si prendono dal ricettario della Cucina, con i prezzi al banco.</p><button class="b p" data-act="new">+ Nuovo preventivo</button></div>`}
  <p class="row top small mut">Accesso dei Preventivi: <button class="b sm" data-act="pwchange">Cambia password</button><button class="b sm" data-act="lock">Blocca ora</button></p>`; };

const inp=(f,lab,type='text',cls='')=>`<label class="f ${cls}">${lab}<input class="i" type="${type==='number'?'text':type}" ${type==='number'?'inputmode="decimal"':''} data-f="${f}" value="${esc(P[f])}"></label>`;
const cell=(a,i,k,type='number',cls='s',lab=k)=>`<input class="i ${cls}" type="text" ${type==='number'?'inputmode="decimal"':''} data-l="${a}.${i}.${k}" value="${esc(P[a][i][k])}" aria-label="${esc(lab)}">`;
const delB=(a,i)=>`<button class="b sm x" data-act="del" data-arr="${a}" data-i="${i}" aria-label="Togli" title="Togli">✕</button>`;

V.evento=()=>`<div class="card"><h2>Dati dell'evento <span class="mut small">· preventivo n. ${esc(P.numero)}</span></h2><div class="grid">
  ${inp('cliente','Cliente')}${inp('telefono','Telefono','tel')}${inp('email','Email','email')}
  <label class="f">Tipo di evento<select class="i" data-f="tipo">${Object.entries(TIPI).map(([k,v])=>`<option value="${k}" ${P.tipo===k?'selected':''}>${v[0]}</option>`).join('')}</select></label>
  ${inp('data','Data','date')}${inp('ora','Ora di inizio','time')}${inp('luogo','Luogo / indirizzo','text','w2')}
  ${inp('ospiti','Ospiti adulti','number')}${inp('bambini','Bambini (mezza porzione)','number')}${inp('km','Distanza in km (sola andata)','number')}
  <label class="f">Ci siamo noi?<select class="i" data-f="presenti"><option value="si" ${P.presenti==='si'?'selected':''}>Sì, con nostro personale sul posto</option><option value="no" ${P.presenti!=='si'?'selected':''}>No, solo consegna</option></select></label>
  <label class="f">Stato<select class="i" data-f="stato">${STATI.map(s=>`<option ${P.stato===s?'selected':''}>${s}</option>`).join('')}</select></label>
  <label class="f w2">Allergie, intolleranze e richieste speciali<textarea class="i" data-f="allergie" placeholder="es. 2 celiaci, 1 allergia alla frutta a guscio, tavolo bambini">${esc(P.allergie)}</textarea></label></div></div>
  <div class="card"><h2>Tempistiche</h2><p class="mut small">Giorni e ore rispetto a data e ora dell'evento (−1 = il giorno prima).</p>
  <table class="stack"><thead><tr><th>Fatto</th><th>Passaggio</th><th>Giorni</th><th>Ore</th><th>Quando</th><th></th></tr></thead><tbody>
  ${P.tempi.map((t,i)=>`<tr><td><input type="checkbox" class="ck" data-l="tempi.${i}.ok" ${t.ok?'checked':''} aria-label="Fatto"></td><td>${cell('tempi',i,'t','text','m','Passaggio')}</td><td>${cell('tempi',i,'d','number','s','Giorni')}</td><td>${cell('tempi',i,'h','number','s','Ore')}</td><td class="n" data-o="tq.${i}"></td><td>${delB('tempi',i)}</td></tr>`).join('')}
  </tbody></table><div class="row top"><button class="b" data-act="addstep">+ Passaggio</button></div></div>`;

function costoBadge(l,x){
  if(x.fonte==='cucina') return '<span class="chip ok" title="Food cost della ricetta nella Cucina">costo Cucina</span>';
  if(x.fonte==='parziale') return `<span class="chip w" title="Nella Cucina: ${esc(x.stato||'')}">costo incompleto</span>`;
  if(x.fonte==='a mano') return '<span class="chip">costo a mano</span>';
  return l.rid?`<span class="chip r">costo stimato · in Cucina: ${esc((x.stato||'costo mancante').toLowerCase())}</span>`:'<span class="chip r">costo stimato · nessuna ricetta</span>';
}
function ricSel(l,i){ const R=ricetteConCosto(); return `<select class="i ric" data-l="piatti.${i}.rid" aria-label="Ricetta per il costo"><option value="">Costo: stima ${esc(n0(P.fc))}% del prezzo</option>${R.map(r=>`<option value="${esc(r.id)}" ${l.rid===r.id?'selected':''}>Costo da: ${esc(r.nome)}</option>`).join('')}${l.rid&&!R.some(r=>r.id===l.rid)&&getR(l.rid)?`<option value="${esc(l.rid)}" selected>Costo da: ${esc(getR(l.rid).nome)} (incompleto)</option>`:''}</select>`; }

V.menu=()=>{ const r=calcPrev(P); return `<div class="card"><h2>Scegli i piatti</h2><p class="mut small">Dal ricettario della Cucina, con i <b>prezzi al banco</b> (IVA inclusa). Il prezzo si può cambiare per questo preventivo; il costo arriva dal food cost della ricetta.</p>
  <input class="i" type="search" id="q" placeholder="Cerca un piatto: farinata, lasagne, torta…" value="${esc(Q)}" aria-label="Cerca piatto">
  <div class="chips">${CATS.map(c=>`<button class="chip ${CF===c?'on':''}" data-act="cf" data-c="${esc(c)}">${c==='tutte'?'Tutte':esc(c.split(',')[0])}</button>`).join('')}</div>
  <div class="res" id="res"></div><div class="row top"><button class="b" data-act="custom">+ Piatto fuori archivio</button><button class="b" data-act="std">Riapplica porzioni standard</button></div></div>
  <div class="card"><h2>Menù del preventivo</h2>${P.piatti.length?`<table class="stack"><thead><tr><th>Piatto</th><th>Quantità</th><th>Prezzo</th><th class="n">Da preparare</th><th class="n">Importo</th><th></th></tr></thead><tbody>
  ${P.piatti.map((l,i)=>`<tr><td>${l.rid||l.aid?`<b>${esc(l.n)}</b>`:cell('piatti',i,'n','text','m','Piatto')}<div class="row tiny"><span class="chip">${esc(l.c||'')}</span>${costoBadge(l,r.pi[i])}</div>${ricSel(l,i)}</td>
  <td>${cell('piatti',i,'q','number','s','Quantità')} <span class="mut small">${UL[l.u]}</span></td><td>${cell('piatti',i,'p','number','s','Prezzo')} <span class="mut small">${UP[l.u]}</span></td>
  <td class="n" data-o="pd.${i}"></td><td class="n" data-o="pi.${i}"></td><td>${delB('piatti',i)}</td></tr>`).join('')}
  </tbody></table><p class="mut small" data-o="gosp"></p>`:`<p class="mut">Ancora nessun piatto: cercalo qui sopra e premi +.</p>`}</div>
  <div class="card"><h2>Bevande</h2><div class="chips">${BEV.map((b,i)=>`<button class="chip" data-act="bev" data-i="${i}">+ ${esc(b[0])}</button>`).join('')}<button class="chip" data-act="bev" data-i="-1">+ Altra</button></div>
  ${P.bevande.length?`<table class="stack"><thead><tr><th>Bevanda</th><th>Quantità</th><th>Costo cad.</th><th>Prezzo cad.</th><th class="n">Importo</th><th></th></tr></thead><tbody>
  ${P.bevande.map((l,i)=>`<tr><td>${cell('bevande',i,'n','text','m','Bevanda')}</td><td>${cell('bevande',i,'q','number','s','Quantità')}</td><td>${cell('bevande',i,'c','number','s','Costo')}</td><td>${cell('bevande',i,'p','number','s','Prezzo')}</td><td class="n" data-o="bv.${i}"></td><td>${delB('bevande',i)}</td></tr>`).join('')}
  </tbody></table><p class="mut small">Quantità proposte in base agli ospiti, prezzi IVA esclusa: correggili con i tuoi.</p>`:''}</div>`; };

function renderRes(){ const el=$('#res'); if(!el) return; const s=norm(Q);
  if(!S){ el.innerHTML='<div class="mut">Ricettario della Cucina non ancora letto: controlla la connessione.</div>'; return; }
  const list=CAT.filter(d=>(CF==='tutte'||d.cat===CF)&&(!s||norm(d.n).includes(s))).slice(0,40);
  el.innerHTML=list.length?list.map(d=>{ const c=costoRicetta(d.rid,d.u); return `<div><span><b>${esc(d.n)}</b><br><span class="chip">${esc(d.cat)}</span>${c&&c.v!=null?' <span class="chip ok">costo Cucina</span>':''}${d.volte?` <span class="mut small">fatto ${d.volte} volte</span>`:''}</span><span class="row nw"><span class="mut small">${d.p!=null?eur(d.p)+' '+UP[d.u]:'prezzo da fare'}</span><button class="b sm" data-act="add" data-k="${esc(d.key)}" aria-label="Aggiungi ${esc(d.n)}">+</button></span></div>`; }).join('')
  :'<div class="mut">Nessun piatto trovato. Usa "Piatto fuori archivio".</div>'; }

V.servizio=()=>`<div class="card"><h2>Personale</h2><p class="mut small"><b>La preparazione dei piatti è già nel costo delle ricette</b> (food cost della Cucina): qui metti solo il lavoro in più, cioè le ore all'evento e quelle extra in negozio (carico, vassoi, allestimento). Costo = quanto ti costa un'ora (nella Cucina: ${eur(S?S.parametri.costoOrario:18)}/h), prezzo = quanto la fai pagare. ${P.presenti==='si'?'':'<b>Solo consegna: conto solo le ore extra in negozio.</b>'}</p>
  <table class="stack"><thead><tr><th>Ruolo</th><th>Persone</th><th>Ore extra in negozio</th><th>Ore all'evento</th><th>Costo €/h</th><th>Prezzo €/h</th><th class="n">Importo</th><th></th></tr></thead><tbody>
  ${P.staff.map((l,i)=>`<tr><td>${cell('staff',i,'r','text','m','Ruolo')}</td><td>${cell('staff',i,'n','number','s','Persone')}</td><td>${cell('staff',i,'hp','number','s','Ore extra in negozio')}</td><td>${cell('staff',i,'he','number','s','Ore evento')}</td><td>${cell('staff',i,'c','number','s','Costo orario')}</td><td>${cell('staff',i,'p','number','s','Prezzo orario')}</td><td class="n" data-o="sf.${i}"></td><td>${delB('staff',i)}</td></tr>`).join('')}
  </tbody></table><div class="row top"><button class="b" data-act="addstaff">+ Persona</button></div></div>
  <div class="card"><h2>Trasporto</h2><div class="grid">${inp('km','Km sola andata','number')}${inp('viaggi','Viaggi (andata e ritorno)','number')}${inp('eurkm','Costo €/km','number')}<label class="f">Totale trasporto<input class="i" readonly tabindex="-1" data-o="trv"></label></div></div>
  <div class="card"><h2>Attrezzatura e materiale</h2><div class="chips">${ATT.map((a,i)=>`<button class="chip" data-act="att" data-i="${i}">+ ${esc(a[0])}</button>`).join('')}<button class="chip" data-act="att" data-i="-1">+ Altro</button></div>
  ${P.attr.length?`<table class="stack"><thead><tr><th>Da caricare</th><th>Cosa</th><th>Da dove</th><th>Quantità</th><th>Costo cad.</th><th>Prezzo cad.</th><th class="n">Importo</th><th></th></tr></thead><tbody>
  ${P.attr.map((l,i)=>`<tr><td><input type="checkbox" class="ck" data-l="attr.${i}.porta" ${l.porta?'checked':''} aria-label="Da caricare"></td><td>${cell('attr',i,'n','text','m','Cosa')}</td>
  <td><select class="i" data-l="attr.${i}.f" aria-label="Da dove">${FONTI.map(o=>`<option ${l.f===o?'selected':''}>${o}</option>`).join('')}</select></td>
  <td><span class="row nw">${cell('attr',i,'q','number','s','Quantità')}<button class="b sm" data-act="qn" data-i="${i}" title="Una per ospite">=ospiti</button></span></td><td>${cell('attr',i,'c','number','s','Costo')}</td><td>${cell('attr',i,'p','number','s','Prezzo')}</td><td class="n" data-o="at.${i}"></td><td>${delB('attr',i)}</td></tr>`).join('')}
  </tbody></table>`:'<p class="mut">Aggiungi quello che serve: le cose "nostre" restano a costo 0 ma finiscono nella lista da caricare.</p>'}</div>`;

V.riepilogo=()=>{ const r=calcPrev(P), w=avvisi(P,r);
  return `<div class="card"><h2>Prezzo finale</h2><div class="grid">${inp('fc','Food cost stimato % (piatti senza ricetta)','number')}${inp('impr','Imprevisti %','number')}${inp('sconto','Sconto %','number')}${inp('iva','IVA %','number')}${inp('obiettivo','Margine obiettivo %','number')}
  <label class="f">Al cliente mostro<select class="i" data-f="dettaglio"><option value="totale" ${P.dettaglio!=='voci'?'selected':''}>solo menù e totale</option><option value="voci" ${P.dettaglio==='voci'?'selected':''}>anche le voci (cibo, servizio…)</option></select></label></div>
  <table class="top"><thead><tr><th>Voce</th><th class="n">Ci costa</th><th class="n">Al cliente</th></tr></thead><tbody>
  ${[['Cibo (prezzi al banco, IVA scorporata)',r.cibo],['Bevande',r.bev],['Personale ('+fmt(r.pers.h)+' ore)',r.pers],['Attrezzatura e materiale',r.att],['Trasporto ('+fmt(r.kmTot)+' km)',{c:r.tr,p:r.tr}]].map(([t,x])=>`<tr><td>${t}</td><td class="n">${eur(x.c)}</td><td class="n">${eur(x.p)}</td></tr>`).join('')}
  <tr><td>Imprevisti</td><td></td><td class="n">${eur(r.impr)}</td></tr>${r.sc?`<tr><td>Sconto</td><td></td><td class="n">−${eur(r.sc)}</td></tr>`:''}
  <tr class="tt"><td>Imponibile</td><td class="n">${eur(r.costi)}</td><td class="n">${eur(r.imp)}</td></tr><tr><td>IVA ${esc(n0(P.iva))}%</td><td></td><td class="n">${eur(r.ivaE)}</td></tr>
  <tr class="tt"><td>Totale</td><td></td><td class="n">${eur(r.tot)}</td></tr><tr><td>Margine</td><td></td><td class="n">${eur(r.mg)} · ${pct(r.mgp)}</td></tr></tbody></table>
  ${w.map(x=>`<div class="warn ${x[1]?'bad':''}">${esc(x[0])}</div>`).join('')}</div>
  <div class="card"><h2>Stampa e PDF</h2><p class="mut small">Per il PDF: premi un pulsante e nella finestra di stampa scegli <b>«Salva come PDF»</b> come stampante.</p>
  <div class="row"><button class="b p" data-act="print" data-t="cliente">Preventivo per il cliente</button><button class="b" data-act="print" data-t="interno">Scheda interna (cucina e carico)</button><button class="b" data-act="copycli">Copia testo per mail o WhatsApp</button></div></div>
  <div class="grid2"><div class="card"><h2>Da preparare in cucina</h2><table><tbody>${P.piatti.map((l,i)=>`<tr><td>${esc(l.n)}</td><td class="n">${prodTxt(l,r.pi[i])}</td></tr>`).join('')||'<tr><td class="mut">Nessun piatto</td></tr>'}</tbody></table>
  <h3>Bevande da comprare</h3><table><tbody>${P.bevande.map(l=>`<tr><td>${esc(l.n)}</td><td class="n">${esc(l.q)}</td></tr>`).join('')||'<tr><td class="mut">Nessuna</td></tr>'}</tbody></table></div>
  <div class="card"><h2>Da caricare</h2>${P.attr.filter(a=>a.porta).map(a=>`<div>☐ ${esc(a.n)}${n0(a.q)?' × '+esc(a.q):''} <span class="mut small">(${esc(a.f)})</span></div>`).join('')||'<p class="mut">Niente segnato "da caricare".</p>'}
  <h3>Persone</h3>${P.staff.map(s=>`<div>${esc(s.n)} × ${esc(s.r)} · ${esc(s.hp)} h extra in negozio${P.presenti==='si'?' + '+esc(s.he)+' h all\'evento':''}</div>`).join('')}${P.allergie?`<p><b>Allergie e richieste:</b> ${esc(P.allergie)}</p>`:''}</div></div>
  <div class="card"><h2>Appunti</h2><label class="f">Appunti interni (non vanno al cliente)<textarea class="i" data-f="appunti">${esc(P.appunti)}</textarea></label>
  <label class="f">Condizioni scritte sul preventivo<textarea class="i" data-f="condizioni">${esc(P.condizioni)}</textarea></label></div>`; };

/* ===================== SCONTRINO A LATO E VALORI CALCOLATI ===================== */
function ticket(){ const tk=$('#tk'), mini=$('#mini'); if(!tk) return;
  if(!P){ tk.innerHTML='<h3>Scontrino</h3><p class="mut small">Apri o crea un preventivo: qui vedi il totale mentre scrivi.</p>'; mini.innerHTML='<span>Nessun preventivo aperto</span>'; return; }
  const r=calcPrev(P), bad=r.imp>0&&r.mgp<n0(P.obiettivo);
  tk.innerHTML=`<h3>${esc(P.cliente||'Nuovo preventivo')} · ${esc(TIPI[P.tipo][0])}</h3><div class="big">${eur(r.tot)}</div><div class="pp">${eur(r.pp)} a persona · ${r.T} ospiti</div><span class="mut small">IVA ${esc(n0(P.iva))}% inclusa</span>
  <dl><dt>Cibo</dt><dd>${eur(r.cibo.p)}</dd><dt>Bevande</dt><dd>${eur(r.bev.p)}</dd><dt>Personale</dt><dd>${eur(r.pers.p)}</dd><dt>Attrezzatura</dt><dd>${eur(r.att.p)}</dd><dt>Trasporto</dt><dd>${eur(r.tr)}</dd><dt>Imprevisti</dt><dd>${eur(r.impr)}</dd>${r.sc?`<dt>Sconto</dt><dd>−${eur(r.sc)}</dd>`:''}<dt><b>Imponibile</b></dt><dd><b>${eur(r.imp)}</b></dd><dt>Ci costa</dt><dd>${eur(r.costi)}</dd></dl>
  <div class="mg ${bad?'bad':''}">Margine ${eur(r.mg)} · ${pct(r.mgp)}</div>${r.nStima?`<p class="mut small">${r.nStima} piatti con costo stimato</p>`:''}`;
  mini.innerHTML=`<span><b>${eur(r.tot)}</b> · ${eur(r.pp)}/pers.</span><button class="b sm" data-tab="riepilogo">Margine ${pct(r.mgp)}</button>`;
}
function outs(){ if(!P) return; const r=calcPrev(P);
  document.querySelectorAll('[data-o]').forEach(e=>{ const [k,i]=e.dataset.o.split('.'); let v='';
    if(k==='pd') v=prodTxt(P.piatti[i],r.pi[i]); else if(k==='pi') v=eur(r.pi[i].lordo); else if(k==='bv') v=eur(r.bv[i].p);
    else if(k==='sf') v=eur(r.sf[i].p); else if(k==='at') v=eur(r.at[i].p); else if(k==='tq') v=quando(P.tempi[i],P);
    else if(k==='trv') v=eur(r.tr)+' ('+fmt(r.kmTot)+' km)';
    else if(k==='gosp') v=`A ospite: ${r.gOsp} g di piatti a peso + ${r.pzOsp} pezzi o porzioni. Cibo: ${eur(r.cibo.lordo)} IVA inclusa.`;
    if(e.tagName==='INPUT') e.value=v; else e.textContent=v; });
  ticket();
}
