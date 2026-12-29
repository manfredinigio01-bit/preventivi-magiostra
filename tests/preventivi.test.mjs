// Test automatici dell'app Preventivi. Si lanciano con:  npm test   (in locale: CHROME_PATH=/percorso/chrome npm test)
// Usano SOLO il ricettario INVENTATO della Cucina (tests/fixtures): mai prezzi, ricette o clienti veri in questo repository pubblico.
// GitHub è sempre SIMULATO.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { avviaServer, avviaBrowser, apriApp, leggiJSON, PERCORSO } from './aiuto.mjs';

let server, browser, dati;
const vicino = (a, b, msg) => assert.ok(a != null && Math.abs(a - b) < 1e-6, `${msg}: ${a} invece di ${b}`);
const CKG = 38.4375 / 5.4; // costo pieno €/kg di "Impasto base", calcolato a mano nei test della Cucina

before(async () => { server = await avviaServer(); browser = await avviaBrowser(); dati = await leggiJSON('tests/fixtures/ricettario-prova.json'); });
after(async () => { await browser?.close(); await server?.chiudi(); });

// GitHub finto: ricettario (sola lettura) + preventivi.json in memoria; registra ogni scrittura
async function githubFinto(pagina) {
  const st = { prev: null, n: 0, scritture: [] };
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64');
  await pagina.unroute('https://api.github.com/**');
  await pagina.route('https://api.github.com/**', async (r) => {
    const u = r.request().url(), m = r.request().method();
    if (/\/repos\/[^/]+\/[^/]+$/.test(u)) return r.fulfill({ json: { private: true, permissions: { push: true } } });
    if (m !== 'GET') st.scritture.push(u);
    if (u.endsWith('/contents/ricettario.json')) return m === 'GET' ? r.fulfill({ json: { sha: 'r1', content: b64(dati) } }) : r.fulfill({ status: 403, json: {} });
    if (u.endsWith('/contents/preventivi.json')) {
      if (m === 'GET') return st.prev ? r.fulfill({ json: { sha: 's' + st.n, content: b64(st.prev) } }) : r.fulfill({ status: 404, json: {} });
      st.prev = JSON.parse(Buffer.from(JSON.parse(r.request().postData()).content, 'base64').toString()); st.n++;
      return r.fulfill({ json: { content: { sha: 's' + st.n } } });
    }
    return r.fulfill({ status: 404, json: {} });
  });
  return st;
}

// dalla 0.2.2 il pulsante chiede "Stampa" o "Scarica PDF"
async function stampa(pg, t) { await pg.click(`[data-act=print][data-t=${t}]`); const s = pg.locator('[data-act=antstampa]'); if (await s.count()) { await s.click(); await pg.click('[data-act=antchiudi]'); } await pg.waitForTimeout(200); }

test('primo avvio: chiede password e chiave, senza Cucina su questo computer', async () => {
  const app = await apriApp(browser, server.url);
  assert.match(await app.pagina.innerText('body'), /Primo avvio su questo computer/);
  // non deve creare (vuota) la banca dati della Cucina: la romperebbe
  const nomi = await app.pagina.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  assert.ok(!nomi.some((n) => /cucina-magiostra/.test(n)), 'banca dati Cucina creata per sbaglio: ' + nomi);
  assert.deepEqual(app.errori, []); await app.ctx.close();
});

test('food cost copiato dalla Cucina: stessi valori dei conti a mano', async () => {
  const app = await apriApp(browser, server.url);
  const c = await app.pagina.evaluate((d) => { S = sanitizeCuc(d); reindex(); const c = calc(getR('r-base')); return { stato: c.stato, ckg: c.ckg, tot: c.tot }; }, dati);
  assert.equal(c.stato, 'OK'); vicino(c.tot, 38.4375, 'costo lotto'); vicino(c.ckg, CKG, 'costo €/kg');
  await app.ctx.close();
});

test('catalogo: ricette con prezzo al banco, basi escluse, costo all\'etto e al pezzo', async () => {
  const app = await apriApp(browser, server.url);
  const r = await app.pagina.evaluate((d) => { S = sanitizeCuc(d); reindex();
    const b = CAT.find((x) => x.rid === 'r-base'), p = CAT.find((x) => x.rid === 'r-pezzo');
    return { b, p, cb: costoRicetta('r-base', 'etto'), cp: costoRicetta('r-pezzo', 'pz'), cpz: calc(getR('r-pezzo')) }; }, dati);
  assert.equal(r.b.u, 'etto'); vicino(r.b.p, 1.8, 'prezzo €/etto');
  assert.equal(r.p.u, 'pz'); vicino(r.p.p, 3.5, 'prezzo €/pz');
  vicino(r.cb.v, CKG / 10, 'costo di un etto');
  vicino(r.cp.v, r.cpz.ckg * 0.3 + r.cpz.pcost, 'costo di un pezzo da 300 g + packaging');
  await app.ctx.close();
});

test('calcolo del preventivo: conti fatti a mano', async () => {
  const app = await apriApp(browser, server.url);
  const r = await app.pagina.evaluate((d) => { S = sanitizeCuc(d); reindex(); PV = emptyPV();
    const p = nuovo(); p.ospiti = '10'; p.bambini = '0'; p.km = '20'; p.viaggi = '1'; p.eurkm = '0,5';
    p.staff = [{ r: 'Cuoco', n: '1', hp: '4', he: '4', c: '18', p: '30' }, { r: 'Servizio', n: '1', hp: '0', he: '4', c: '18', p: '25' }];
    p.piatti = [{ n: 'Impasto base', c: 'Gastronomia', u: 'etto', p: '1,8', q: '100', rid: 'r-base', aid: '', cu: '' },
                { n: 'Fuori archivio', c: 'Dolci', u: 'porz', p: '5,5', q: '1', rid: '', aid: '', cu: '' }];
    return calcPrev(p); }, dati);
  // cibo: 10 ospiti × 100 g = 10 etti × 1,80 = 18 € + 10 porzioni × 5,50 = 55 € → 73 € IVA inclusa → 66,3636… € netti
  vicino(r.cibo.lordo, 73, 'cibo IVA inclusa'); vicino(r.cibo.p, 73 / 1.1, 'cibo netto');
  // costo: 1 kg di Impasto base al costo pieno + stima 30% sul netto del piatto senza ricetta
  vicino(r.cibo.c, CKG + (55 / 1.1) * 0.3, 'costo cibo');
  // personale: cuoco 4 h extra + 4 h all'evento, servizio 4 h; costo 18 €/h, prezzo 30 e 25 €/h
  vicino(r.pers.p, 8 * 30 + 4 * 25, 'prezzo personale'); vicino(r.pers.c, 12 * 18, 'costo personale');
  vicino(r.tr, 20 * 2 * 0.5, 'trasporto 40 km × 0,50');
  const base = 73 / 1.1 + 340 + 20, imp = base * 1.05;
  vicino(r.imp, imp, 'imponibile con 5% imprevisti'); vicino(r.tot, imp * 1.1, 'totale IVA 10%'); vicino(r.pp, imp * 1.1 / 10, 'a persona');
  vicino(r.mg, imp - (CKG + 15 + 216 + 20), 'margine');
  assert.equal(r.pi[0].fonte, 'cucina'); assert.equal(r.pi[1].fonte, 'stima');
  // solo consegna: le ore all'evento non contano
  const r2 = await app.pagina.evaluate(() => { const p = nuovo(); p.presenti = 'no'; p.staff = [{ r: 'Cuoco', n: '2', hp: '3', he: '4', c: '18', p: '30' }]; return calcPrev(p).pers.h; });
  assert.equal(r2, 6);
  await app.ctx.close();
});

test('uso completo: collego, creo un preventivo, salvo online solo preventivi.json, stampo', async () => {
  const app = await apriApp(browser, server.url); const pg = app.pagina; const gh = await githubFinto(pg);
  await pg.addInitScript(() => { window.print = () => { window.__stampe = (window.__stampe || 0) + 1; }; });
  await pg.reload(); await pg.waitForTimeout(300);
  await pg.fill('#pw1', 'passwordprova1'); await pg.fill('#pw2', 'passwordprova1'); await pg.fill('#tok', 'github_pat_' + 'x'.repeat(30));
  await pg.click('[data-act=setup]'); await pg.waitForSelector('#hdr:not(.hidden)', { timeout: 20000 }); await pg.waitForTimeout(500);
  await pg.click('[data-act=new] >> nth=0');
  await pg.fill('[data-f=cliente]', 'Cliente di prova'); await pg.fill('[data-f=ospiti]', '10'); await pg.fill('[data-f=data]', '2027-01-15');
  await pg.click('[data-tab=menu]'); await pg.fill('#q', 'impasto'); await pg.click('#res [data-act=add] >> nth=0');
  assert.match(await pg.innerText('#main'), /costo Cucina/);
  await pg.waitForTimeout(2500);
  if (await pg.evaluate(() => PROVA)) assert.deepEqual(gh.scritture, [], 'la versione di PROVA non deve scrivere su GitHub');
  else {
    assert.equal(gh.prev?.preventivi?.length, 1, 'preventivo non salvato online');
    assert.equal(gh.prev.preventivi[0].cliente, 'Cliente di prova');
    assert.ok(gh.scritture.every((u) => u.endsWith('/contents/preventivi.json')), 'scrittura non permessa: ' + gh.scritture);
  }
  await pg.click('[data-tab=riepilogo]'); await stampa(pg, 'cliente');
  const cli = await pg.innerText('#print');
  assert.match(cli, /Cliente di prova/); assert.match(cli, /Impasto base/); assert.match(cli, /Totale/);
  assert.doesNotMatch(cli, /Ci costa|Margine|margine|food cost/i, 'costi interni nel preventivo del cliente!');
  if (await pg.locator('[data-act=print][data-t=cucina]').count()) { // dalla 0.2.0: foglio cucina + foglio conti
    await stampa(pg, 'cucina');
    const cuc = await pg.innerText('#print');
    assert.match(cuc, /Preparazioni[\s\S]*Impasto base[\s\S]*1 kg/); assert.match(cuc, /Allergie/);
    assert.doesNotMatch(cuc, /€|costo|margine|prezzo/i, 'prezzi o costi nel foglio della cucina!');
    await stampa(pg, 'gestione');
    assert.match(await pg.innerText('#print'), /Margine[\s\S]*Impasto base/);
    assert.equal(await pg.evaluate(() => window.__stampe), 3);
  } else {
    await stampa(pg, 'interno');
    assert.match(await pg.innerText('#print'), /Da preparare in cucina[\s\S]*Impasto base[\s\S]*1 kg/);
    assert.equal(await pg.evaluate(() => window.__stampe), 2);
  }
  assert.deepEqual(app.errori, []); await app.ctx.close();
});

test('Cucina già installata sullo stesso computer: i Preventivi restano separati', async () => {
  const app = await apriApp(browser, server.url); const pg = app.pagina; await githubFinto(pg);
  // banca dati della Cucina come la crea l'app Cucina (stesso sito)
  await pg.evaluate(async () => { await new Promise((res) => { const r = indexedDB.open('cucina-magiostra', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'); t.objectStore('kv').put({ v: 1, salt: 'AAAA', iter: 1000, box: { iv: 'x', ct: 'y' } }, 'vault'); t.oncomplete = () => { r.result.close(); res(); }; }; }); });
  await pg.reload(); await pg.waitForTimeout(400);
  const testo = await pg.innerText('#lockbox');
  assert.match(testo, /solo per i Preventivi/); assert.doesNotMatch(testo, /password della Cucina/i);
  // la banca dati della Cucina non viene toccata
  const kv = await pg.evaluate(() => new Promise((res) => { const r = indexedDB.open('cucina-magiostra'); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('vault'); q.onsuccess = () => { res(q.result.iter); r.result.close(); }; }; }));
  assert.equal(kv, 1000);
  assert.deepEqual(app.errori, []); await app.ctx.close();
});

test('cambio password dei Preventivi', async () => {
  const app = await apriApp(browser, server.url); const pg = app.pagina; await githubFinto(pg);
  await pg.fill('#pw1', 'passwordprova1'); await pg.fill('#pw2', 'passwordprova1'); await pg.fill('#tok', 'github_pat_' + 'x'.repeat(30));
  await pg.click('[data-act=setup]'); await pg.waitForSelector('#hdr:not(.hidden)', { timeout: 20000 });
  await pg.click('[data-act=pwchange]'); await pg.fill('#pwo', 'passwordprova1'); await pg.fill('#pwn1', 'nuovapassword2'); await pg.fill('#pwn2', 'nuovapassword2');
  await pg.click('[data-act=pwsave]'); await pg.waitForTimeout(1500);
  await pg.reload(); await pg.waitForTimeout(400); await pg.fill('#pw', 'passwordprova1'); await pg.click('[data-act=unlock]'); await pg.waitForTimeout(1200);
  assert.match(await pg.innerText('#lmsg'), /sbagliata/);
  await pg.fill('#pw', 'nuovapassword2'); await pg.click('[data-act=unlock]'); await pg.waitForSelector('#hdr:not(.hidden)', { timeout: 20000 });
  assert.deepEqual(app.errori, []); await app.ctx.close();
});

test('identità dell\'app separata da Cucina ed Etichette (Edge non deve confonderle)', async () => {
  const m = await leggiJSON('manifest.webmanifest');
  // "./" verrebbe letto come la radice del sito, la stessa identità della Cucina: le due app si sovrascrivono
  assert.equal(m.id, '/preventivi-magiostra/'); assert.equal(m.start_url, './'); assert.equal(m.scope, './');
  assert.match(m.name, /Preventivi/);
});

test('dalla 0.1.3: nessuna ora di preparazione predefinita (è già nel costo delle ricette)', async (t) => {
  const app = await apriApp(browser, server.url);
  const r = await app.pagina.evaluate(() => { PV = emptyPV(); return { v: APP_VERSION, hp: nuovo().staff.map((s) => s.hp) }; });
  await app.ctx.close();
  if (r.v.localeCompare('0.1.3', undefined, { numeric: true }) < 0) return t.skip('versione ' + r.v);
  assert.deepEqual(r.hp, ['0', '0']);
});

const da020 = async (pg, t) => { const v = await pg.evaluate(() => APP_VERSION); if (v.localeCompare('0.2.0', undefined, { numeric: true }) < 0) { t.skip('versione ' + v); return false; } return true; };
async function entra(app) { const pg = app.pagina; await githubFinto(pg);
  await pg.fill('#pw1', 'passwordprova1'); await pg.fill('#pw2', 'passwordprova1'); await pg.fill('#tok', 'github_pat_' + 'x'.repeat(30));
  await pg.click('[data-act=setup]'); await pg.waitForSelector('#hdr:not(.hidden)', { timeout: 20000 }); await pg.waitForTimeout(400); return pg; }

test('dalla 0.2.0: la ✕ toglie la riga giusta (piatti, bevande, tempi) anche con la data inserita', async (t) => {
  const app = await apriApp(browser, server.url); const pg = await entra(app);
  if (!(await da020(pg, t))) return app.ctx.close();
  await pg.click('[data-act=new] >> nth=0'); await pg.fill('[data-f=data]', '2027-01-15');
  // dalla 0.6.2 i preventivi nuovi non hanno passaggi: si aggiungono a mano
  if (!(await pg.evaluate(() => P.tempi.length))) { for (let k = 0; k < 3; k++) await pg.click('[data-act=addstep]'); await pg.evaluate(() => P.tempi.forEach((x, i) => { x.t = 'Passo ' + i; })); }
  const prima = await pg.evaluate(() => P.tempi.map((x) => x.t));
  await pg.click('[data-act=del][data-arr=tempi] >> nth=1'); await pg.waitForTimeout(150);
  assert.deepEqual(await pg.evaluate(() => P.tempi.map((x) => x.t)), prima.filter((_, i) => i !== 1));
  assert.equal(await pg.locator('[data-act=del][data-arr=tempi]').count(), prima.length - 1);
  await pg.click('[data-tab=menu]');
  for (let k = 0; k < 3; k++) await pg.click(`#res [data-act=add] >> nth=${k}`);
  const nomi = await pg.evaluate(() => P.piatti.map((x) => x.n));
  await pg.fill('[data-l="piatti.0.q"]', '150'); await pg.click('[data-act=del][data-arr=piatti] >> nth=1'); await pg.waitForTimeout(150);
  assert.deepEqual(await pg.evaluate(() => P.piatti.map((x) => x.n)), [nomi[0], nomi[2]]);
  assert.equal(await pg.locator('[data-act=del][data-arr=piatti]').count(), 2, 'la schermata non si è aggiornata');
  await pg.click('[data-act=bev] >> nth=0'); await pg.click('[data-act=bev] >> nth=1');
  await pg.click('[data-act=del][data-arr=bevande] >> nth=0'); await pg.waitForTimeout(150);
  assert.equal(await pg.locator('[data-act=del][data-arr=bevande]').count(), 1);
  assert.deepEqual(app.errori, []); await app.ctx.close();
});

test('dalla 0.2.0: ritiro in bottega e consegna', async (t) => {
  const app = await apriApp(browser, server.url); const pg = app.pagina;
  if (!(await da020(pg, t))) return app.ctx.close();
  const r = await pg.evaluate((d) => { S = sanitizeCuc(d); reindex(); PV = emptyPV();
    const p = nuovo(); p.km = '20'; p.viaggi = '1'; p.eurkm = '0.5';
    p.staff = [{ r: 'Cuoco', n: '1', hp: '2', he: '4', c: '18', p: '30' }];
    const si = calcPrev(p); p.presenti = 'ritiro'; const rit = calcPrev(p); p.presenti = 'consegna'; const con = calcPrev(p);
    return { si: [si.tr, si.pers.h], rit: [rit.tr, rit.pers.h], con: [con.tr, con.pers.h],
      vecchio: sanitizeP({ presenti: 'no' }).presenti, ora: sanitizeP({ oraConsegna: '18:30' }).oraConsegna, oraNo: sanitizeP({ oraConsegna: '<b>' }).oraConsegna,
      avviso: avvisi(Object.assign(nuovo(), { presenti: 'ritiro' }), calcPrev(nuovo())).map((x) => x[0]).join(' ') }; }, dati);
  assert.deepEqual(r.si, [20, 6]); assert.deepEqual(r.rit, [0, 2], 'ritiro: niente trasporto né ore all\'evento'); assert.deepEqual(r.con, [20, 2]);
  assert.equal(r.vecchio, 'consegna', 'i preventivi vecchi "solo consegna" restano consegna');
  assert.equal(r.ora, '18:30'); assert.equal(r.oraNo, '');
  assert.match(r.avviso, /ora di ritiro/);
  await app.ctx.close();
});

test('dalla 0.2.0: impostazioni di base usate dai preventivi nuovi e salvate online', async (t) => {
  const app = await apriApp(browser, server.url); const pg = app.pagina; const gh = await githubFinto(pg);
  await pg.fill('#pw1', 'passwordprova1'); await pg.fill('#pw2', 'passwordprova1'); await pg.fill('#tok', 'github_pat_' + 'x'.repeat(30));
  await pg.click('[data-act=setup]'); await pg.waitForSelector('#hdr:not(.hidden)', { timeout: 20000 }); await pg.waitForTimeout(400);
  if (!(await da020(pg, t))) return app.ctx.close();
  await pg.click('[data-tab=impostazioni]');
  await pg.fill('[data-s=costoOrario]', '21,5'); await pg.fill('[data-s=prezzoServizio]', '28');
  await pg.click('[data-act=sadd][data-arr=attrezzatura]'); await pg.fill('[data-sl="attrezzatura.12.n"]', 'Gazebo'); await pg.fill('[data-sl="attrezzatura.12.c"]', '10');
  await pg.click('[data-act=sdel][data-arr=bevande] >> nth=0');
  await pg.click('[data-tab=elenco]'); await pg.click('[data-act=new] >> nth=0');
  const p = await pg.evaluate(() => ({ c: P.staff.map((s) => s.c), pz: P.staff[1].p, b: IMP().bevande[0].n }));
  assert.deepEqual(p.c, ['21,5', '21,5']); assert.equal(p.pz, '28'); assert.notEqual(p.b, 'Acqua naturale/frizzante 1,5 l');
  await pg.click('[data-tab=servizio]'); await pg.click('[data-act=att] >> text=Gazebo');
  assert.equal(await pg.evaluate(() => P.attr[0].c), '10');
  await pg.waitForTimeout(2500);
  if (!(await pg.evaluate(() => PROVA))) { assert.equal(gh.prev.impostazioni.costoOrario, '21,5'); assert.equal(gh.prev.impostazioni.attrezzatura.at(-1).n, 'Gazebo'); }
  assert.deepEqual(app.errori, []); await app.ctx.close();
});

test('dalla 0.2.1: niente gruppi automatici nel menù, gruppi e ordine decisi a mano', async (t) => {
  const app = await apriApp(browser, server.url); const pg = await entra(app);
  const v = await pg.evaluate(() => APP_VERSION); if (v.localeCompare('0.2.1', undefined, { numeric: true }) < 0) { t.skip('versione ' + v); return app.ctx.close(); }
  await pg.addInitScript(() => { window.print = () => {}; });
  await pg.click('[data-act=new] >> nth=0'); await pg.fill('[data-f=cliente]', 'Prova gruppi'); await pg.click('[data-tab=menu]');
  for (let k = 0; k < 3; k++) await pg.click(`#res [data-act=add] >> nth=${k}`);
  const nomi = await pg.evaluate(() => P.piatti.map((x) => x.n));
  // senza gruppi: un solo elenco, nessun titolo automatico
  assert.deepEqual(await pg.evaluate(() => gruppiMenu(P).map((g) => [g[0], g[1].length])), [['', 3]]);
  await pg.click('[data-tab=riepilogo]'); await stampa(pg, 'cliente');
  assert.equal(await pg.locator('#print h3').count(), 0, 'titoli automatici nel menù del cliente');
  // sposto l'ultimo in cima e metto i gruppi a mano
  await pg.click('[data-tab=menu]'); await pg.click('[data-act=su] >> nth=2'); await pg.click('[data-act=su] >> nth=1');
  assert.deepEqual(await pg.evaluate(() => P.piatti.map((x) => x.n)), [nomi[2], nomi[0], nomi[1]]);
  await pg.fill('[data-l="piatti.1.g"]', 'Dolce'); await pg.fill('[data-l="piatti.0.g"]', 'Aperitivo'); await pg.fill('[data-l="piatti.2.g"]', 'Aperitivo');
  assert.deepEqual(await pg.evaluate(() => gruppiMenu(P).map((g) => [g[0], g[1].map((l) => l.n)])), [['Aperitivo', [nomi[2], nomi[1]]], ['Dolce', [nomi[0]]]]);
  await pg.click('[data-tab=riepilogo]'); await stampa(pg, 'cliente');
  assert.deepEqual(await pg.locator('#print h3').allInnerTexts(), ['Aperitivo', 'Dolce']);
  await pg.click('[data-tab=menu]'); await pg.click('[data-act=nogruppi]');
  assert.deepEqual(await pg.evaluate(() => P.piatti.map((x) => x.g)), ['', '', '']);
  assert.deepEqual(app.errori, []); await app.ctx.close();
});

test('dalla 0.2.2: anteprima modificabile, poi Stampa o Scarica PDF senza la finestra di stampa', async (t) => {
  const app = await apriApp(browser, server.url); const pg = await entra(app);
  const v = await pg.evaluate(() => APP_VERSION); if (v.localeCompare('0.2.2', undefined, { numeric: true }) < 0) { t.skip('versione ' + v); return app.ctx.close(); }
  await pg.evaluate(() => { window.print = () => { window.__stampe = (window.__stampe || 0) + 1; }; });
  await pg.click('[data-act=new] >> nth=0'); await pg.fill('[data-f=cliente]', 'Cliente PDF'); await pg.click('[data-tab=menu]');
  await pg.click('#res [data-act=add] >> nth=0'); await pg.click('[data-tab=riepilogo]');
  // correzione a mano nell'anteprima: va in stampa ma non cambia i dati
  await pg.click('[data-act=print][data-t=cliente]');
  assert.equal(await pg.getAttribute('#antfoglio', 'contenteditable'), 'true');
  await pg.evaluate(() => { const b = [...document.querySelectorAll('#antfoglio b')].find((x) => x.textContent === 'Cliente PDF'); b.textContent = 'Cliente Corretto'; });
  await pg.click('[data-act=antstampa]'); await pg.waitForTimeout(200);
  assert.match(await pg.innerText('#print'), /Cliente Corretto/); assert.equal(await pg.evaluate(() => P.cliente), 'Cliente PDF');
  assert.equal(await pg.evaluate(() => window.__stampe), 1);
  await pg.click('[data-act=antrifai]'); assert.match(await pg.innerText('#antfoglio'), /Cliente PDF/);
  await pg.click('[data-act=antchiudi]');
  for (const [tipo, nome] of [['cliente', 'Preventivo'], ['cucina', 'Cucina'], ['gestione', 'Conti']]) {
    await pg.click(`[data-act=print][data-t=${tipo}]`);
    const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 30000 }), pg.click('[data-act=antpdf]')]);
    assert.match(dl.suggestedFilename(), new RegExp(`^${nome} \\d{4}-\\d{3} Cliente PDF\\.pdf$`));
    const buf = await (await import('node:fs/promises')).readFile(await dl.path());
    assert.equal(buf.subarray(0, 4).toString(), '%PDF'); assert.ok(buf.length > 20000, 'PDF troppo piccolo: ' + buf.length);
    await pg.click('[data-act=antchiudi]');
  }
  assert.equal(await pg.evaluate(() => window.__stampe), 1, 'il PDF non deve aprire la finestra di stampa');
  assert.deepEqual(app.errori, []); await app.ctx.close();
});

test('dalla 0.2.3: i nomi dei piatti seguono la Cucina (non nei preventivi fatti o persi, mai quelli scritti a mano)', async (t) => {
  const app = await apriApp(browser, server.url); const pg = app.pagina;
  const v = await pg.evaluate(() => APP_VERSION); if (v.localeCompare('0.2.3', undefined, { numeric: true }) < 0) { t.skip('versione ' + v); return app.ctx.close(); }
  const r = await pg.evaluate((d) => {
    const riga = (x) => Object.assign({ c: 'Gastronomia', g: '', u: 'etto', p: '1.8', q: '100', rid: '', aid: '', cu: '', src: '' }, x);
    PV = emptyPV();
    PV.preventivi = [sanitizeP({ id: 'pv-a', stato: 'bozza', piatti: [
        riga({ n: 'Impasto base (Laura)', rid: 'r-base' }),             // preventivo vecchio senza src: si riconosce dal nome
        riga({ n: 'Nome vecchio', rid: 'r-base', src: 'r:r-base' }),     // già collegato
        riga({ n: 'Piatto scritto a mano', rid: 'r-base' }) ] }),        // a mano, con il costo preso da una ricetta: non si tocca
      sanitizeP({ id: 'pv-b', stato: 'fatto', piatti: [riga({ n: 'Nome vecchio', rid: 'r-base', src: 'r:r-base' })] })];
    S = sanitizeCuc(d); reindex();
    return { a: PV.preventivi[0].piatti.map((l) => [l.n, l.src]), b: PV.preventivi[1].piatti[0].n, nuova: lineaDa(CAT.find((x) => x.rid === 'r-base'), nuovo()).src };
  }, dati);
  assert.deepEqual(r.a, [['Impasto base', 'r:r-base'], ['Impasto base', 'r:r-base'], ['Piatto scritto a mano', '']]);
  assert.equal(r.b, 'Nome vecchio', 'un preventivo fatto non deve cambiare');
  assert.equal(r.nuova, 'r:r-base');
  assert.deepEqual(app.errori, []); await app.ctx.close();
});

test('dalla 0.3.0: allergeni dei piatti e scheda ingredienti e allergeni', async (t) => {
  const app = await apriApp(browser, server.url); const pg = app.pagina;
  const v = await pg.evaluate(() => APP_VERSION); if (v.localeCompare('0.3.0', undefined, { numeric: true }) < 0) { t.skip('versione ' + v); return app.ctx.close(); }
  const r = await pg.evaluate((d) => {
    const c = JSON.parse(JSON.stringify(d));
    c.parametri.allergeniLab = ['glutine', 'sesamo', 'veleno'];
    const base = c.ricette.find((x) => x.id === 'r-base'); base.allergeniK = ['glutine', 'soia']; base.allergeniOk = 1; base.allergeni = 'dalla farina';
    S = sanitizeCuc(c); reindex();
    const riga = (x) => Object.assign({ c: 'Gastronomia', g: '', u: 'etto', p: '1.8', q: '100', rid: '', aid: '', cu: '', src: '' }, x);
    P = sanitizeP({ id: 'pv-al', cliente: 'Prova allergeni', allergie: '1 celiaco', piatti: [
      riga({ n: 'Impasto base', rid: 'r-base', src: 'r:r-base' }),           // confermato nella Cucina
      riga({ n: 'Ricetta con base', src: 'r:r-composta' }),                   // ricetta non confermata
      riga({ n: 'Olive a mano', al: ['sedano', 'sedano', 'boh'], alOk: true, ingr: 'olive, sedano' }), // segnato a mano
      riga({ n: 'Torta misteriosa' })] });                                    // niente
    PV = emptyPV(); PV.preventivi = [P];
    const st = P.piatti.map((l) => [alDi(l).stato, alDi(l).k]);
    // anche segnato a mano, un piatto con ricetta confermata segue la Cucina
    P.piatti[0].al = ['latte']; P.piatti[0].alOk = true; const segue = alDi(P.piatti[0]).k;
    sceltaStampa('allergeni');
    const h = document.querySelector('#antfoglio')?.innerHTML || ''; chiudiAnteprima();
    sceltaStampa('cartellini'); const fc = document.querySelector('#antfoglio'); const cart = { n: fc.querySelectorAll('.cart').length, dv: fc.querySelectorAll('.cart.dv').length, euro: fc.innerHTML.includes('€'), testo: fc.innerText }; chiudiAnteprima();
    return { st, segue, lab: labK(), ingr: alDi(P.piatti[1]).ingr, avv: avvisi(P, calcPrev(P)).some((w) => /allergeni da verificare/.test(w[0])),
      nVer: nAlVerifica(P), h, euro: h.includes('€'), cart };
  }, dati);
  assert.deepEqual(r.st, [['cucina', ['glutine', 'soia']], ['verifica', []], ['mano', ['sedano']], ['verifica', []]]);
  assert.deepEqual(r.segue, ['glutine', 'soia']);
  assert.deepEqual(r.lab, ['glutine', 'sesamo']);
  assert.match(r.ingr, /^impasto base \(/, 'la base esce con i suoi ingredienti tra parentesi');
  assert.ok(r.avv); assert.equal(r.nVer, 2);
  assert.match(r.h, /DA VERIFICARE/); assert.match(r.h, /Semi di sesamo/i); assert.match(r.h, /1 celiaco/); assert.match(r.h, /dalla farina/);
  assert.equal(r.euro, false, 'nessun prezzo nella scheda allergeni');
  assert.equal(r.cart.n, 4, 'un cartellino per piatto'); assert.equal(r.cart.dv, 2); assert.equal(r.cart.euro, false, 'nessun prezzo nei cartellini');
  assert.match(r.cart.testo, /Olive a mano/); assert.match(r.cart.testo, /Glutine, Soia/);
  if (v.localeCompare('0.3.1', undefined, { numeric: true }) >= 0) {
    // dalla 0.3.1 (Giovanni 16/12): cartellini solo nome + allergeni; scheda nel formato SICIM con gli allergeni in MAIUSCOLO GRASSETTO
    assert.doesNotMatch(r.cart.testo, /olive, sedano/i, 'niente ingredienti nei cartellini');
    assert.match(r.h, /<b>SEDANO<\/b>/); assert.match(r.h, /Allergeni: GLUTINE · SOIA/); assert.match(r.h, /SESAMO/);
    const ev = await pg.evaluate(() => alEvid('farina 0, latte di soia, noce moscata, burro di karité, vino bianco. Può contenere tracce di soia e noci.'));
    assert.equal(ev, '<b>FARINA 0</b>, latte di <b>SOIA</b>, noce moscata, burro di karité, <b>VINO BIANCO</b>. Può contenere tracce di soia e noci.');
  }
  assert.deepEqual(app.errori, []); await app.ctx.close();
});

test('dalla 0.6.0: menù da tavola A5 su fondo beige, 2 per foglio, niente prezzi', async (t) => {
  const app = await apriApp(browser, server.url); const pg = app.pagina;
  const v = await pg.evaluate(() => APP_VERSION); if (v.localeCompare('0.6.0', undefined, { numeric: true }) < 0) { t.skip('versione ' + v); return app.ctx.close(); }
  const r = await pg.evaluate(() => {
    const riga = (x) => Object.assign({ c: 'Gastronomia', g: '', u: 'etto', p: '1.8', q: '100', rid: '', aid: '', cu: '', src: '' }, x);
    P = sanitizeP({ id: 'pv-tav', cliente: 'Famiglia Rossi', data: '2026-12-24', piatti: [riga({ n: 'Crostini al cavolo nero', g: 'Antipasti' }), riga({ n: 'Lasagna di zucca', g: 'Primi' }), riga({ n: 'Panettone vegano', g: 'Dolci' })],
      bevande: [{ n: 'Vino rosso biologico', q: '6', cu: '', pu: '' }] });
    PV = emptyPV(); PV.preventivi = [P];
    sceltaStampa('tavola'); const f = document.querySelector('#antfoglio');
    const tav = f.querySelector('.tav'), cs = getComputedStyle(tav), rc = tav.getBoundingClientRect(), pag = f.querySelector('.tav-pag').getBoundingClientRect();
    const out = { n: f.querySelectorAll('.tav').length, pag: f.querySelectorAll('.tav-pag').length, fondo: cs.backgroundColor, euro: f.innerHTML.includes('€'), testo: f.innerText,
      mm: [rc.width, rc.height, pag.width, pag.height].map((x) => Math.round(x / (96 / 25.4))), largo: f.classList.contains('tav') };
    chiudiAnteprima(); return out;
  });
  assert.equal(r.pag, 1); assert.equal(r.n, 2, 'due menù A5 per foglio');
  assert.equal(r.fondo, 'rgb(244, 240, 233)', 'fondo beige #F4F0E9');
  assert.deepEqual(r.mm, [136, 196, 297, 210]); assert.ok(r.largo);
  assert.equal(r.euro, false, 'nessun prezzo nel menù da tavola');
  assert.match(r.testo, /Lasagna di zucca/); assert.match(r.testo, /PRIM[OI]/i); assert.match(r.testo, /Vino rosso biologico/); assert.match(r.testo, /24 dicembre 2026/i);
  assert.doesNotMatch(r.testo, /Famiglia Rossi/, 'il nome del cliente non va sul menù dei commensali');
  if (v.localeCompare('0.6.1', undefined, { numeric: true }) >= 0) {
    // dalla 0.6.1 (Giovanni 19/12): portate al singolare con un piatto, al plurale con più piatti; "Bevande"
    const p = await pg.evaluate(() => [nomePortata('Antipasti', 1), nomePortata('antipasto', 3), nomePortata('Primi', 1), nomePortata('Secondo', 2), nomePortata('Dolci', 1), nomePortata('Dolce', 2), nomePortata('Aperitivo', 1)]);
    assert.deepEqual(p, ['Antipasto', 'Antipasti', 'Primo', 'Secondi', 'Dolce', 'Dolci', 'Aperitivo']);
    assert.match(r.testo, /ANTIPASTO\n/i); assert.match(r.testo, /BEVANDA\n/i);
  }
  if (v.localeCompare('0.6.2', undefined, { numeric: true }) >= 0) {
    // dalla 0.6.2 (Giovanni 19/12): portate automatiche per i piatti senza gruppo, in ordine classico; il gruppo scritto a mano vince
    const q = await pg.evaluate(() => {
      const riga = (n, g = '', c = 'Gastronomia') => ({ n, g, c, u: 'porz', p: '1', q: '1' });
      P = sanitizeP({ id: 'pv-port', piatti: [riga('Vegan kebab'), riga("Olive di tofu all'ascolana"), riga('Fiori di rapa rossa e crema di anacardi'), riga('Torta salata zucca, gorgonzola e cotognata'),
        riga('Dhal di cavolfiore e lenticchie rosse'), riga('Sedano rapa tonnato'), riga('Panettone vegano'), riga('Zabaione vegano'), riga('Lasagna di zucca'), riga('Strana cosa', '', 'Dolci'), riga('Kebab', 'Antipasti')] });
      const t = portateTavola(P).map(([g, ls]) => [nomePortata(g, ls.length), ls.map((l) => l.n)]);
      const nuovoT = nuovo().tempi.length;
      return { t, nuovoT };
    });
    assert.deepEqual(q.t, [['Antipasti', ["Olive di tofu all'ascolana", 'Fiori di rapa rossa e crema di anacardi', 'Torta salata zucca, gorgonzola e cotognata', 'Sedano rapa tonnato', 'Kebab']],
      ['Primo', ['Lasagna di zucca']], ['Secondi', ['Vegan kebab', 'Dhal di cavolfiore e lenticchie rosse']], ['Dolci', ['Panettone vegano', 'Zabaione vegano', 'Strana cosa']]]);
    assert.equal(q.nuovoT, 0, 'preventivi nuovi senza passaggi nelle tempistiche');
  }
  assert.deepEqual(app.errori, []); await app.ctx.close();
});

test('dalla 0.6.4: date vere delle modifiche e allergeni entrati dopo la conferma', async (t) => {
  const app = await apriApp(browser, server.url); const pg = app.pagina;
  const v = await pg.evaluate(() => APP_VERSION); if (v.localeCompare('0.6.4', undefined, { numeric: true }) < 0) { t.skip('versione ' + v); return app.ctx.close(); }
  const r = await pg.evaluate((d) => {
    const T = 1798000000000, a = sanitizePV({ preventivi: [{ id: 'pv-1', cliente: 'vecchio', updatedAt: T, creato: T }] }), b = sanitizePV({ preventivi: [{ id: 'pv-1', cliente: 'nuovo', updatedAt: T + 1 }] });
    const c = JSON.parse(JSON.stringify(d)), base = c.ricette.find((x) => x.id === 'r-base'); base.allergeniK = ['glutine']; base.allergeniOk = 1;
    const prova = () => { S = sanitizeCuc(c); reindex(); const x = alDi({ n: 'x', src: 'r:r-base', al: [] }); return [x.stato, x.nuovi || []]; };
    const uno = prova(); base.righe.push({ ing: null, ric: null, nome: 'Sedano', dose: 1 }); const due = prova(); base.allergeniNo = ['sedano']; const tre = prova();
    return { ts: a.preventivi[0].updatedAt, cr: a.preventivi[0].creato, v1: mergePV(a, b).preventivi[0].cliente, v2: mergePV(b, a).preventivi[0].cliente, uno, due, tre };
  }, dati);
  assert.equal(r.ts, 1798000000000); assert.equal(r.cr, 1798000000000); assert.equal(r.v1, 'nuovo'); assert.equal(r.v2, 'nuovo', 'la versione vecchia online ha vinto');
  assert.deepEqual([r.uno, r.due, r.tre], [['cucina', []], ['verifica', ['sedano']], ['cucina', []]]);
  assert.deepEqual(app.errori, []); await app.ctx.close();
});

test('versione coerente', async () => {
  const v = (await leggiJSON((PERCORSO.includes('prova') ? 'prova/' : '') + 'version.json')).version;
  const app = await apriApp(browser, server.url); assert.equal(await app.pagina.evaluate(() => APP_VERSION), v); await app.ctx.close();
});

test('prova: si apre con l\'accesso dei Preventivi veri, senza chiave né password (dalla 0.3.0)', async () => {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await ctx.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  const vera = await ctx.newPage(); await vera.goto(server.url + '/index.html');
  await vera.evaluate(async () => {
    const salt = crypto.getRandomValues(new Uint8Array(16)); const k = await deriveKey('password-di-prova', salt, 1000);
    await kvSet('vault', { v: 1, salt: b64(salt), iter: 1000, box: await seal(k, { token: 'github_pat_vero', repo: 'utente/archivio', nome: 'Mac' }) });
    await kvSet('ricorda', { key: k, scade: Date.now() + 864e5 });
  });
  const prima = await vera.evaluate(async () => JSON.stringify([await kvGet('vault'), (await kvGet('ricorda')).scade]));
  const prova = await ctx.newPage(); await prova.goto(server.url + '/prova/index.html'); await prova.waitForTimeout(800);
  const r = await prova.evaluate(async () => ({ aperta: document.getElementById('lock').classList.contains('hidden'), token: CFG && CFG.token, vaultProva: await kvGet('vault'),
    dbs: (await indexedDB.databases()).map((d) => d.name) }));
  assert.equal(r.aperta, true, 'la prova chiede ancora la password');
  assert.equal(r.token, 'github_pat_vero');
  assert.equal(r.vaultProva, undefined);
  assert.ok(!r.dbs.includes('cucina-magiostra'), 'mai aprire la banca dati della Cucina');
  assert.equal(await vera.evaluate(async () => JSON.stringify([await kvGet('vault'), (await kvGet('ricorda')).scade])), prima);
  await ctx.close();
});

test('dalla 0.5.0: piatti "in tutto" (es. 2 panettoni) e "a ospite" per una parte degli ospiti', async (t) => {
  const app = await apriApp(browser, server.url); const pg = await entra(app);
  const v = await pg.evaluate(() => APP_VERSION); if (v.localeCompare('0.5.0', undefined, { numeric: true }) < 0) { t.skip('versione ' + v); return app.ctx.close(); }
  // conti: 40 ospiti + 4 bambini (= 42 porzioni). Panettone 2 pz in tutto a 30 €; dolce 1 porz. a ospite solo per 10 persone a 5 €;
  // farinata 100 g a ospite per tutti a 2 €/etto; vecchie righe senza m/pers valgono "a ospite per tutti"
  const r = await pg.evaluate(() => { const p = nuovo(); p.ospiti = '40'; p.bambini = '4'; p.piatti = [
    { n: 'Panettone', c: 'Dolci', u: 'pz', p: '30', q: '2', m: 'tot', pers: '' },
    { n: 'Dolce', c: 'Dolci', u: 'porz', p: '5', q: '1', m: '', pers: '10' },
    { n: 'Farinata', c: 'Gastronomia', u: 'etto', p: '2', q: '100', rid: '', aid: '', cu: '' },
    { n: 'Torta salata', c: 'Gastronomia', u: 'etto', p: '2', q: '500', m: 'tot' }].map((l) => sanitizeP({ piatti: [l] }).piatti[0]);
    const x = calcPrev(p); return { lordo: x.pi.map((y) => y.lordo), prod: p.piatti.map((l, i) => prodTxt(l, x.pi[i])), m: p.piatti.map((l) => l.m), gOsp: x.gOsp }; });
  assert.deepEqual(r.m, ['tot', '', '', 'tot']);
  vicino(r.lordo[0], 60, 'panettone 2 × 30'); vicino(r.lordo[1], 50, 'dolce 10 persone × 5'); vicino(r.lordo[2], 42 * 2, 'farinata 42 etti × 2'); vicino(r.lordo[3], 10, 'torta 500 g in tutto = 5 etti × 2');
  assert.deepEqual(r.prod, ['2 pz', '10 porz.', '4,2 kg', '0,5 kg']);
  assert.equal(r.gOsp, Math.round(4700 / 42));
  // schermata: passo da "a ospite" a "in tutto" e la quantità totale resta la stessa; cambio unità
  await pg.click('[data-act=new] >> nth=0'); await pg.fill('[data-f=ospiti]', '20'); await pg.click('[data-tab=menu]');
  await pg.click('[data-act=custom]'); await pg.fill('[data-l="piatti.0.p"]', '30');
  await pg.selectOption('[data-l="piatti.0.u"]', 'pz'); await pg.waitForTimeout(100);
  assert.equal(await pg.evaluate(() => P.piatti[0].u), 'pz');
  await pg.fill('[data-l="piatti.0.pers"]', '10'); await pg.locator('[data-l="piatti.0.pers"]').blur(); await pg.waitForTimeout(100);
  assert.equal(await pg.evaluate(() => calcPrev(P).pi[0].lordo), 300);
  await pg.selectOption('[data-l="piatti.0.m"]', 'tot'); await pg.waitForTimeout(100);
  assert.deepEqual(await pg.evaluate(() => [P.piatti[0].m, P.piatti[0].q, calcPrev(P).pi[0].lordo]), ['tot', '10', 300]);
  assert.equal(await pg.locator('[data-l="piatti.0.pers"]').count(), 0, 'con "in tutto" non serve il numero di persone');
  await pg.fill('[data-l="piatti.0.q"]', '2'); await pg.waitForTimeout(100);
  assert.equal(await pg.evaluate(() => calcPrev(P).tot > 0 && calcPrev(P).pi[0].lordo), 60);
  await pg.selectOption('[data-l="piatti.0.m"]', ''); await pg.waitForTimeout(100);
  assert.deepEqual(await pg.evaluate(() => [P.piatti[0].m, P.piatti[0].q]), ['', '0.2']);
  // "Riapplica porzioni standard" non tocca i piatti in tutto
  await pg.selectOption('[data-l="piatti.0.m"]', 'tot'); await pg.click('[data-act=std]'); await pg.waitForTimeout(100);
  assert.equal(await pg.evaluate(() => P.piatti[0].q), '2');
  assert.deepEqual(app.errori, []); await app.ctx.close();
});
