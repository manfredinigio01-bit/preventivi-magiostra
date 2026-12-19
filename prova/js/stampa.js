'use strict';
/* ===================== STAMPA E PDF =====================
   Il PDF si fa dalla finestra di stampa del browser (stampante «Salva come PDF»):
   il titolo della pagina diventa il nome proposto per il file. */
const DITTA='La Magiostra di Aquilino e C. snc · Via Grado 1, 26100 Cremona (CR) · tel. 0372 21415';
let STAMPA_MODO='anteprima'; // 'anteprima' = foglio modificabile prima di stampare; 'stampa' = finestra di stampa; 'pdf' = file scaricato
let ANT_NOME='';
function stampaHTML(html,titolo){
  const nome=titolo.replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim();
  if(STAMPA_MODO==='anteprima') return apriAnteprima(html,nome);
  $('#print').innerHTML=html;
  if(STAMPA_MODO==='pdf') return creaPDF(html,nome);
  stampaOra(nome);
}
function stampaOra(nome){ const t=document.title; document.title=nome;
  const fine=()=>{ document.title=t; removeEventListener('afterprint',fine); };
  addEventListener('afterprint',fine); setTimeout(()=>{ window.print(); },60); }

/* ANTEPRIMA MODIFICABILE: il foglio a grandezza vera; si clicca sul testo e si corregge.
   Le correzioni valgono solo per questa stampa o questo PDF: i dati del preventivo non cambiano. */
const FOGLI={cliente:['Preventivo per il cliente',()=>stampaCliente()],cucina:['Foglio per la cucina',()=>stampaCucina()],gestione:['Foglio per noi (costi e margine)',()=>stampaGestione()],allergeni:['Scheda ingredienti e allergeni',()=>stampaAllergeni()],cartellini:['Cartellini per i vassoi',()=>stampaCartellini()],tavola:['Menù da tavola (A5, 2 per foglio)',()=>stampaTavola()]};
let ANT_TIPO='';
function sceltaStampa(t){ ANT_TIPO=t; STAMPA_MODO='anteprima'; FOGLI[t][1](); }
function apriAnteprima(html,nome){
  ANT_NOME=nome; let o=$('#anteprima');
  if(!o){ o=document.createElement('div'); o.id='anteprima'; document.body.appendChild(o); }
  o.innerHTML=`<div class="ant-bar"><b>${esc(FOGLI[ANT_TIPO]?FOGLI[ANT_TIPO][0]:'Anteprima')}</b><span class="mut small">Clicca sul testo per correggerlo. Le correzioni valgono solo per questa stampa.</span>
    <span class="row"><button class="b" data-act="antrifai" title="Torna al foglio come esce dai dati">Annulla correzioni</button><button class="b p big" data-act="antstampa">🖨 Stampa</button><button class="b p big" data-act="antpdf">⬇ Scarica PDF</button><button class="b" data-act="antchiudi" aria-label="Chiudi">✕ Chiudi</button></span></div>
    <div class="ant-foglio foglio${ANT_TIPO==='tavola'?' tav':''}" id="antfoglio" contenteditable="true" spellcheck="true">${html}</div>`;
  o.classList.add('on'); document.body.classList.add('ant-aperta'); o.scrollTop=0;
}
function chiudiAnteprima(){ const o=$('#anteprima'); if(o){ o.classList.remove('on'); o.innerHTML=''; } document.body.classList.remove('ant-aperta'); }
function antHTML(){ return $('#antfoglio').innerHTML; }
function antStampa(){ $('#print').innerHTML=antHTML(); stampaOra(ANT_NOME); }
function antPDF(){ creaPDF(antHTML(),ANT_NOME); }
// incollare solo testo semplice (niente immagini o formattazioni da altri programmi)
document.addEventListener('paste',e=>{ if(!e.target.closest||!e.target.closest('#antfoglio')) return; e.preventDefault(); const t=(e.clipboardData||window.clipboardData).getData('text/plain'); document.execCommand('insertText',false,t); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&$('#anteprima.on')&&!$('#dlg').open) chiudiAnteprima(); });

/* ===================== PDF SCARICATO (html2canvas + jsPDF, nella cartella lib/, licenza MIT) =====================
   Disegna il foglio A4 come immagine nitida (scala 2), lo divide in pagine senza tagliare righe, tabelle o firme. */
function caricaScript(src){ return new Promise((ok,ko)=>{ if(document.querySelector(`script[src="${src}"]`)) return ok(); const e=document.createElement('script'); e.src=src; e.onload=ok; e.onerror=()=>ko(new Error('libreria non caricata: '+src)); document.head.appendChild(e); }); }
async function creaPDF(html,nome){
  toast('Preparo il PDF…',8000);
  try{
    await caricaScript('lib/html2canvas.min.js'); await caricaScript('lib/jspdf.umd.min.js');
    let box=$('#pdfbox'); if(!box){ box=document.createElement('div'); box.id='pdfbox'; box.className='foglio'; document.body.appendChild(box); }
    box.innerHTML=html;
    if(box.querySelector('.tav-pag')) return await pdfTavola(box,nome);
    await Promise.all([...box.querySelectorAll('img')].map(im=>im.complete?0:new Promise(r=>{ im.onload=im.onerror=r; })));
    if(document.fonts&&document.fonts.ready) await document.fonts.ready;
    const SC=2, canvas=await window.html2canvas(box,{scale:SC,backgroundColor:'#ffffff',logging:false,useCORS:false});
    const pxmm=box.getBoundingClientRect().width/180;                 // pixel CSS per millimetro
    const pagH=Math.floor((297-13-12)*pxmm);                           // altezza utile di una pagina A4, in pixel CSS
    const H=box.scrollHeight, top0=box.getBoundingClientRect().top;
    // punti dove si può andare a pagina nuova: fine di righe, paragrafi, titoli dei riquadri; mai dentro riquadri "da tenere insieme"
    const evita=[...box.querySelectorAll('.nobr,.chiusura,.ess,.tot3,.all,.firma')].map(e=>{ const r=e.getBoundingClientRect(); return [r.top-top0,r.bottom-top0]; });
    const tagli=[...box.querySelectorAll('tr,li,p,.righe span,.ess,.all,.tot3,.chiusura,.nobr,ul,table,.pc,.ph,.head,h1')].map(e=>e.getBoundingClientRect().bottom-top0)
      .filter(y=>!evita.some(([a,b])=>y>a+1&&y<b-1)).sort((a,b)=>a-b);
    const pezzi=[]; let y=0;
    while(y<H-1){ let fine=y+pagH; if(fine>=H) fine=H; else { const t=tagli.filter(v=>v>y+pagH*.4&&v<=fine); if(t.length) fine=t[t.length-1]; } pezzi.push([y,fine]); y=fine; }
    const {jsPDF}=window.jspdf; const pdf=new jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true});
    pezzi.forEach(([a,b],i)=>{
      const c=document.createElement('canvas'); c.width=canvas.width; c.height=Math.ceil((b-a)*SC);
      const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(canvas,0,-Math.floor(a*SC));
      if(i) pdf.addPage(); pdf.addImage(c.toDataURL('image/jpeg',0.92),'JPEG',15,13,180,(b-a)/pxmm);
    });
    pdf.setProperties({title:nome,author:'La Magiostra'});
    const url=URL.createObjectURL(pdf.output('blob')); const a=document.createElement('a'); a.href=url; a.download=nome+'.pdf'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000); box.innerHTML='';
    window.__pdf={nome:nome+'.pdf',pagine:pezzi.length}; toast(`PDF scaricato: ${nome}.pdf (${pezzi.length} ${pezzi.length===1?'pagina':'pagine'})`,4000);
  }catch(e){ toast('PDF non riuscito: '+e.message+'. Usa Stampa → Salva come PDF.',6000); }
}

// MENÙ DA TAVOLA: fogli A4 orizzontali, ognuno con 2 menù A5 uguali da ritagliare; il PDF ha una pagina per foglio, a tutta pagina
async function pdfTavola(box,nome){
  box.classList.add('tavbox');
  try{
    const {jsPDF}=window.jspdf; const pdf=new jsPDF({unit:'mm',format:'a4',orientation:'landscape',compress:true});
    const pag=[...box.querySelectorAll('.tav-pag')];
    for(let i=0;i<pag.length;i++){
      const c=await window.html2canvas(pag[i],{scale:2.5,backgroundColor:'#ffffff',logging:false,useCORS:false});
      if(i) pdf.addPage('a4','landscape'); pdf.addImage(c.toDataURL('image/jpeg',0.93),'JPEG',0,0,297,210);
    }
    pdf.setProperties({title:nome,author:'La Magiostra'});
    const url=URL.createObjectURL(pdf.output('blob')); const a=document.createElement('a'); a.href=url; a.download=nome+'.pdf'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    window.__pdf={nome:nome+'.pdf',pagine:pag.length}; toast(`PDF scaricato: ${nome}.pdf (${pag.length} ${pag.length===1?'pagina':'pagine'})`,4000);
  } finally { box.innerHTML=''; box.classList.remove('tavbox'); }
}
// portate del menù da tavola: singolare con un solo piatto, plurale con più piatti (solo per le portate classiche; gli altri gruppi restano come scritti)
const PORTATE=[[/^antipast[oi]$/i,'Antipasto','Antipasti'],[/^prim[oi]( piatt[oi])?$/i,'Primo','Primi'],[/^second[oi]( piatt[oi])?$/i,'Secondo','Secondi'],[/^contorn[oi]$/i,'Contorno','Contorni'],[/^dolc[ei]$/i,'Dolce','Dolci'],[/^dessert$/i,'Dolce','Dolci'],[/^bevand[ae]$/i,'Bevanda','Bevande']];
function nomePortata(g,n){ const t=(g||'').trim(); const x=PORTATE.find(([re])=>re.test(t)); return x?(n===1?x[1]:x[2]):t; }
// portata automatica (19/12, Giovanni): solo per i piatti SENZA gruppo scritto a mano, dal nome del piatto; si corregge scrivendo il Gruppo
const PORT_ORD=['antipasti','primi','secondi','contorni','*','dolci'];
const PORT_RE=[['dolci',/\b(panettone|pandoro|zabaion|tiramis|biscott|crostat|budin|mousse|gelat|cheesecake|plum ?cake|banana bread|crumble|amarett|muffin|brownie|panna ?cotta|cantucc|pasticcin|dolce|dessert|macedonia|salame di cioccolato|torta (di|al|alle|allo) (cioccolat|carot|castagn|mel|per|frutt|nocciol|mandorl|lim|ricott|ciliegi))/],
  ['primi',/\b(lasagn|risott|pasta|gnocch|raviol|tortell|cannellon|crespell|zupp|vellutat|minestr|passato|orzotto|farrotto|spaghett|tagliatell|fusill|penne|pizzoccher|cous ?cous|paella|maltagliat|orecchiett)/],
  ['secondi',/\b(kebab|seitan|burger|polpett|arrost|spezzatin|dhal|dahl|curry|tempeh|nuggets|frittat|cotolett|involtin|scaloppin|brasat|stufat|chili|falafel|parmigiana|bistecc|spiedin)/],
  ['contorni',/^(patate|pur[eè]|cardi|verdure|spinaci|fagiolini|cicoria|cime di rapa|contorno)/]];
function portataDi(l){ const g=(l.g||'').trim(); if(g) return g;
  const n=(l.n||'').toLowerCase(); if(/salat/.test(n)&&!/dolce/.test(n)) return PORT_RE.slice(1).find(([,re])=>re.test(n))?.[0].replace(/^./,c=>c.toUpperCase())||'Antipasti';
  if(l.c==='Dolci') return 'Dolci';
  const x=PORT_RE.find(([,re])=>re.test(n)); return x?x[0].replace(/^./,c=>c.toUpperCase()):'Antipasti'; }
function chiavePortata(g){ const x=PORTATE.find(([re])=>re.test(g.trim())); return x?x[2].toLowerCase():'*'; }
function portateTavola(p){ const m=new Map(); for(const l of p.piatti){ const g=portataDi(l); const k=chiavePortata(g)==='*'?g:chiavePortata(g); if(!m.has(k)) m.set(k,[g,[]]); m.get(k)[1].push(l); }
  const pos=k=>{ const i=PORT_ORD.indexOf(k); return i<0?PORT_ORD.indexOf('*'):i; };
  return [...m.entries()].map(([k,v],i)=>[pos(k),i,v]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2]); }
function stampaTavola(){
  const p=P, gr=portateTavola(p), nPiatti=p.piatti.length+p.bevande.length+gr.filter(g=>g[0]).length;
  const dimensione=nPiatti>22?'xs':nPiatti>16?'s':nPiatti>10?'m':'';
  const sotto=[p.data?dLungo(p.data).replace(/^\w/,c=>c.toUpperCase()):''].filter(Boolean);
  const menu=`<div class="tav ${dimensione}"><i class="tg t1"></i><i class="tg t2"></i><i class="tg t3"></i><i class="tg t4"></i>
    <div class="tl"><img src="icons/logo-verde.png" alt="La Magiostra"></div>
    <div class="tt">Menù</div>${sotto.length?`<div class="ts">${sotto.map(esc).join('<br>')}</div>`:''}
    <div class="tr"><span></span>✦<span></span></div>
    <div class="tm">${gr.map(([c,ls])=>`${c?`<h3>${esc(nomePortata(c,ls.length))}</h3>`:''}${ls.map(l=>`<p>${esc(l.n)}</p>`).join('')}`).join('')||'<p>Menù da definire</p>'}
    ${p.bevande.length?`<h3>${p.bevande.length===1?'Bevanda':'Bevande'}</h3>${p.bevande.map(l=>`<p>${esc(l.n)}</p>`).join('')}`:''}</div>
    <div class="tf"><p>Cucina vegetariana e vegana del nostro laboratorio,<br>con materie prime biologiche da produttori di fiducia.</p>
    <p class="tal">Per allergie e intolleranze chiedete al nostro personale.</p><p class="tind">La Magiostra · Via Grado 1, Cremona</p></div></div>`;
  const h=`<div class="tav-fogli"><div class="tav-pag"><div class="tav-meta">${menu}</div><div class="tav-meta">${menu}</div></div></div>`;
  stampaHTML(h,`Menù tavola ${p.numero} ${p.cliente||''}`);
}

// gruppi del menù decisi da Giovanni (campo g del piatto), nell'ordine in cui compaiono; nessun gruppo = un unico elenco
function gruppiMenu(p){ const g=new Map(); for(const l of p.piatti){ const c=(l.g||'').trim(); if(!g.has(c)) g.set(c,[]); g.get(c).push(l); }
  const out=[...g.entries()]; const i=out.findIndex(x=>x[0]===''); if(i>0) out.unshift(out.splice(i,1)[0]); return out; }

function stampaCliente(){
  const p=P, r=calcPrev(p), oggi=new Date().toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'});
  const k=r.k; // imprevisti e sconto distribuiti sulle voci
  const voci=[['Menù e preparazione',r.cibo.p],['Bevande',r.bev.p],[p.presenti==='si'?'Servizio e personale':'Preparazione',r.pers.p],['Attrezzatura e materiale',r.att.p],['Trasporto',r.tr]].filter(v=>v[1]>0.004);
  const ev=[TIPI[p.tipo][0],p.data?dLungo(p.data):'data da definire',p.ora?'ore '+p.ora:''].filter(Boolean).join(' · ');
  const h=`<div class="pv">
  <div class="ph"><img src="icons/logo-scritta.png" alt="La Magiostra"><div class="pr"><b>Preventivo n. ${esc(p.numero)}</b><br>Cremona, ${esc(oggi)}</div></div>
  <div class="pc"><div><span>Per</span><b>${esc(p.cliente||'—')}</b>${p.telefono?`<br>${esc(p.telefono)}`:''}${p.email?`<br>${esc(p.email)}`:''}</div>
  <div><span>Evento</span><b>${esc(ev)}</b><br>${esc(p.luogo||(modo(p)==='ritiro'?'':'luogo da definire'))}${p.luogo||modo(p)!=='ritiro'?'<br>':''}${r.T} ospiti${n0(p.bambini)?` (di cui ${esc(p.bambini)} bambini)`:''}</div></div>
  <h2>Il menù</h2>${gruppiMenu(p).map(([c,ls])=>`${c?`<h3>${esc(c)}</h3>`:''}<ul class="${ls.length>=6?'due':''}">${ls.map(l=>`<li>${esc(l.n)}</li>`).join('')}</ul>`).join('')||'<p>Da definire.</p>'}
  ${p.bevande.length?`<h3>Bevande</h3><ul>${p.bevande.map(l=>`<li>${esc(l.n)}</li>`).join('')}</ul>`:''}
  <p class="nota">Cucina vegetariana e vegana preparata nel nostro laboratorio con materie prime biologiche e senza pesticidi, da produttori di fiducia.</p>
  <h2>Servizio</h2><p>${{si:'Allestimento, servizio con il nostro personale e riordino finale compresi.'+(p.oraConsegna?' Arrivo sul posto alle ore '+esc(p.oraConsegna)+'.':''),consegna:'Consegna sul luogo dell\'evento'+(p.oraConsegna?' alle ore '+esc(p.oraConsegna):'')+'; il servizio ai tavoli non è compreso.',ritiro:'Ritiro a cura del cliente presso la nostra bottega in Via Grado 1, Cremona'+(p.oraConsegna?', alle ore '+esc(p.oraConsegna):'')+'.'}[modo(p)]}${p.allergie?`<br>Esigenze alimentari indicate: ${esc(p.allergie)}.`:''}</p>
  <div class="nobr"><h2>Costo</h2><table class="pt">${p.dettaglio==='voci'?voci.map(([t,v])=>`<tr><td>${t}</td><td class="n">${eur(v*k)}</td></tr>`).join(''):''}
  <tr class="tt"><td>Imponibile</td><td class="n">${eur(r.imp)}</td></tr><tr><td>IVA ${esc(n0(p.iva))}%</td><td class="n">${eur(r.ivaE)}</td></tr>
  <tr class="big"><td>Totale</td><td class="n">${eur(r.tot)}</td></tr><tr><td>Pari a</td><td class="n">${eur(r.pp)} a persona</td></tr></table></div>
  ${p.condizioni?`<h2>Condizioni</h2><p class="cond">${esc(p.condizioni)}</p>`:''}
  <div class="chiusura"><div class="firma"><div>Per accettazione<br><span></span></div><div>Data<br><span></span></div></div>
  <div class="pf">${esc(DITTA)}</div></div></div>`;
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
  <h2>Preparazioni</h2><table class="spunta"><tr><th>Fatto</th><th>Piatto</th><th class="n">Quantità</th><th>Note</th></tr>${p.piatti.map((l,i)=>`<tr><td class="box">☐</td><td>${esc(l.n)}${(a=>a.stato==='verifica'?'<br><span class="small"><b>Allergeni da verificare</b></span>':a.k.length?`<br><span class="small">Allergeni: ${esc(alNomi(a.k))}</span>`:'')(alDi(l))}</td><td class="n"><b>${prodTxt(l,r.pi[i])}</b></td><td class="nota-c"></td></tr>`).join('')||'<tr><td></td><td>Nessun piatto</td><td></td><td></td></tr>'}</table>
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
  return ['PREVENTIVO n. '+p.numero+' – La Magiostra','',`Cliente: ${p.cliente}`,`Evento: ${TIPI[p.tipo][0]}, ${p.data?dLungo(p.data):'data da definire'}${p.ora?' ore '+p.ora:''}`,`Luogo: ${p.luogo||'da definire'}`,`Ospiti: ${r.T}`,'','MENÙ',...gruppiMenu(p).flatMap(([c,ls])=>[...(c?['','  '+c.toUpperCase()]:[]),...ls.map(l=>'• '+l.n)]),
    ...(p.bevande.length?['','BEVANDE',...p.bevande.map(l=>'• '+l.n)]:[]),'',modoTxt(p)+'.',
    ...(p.allergie?['Esigenze alimentari: '+p.allergie]:[]),'',`Imponibile: ${eur(r.imp)}`,`IVA ${n0(p.iva)}%: ${eur(r.ivaE)}`,`TOTALE: ${eur(r.tot)} (${eur(r.pp)} a persona)`,'',p.condizioni,'',DITTA].join('\n'); }
async function copiaTesto(){ const t=testoCliente(); try{ await navigator.clipboard.writeText(t); toast('Copiato: incollalo in una mail o su WhatsApp'); }catch(e){ dialogo('Testo del preventivo',`<textarea class="i out" readonly>${esc(t)}</textarea><p class="mut small">Seleziona e copia (Cmd+C).</p>`); } }
function dialogo(t,body){ const d=$('#dlg'); d.innerHTML=`<div class="dh"><h3>${esc(t)}</h3><button class="b sm" data-act="dlgclose" aria-label="Chiudi">✕</button></div><div class="db">${body}</div>`; if(!d.open) d.showModal(); }
