'use strict';
/* ===================== CALCOLO DEL PREVENTIVO ===================== */
// grammi a ospite per una cena servita; buffet, catering ed eventi ne usano una parte (TIPI[tipo][1])
const GR={'Primi e piatti di cereali':120,'Secondi':120,'Contorni, insalate e antipasti':100,'Zuppe, vellutate e legumi':250,'Torte salate, strudel e farinate':100,'Pizze e focacce':80,'Panini e street food':150,'Dolci':80,'Gastronomia':100};
const UL={etto:'g a ospite',pz:'pz a ospite',porz:'porz. a ospite'};
const UN={etto:'g',pz:'pz',porz:'porz.'}; // unità della quantità scritta
const UNOME={pz:'al pezzo',porz:'a porzione',etto:'all\'etto'};
const UP={etto:'€/etto',pz:'€/pz',porz:'€/porz.'};
// valori di partenza delle Impostazioni (poi Giovanni li cambia nella scheda Impostazioni)
const BEV=[['Acqua naturale/frizzante 1,5 l',.5,.35,1.5],['Vino (bottiglia)',.34,7,16],['Bibite e succhi',.5,.8,2.5],['Birra artigianale',.5,1.8,4],['Caffè',1,.25,1.2],['Tisane e infusi',.3,.2,1]];
const ATT=[['Scaldavivande (chafing dish)','nostra',0,0],['Contenitori isotermici','nostra',0,0],['Vassoi e taglieri da buffet','nostra',0,0],['Piatti compostabili','usa e getta',.15,.3],['Posate compostabili','usa e getta',.08,.15],['Bicchieri','usa e getta',.07,.15],['Tovaglie e tovaglioli','noleggio',2,4],['Tavoli buffet','noleggio',8,15],['Piastra a induzione','nostra',0,0],['Prolunghe e ciabatte','nostra',0,0],['Cartellini piatti e allergeni','nostra',0,0],['Sacchi rifiuti, guanti, carta','usa e getta',3,3]];
const CONDIZIONI='Preventivo valido 15 giorni. Acconto del 30% alla conferma, saldo a fine evento. Il menù può variare in base alla stagionalità delle materie prime. Numero definitivo degli ospiti entro 5 giorni dall\'evento.';
function IMP_DEF(){ return {costoOrario:String(S?S.parametri.costoOrario:18),prezzoCuoco:'30',prezzoServizio:'25',eurkm:'0.5',iva:String(Math.round(((S?S.parametri.iva:.1)??.1)*100)),impr:'5',fc:'30',obiettivo:'30',condizioni:CONDIZIONI,
  attrezzatura:ATT.map(([n,f,c,p])=>({n,f,c:String(c),p:String(p)})),bevande:BEV.map(([n,x,c,p])=>({n,x:String(x),c:String(c),p:String(p)}))}; }
const IMP=()=>(PV&&PV.impostazioni)||sanitizeImp(null);

// tempistiche di partenza per modalità; ore rispetto all'ora di riferimento (inizio evento, o consegna/ritiro)
const TEMPI={
  si:[['Conferma e acconto',-7,0],['Ordini ai fornitori',-4,0],['Spesa e ritiro merce',-2,0],['Preparazione in laboratorio',-1,0],['Carico',0,-2],['Arrivo e allestimento',0,-1],['Servizio',0,0],['Smontaggio e rientro',0,3],['Pulizia e chiusura',1,0]],
  consegna:[['Conferma e acconto',-7,0],['Ordini ai fornitori',-4,0],['Spesa e ritiro merce',-2,0],['Preparazione in laboratorio',-1,0],['Carico',0,-1],['Consegna',0,0]],
  ritiro:[['Conferma e acconto',-7,0],['Ordini ai fornitori',-4,0],['Spesa e ritiro merce',-2,0],['Preparazione in laboratorio',-1,0],['Pronto per il ritiro in bottega',0,0]]};
const tempiDi=m=>TEMPI[m].map(([t,d,h])=>({t,d:String(d),h:String(h),ok:false}));
const ORA_LAB={si:'Ora di arrivo sul posto',consegna:'Ora di consegna',ritiro:'Ora di ritiro in bottega'};

function prossimoNumero(){ const y=new Date().getFullYear(); const n=lista().map(p=>/^(\d{4})-(\d+)$/.exec(p.numero||'')).filter(m=>m&&+m[1]===y).map(m=>+m[2]); return y+'-'+String((n.length?Math.max(...n):0)+1).padStart(3,'0'); }
function nuovo(){
  const I=IMP();
  return sanitizeP({id:uid('pv-'),numero:prossimoNumero(),creato:now(),stato:'bozza',tipo:'cena',ora:'20:00',ospiti:'20',bambini:'0',presenti:'si',km:'0',viaggi:'1',eurkm:I.eurkm,
    // la preparazione dei piatti è già nel food cost delle ricette: qui solo il lavoro in più (evento, allestimento, carico)
    staff:[{r:'Cuoco sul posto',n:'1',hp:'0',he:'4',c:I.costoOrario,p:I.prezzoCuoco},{r:'Servizio',n:'1',hp:'0',he:'4',c:I.costoOrario,p:I.prezzoServizio}],
    fc:I.fc,impr:I.impr,sconto:'0',iva:I.iva,obiettivo:I.obiettivo,dettaglio:'totale',condizioni:I.condizioni,tempi:[]}); // dalla 0.6.2 (Giovanni 19/12): niente passaggi già pronti, li aggiunge lui uno per uno
}
function stdQ(l,p){ const k=(TIPI[p.tipo]||TIPI.cena)[1]; return l.u==='etto'?String(Math.round((GR[l.c]||100)*k/10)*10):'1'; }
function lineaDa(it,p){ const l={n:it.n,c:it.cat,src:it.key,u:it.u,p:it.p!=null?String(Math.round(it.p*100)/100):'',rid:it.rid,aid:it.aid,cu:'',m:'',pers:''}; l.q=stdQ(l,p); return l; }
// dalla 0.5.0: ogni piatto si conta "a ospite" (m vuoto: quantità × persone) oppure "in tutto" (m='tot': quantità totale, es. 2 panettoni)
// pers = per quante persone vale il piatto "a ospite"; vuoto = tutti gli ospiti della scheda Evento (bambini a mezza porzione)
const persDi=(l,N)=>{ const x=num(l.pers); return x!=null&&x>=0?x:N; };
const unitaDi=(l,N)=>{ const k=l.m==='tot'?1:persDi(l,N); return l.u==='etto'?n0(l.q)*k/100:n0(l.q)*k; }; // etti, pezzi o porzioni
const teste=p=>n0(p.ospiti)+n0(p.bambini);

function calcPrev(p){
  const iva=n0(p.iva)/100,fc=n0(p.fc)/100,N=n0(p.ospiti)+n0(p.bambini)*.5, M=modo(p);
  const pi=p.piatti.map(l=>{
    const u=unitaDi(l,N); // unità vendute: etti, pezzi o porzioni
    const lordo=u*n0(l.p), netto=lordo/(1+iva);
    const cr=costoRicetta(l.rid,l.u); const man=num(l.cu);
    let costo,fonte;
    if(man!=null){ costo=u*man; fonte='a mano'; }
    else if(cr&&cr.v!=null){ costo=u*cr.v; fonte=cr.stato==='OK'?'cucina':'parziale'; }
    else { costo=netto*fc; fonte='stima'; }
    const prod=l.u==='etto'?u/10:u;
    return {u,lordo,netto,costo,fonte,stato:cr&&cr.stato,prod};
  });
  const bv=p.bevande.map(l=>({c:n0(l.q)*n0(l.c),p:n0(l.q)*n0(l.p)}));
  // ore all'evento solo se ci siamo noi; le ore extra in negozio contano sempre
  const sf=p.staff.map(l=>{ const h=n0(l.n)*(n0(l.hp)+(M==='si'?n0(l.he):0)); return {h,c:h*n0(l.c),p:h*n0(l.p)}; });
  const at=p.attr.map(l=>({c:n0(l.q)*n0(l.c),p:n0(l.q)*n0(l.p)}));
  const kmTot=M==='ritiro'?0:n0(p.km)*2*n0(p.viaggi), tr=kmTot*n0(p.eurkm);
  const Sm=a=>a.reduce((s,x)=>s+x,0);
  const cibo={c:Sm(pi.map(x=>x.costo)),p:Sm(pi.map(x=>x.netto)),lordo:Sm(pi.map(x=>x.lordo))};
  const bev={c:Sm(bv.map(x=>x.c)),p:Sm(bv.map(x=>x.p))}, pers={c:Sm(sf.map(x=>x.c)),p:Sm(sf.map(x=>x.p)),h:Sm(sf.map(x=>x.h))}, att={c:Sm(at.map(x=>x.c)),p:Sm(at.map(x=>x.p))};
  const base=cibo.p+bev.p+pers.p+att.p+tr, impr=base*n0(p.impr)/100, sc=(base+impr)*n0(p.sconto)/100;
  const imp=base+impr-sc, ivaE=imp*iva, tot=imp+ivaE;
  const costi=cibo.c+bev.c+pers.c+att.c+tr, mg=imp-costi, mgp=imp>0?mg/imp*100:0, T=teste(p);
  // a ospite in media, contando anche i piatti "in tutto" e quelli solo per una parte degli ospiti
  const gOsp=N>0?Math.round(Sm(pi.filter((x,i)=>p.piatti[i].u==='etto').map(x=>x.u))*100/N):0, pzOsp=N>0?Math.round(Sm(pi.filter((x,i)=>p.piatti[i].u!=='etto').map(x=>x.u))/N*10)/10:0;
  const nStima=pi.filter(x=>x.fonte==='stima').length, nParz=pi.filter(x=>x.fonte==='parziale').length;
  return {pi,bv,sf,at,kmTot,tr,cibo,bev,pers,att,base,impr,sc,imp,ivaE,tot,costi,mg,mgp,T,N,pp:T>0?tot/T:0,gOsp,pzOsp,nStima,nParz,k:base>0?(imp/base):1};
}
function avvisi(p,r){ const w=[], M=modo(p);
  if(!p.cliente) w.push(['Manca il nome del cliente.',0]);
  if(!p.data) w.push(['Manca la data dell\'evento.',0]);
  if(M!=='si'&&!p.oraConsegna) w.push([`Manca l'${M==='ritiro'?'ora di ritiro':'ora di consegna'}.`,0]);
  if(!p.piatti.length) w.push(['Il menù è vuoto.',0]);
  const nal=nAlVerifica(p); if(nal) w.push([`${nal} ${nal===1?'piatto ha':'piatti hanno'} gli allergeni da verificare: confermali nella Cucina o segnali nel menù ("Segna allergeni…") prima di stampare la scheda allergeni.`,1]);
  const np=p.piatti.filter(l=>!num(l.p)).length; if(np) w.push([np+(np===1?' piatto senza prezzo: vale':' piatti senza prezzo: valgono')+' 0 nel totale.',1]);
  if(r.nStima) w.push([`${r.nStima} piatti con costo stimato al ${n0(p.fc)}% del prezzo: nella Cucina manca la ricetta o il suo costo, quindi il lavoro di cucina non è contato. Il margine è meno sicuro.`,0]);
  if(r.nParz) w.push([`${r.nParz} piatti con costo incompleto: nella Cucina mancano i tempi, quindi il lavoro di cucina non è contato e il costo è più basso del vero.`,1]);
  if(r.imp>0&&r.mgp<n0(p.obiettivo)) w.push([`Margine ${pct(r.mgp)}: sotto il tuo obiettivo del ${n0(p.obiettivo)}%.`,1]);
  if(r.gOsp&&(r.gOsp<300||r.gOsp>900)) w.push([`Piatti a peso: ${r.gOsp} g a ospite (più ${fmt(r.pzOsp)} pezzi o porzioni). Controlla che non sia troppo poco o troppo.`,0]);
  if(M!=='si'&&p.staff.some(s=>n0(s.he))) w.push([`${M==='ritiro'?'Ritiro in bottega':'Solo consegna'}: le ore "all'evento" non vengono contate.`,0]);
  return w;
}
// ora di riferimento dei tempi: inizio evento, oppure consegna/ritiro se non facciamo servizio
function quando(t,p){ if(!t||!p.data) return '–'; const rif=(modo(p)!=='si'&&p.oraConsegna)||p.ora||'12:00';
  const d=new Date(p.data+'T'+rif); d.setDate(d.getDate()+n0(t.d)); d.setHours(d.getHours()+n0(t.h));
  return d.toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'})+((n0(t.h)||n0(t.d)===0)?' '+d.toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}):''); }
const prodTxt=(l,x)=>!l||!x?'':l.u==='etto'?fmt(x.prod,1)+' kg':Math.ceil(x.prod-1e-9)+(l.u==='pz'?' pz':' porz.');
// riga riassuntiva della modalità, per stampe e testo
function modoTxt(p){ const M=modo(p), o=p.oraConsegna?' alle ore '+p.oraConsegna:'';
  return M==='ritiro'?`Ritiro in bottega (Via Grado 1, Cremona)${o}`:M==='consegna'?`Consegna${p.luogo?' a '+p.luogo:''}${o}, senza servizio`:`Servizio con il nostro personale${p.oraConsegna?', arrivo sul posto alle '+p.oraConsegna:''}`; }
