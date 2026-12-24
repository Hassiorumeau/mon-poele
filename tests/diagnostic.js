// Auto-diagnostic : simule chaque panne avec un vrai serveur MQTT local et un faux module, et vérifie la conclusion affichée.
// SEUL="heure|sonde" ne lance que ces cas. SHOTS=<dossier> enregistre les écrans.
// Usage : npm i aedes ws (dans un dossier à part), puis NODE_PATH=<ce dossier>/node_modules node tests/diagnostic.js <url de l'appli>
const { execSync } = require('child_process'), http = require('http'), { WebSocketServer, createWebSocketStream } = require('ws'), aedes = require('aedes');
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const URL0 = process.argv[2], errs = [], two = (n) => String(n).padStart(2, '0');
const stamp = (t) => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:00`; };

// Serveur + faux module. o : connected, mute, noStove, status, gap (min), room, rssi, ignErr, auth, topic
async function bench(o) {
  const b = aedes({ authenticate: (c, u, p, cb) => (o.auth ? cb(Object.assign(new Error('non'), { returnCode: 5 }), false) : cb(null, true)), authorizeSubscribe: (c, s, cb) => cb(null, o.topic ? null : s) });
  const srv = http.createServer(), wss = new WebSocketServer({ server: srv }), socks = new Set(), sent = [];
  wss.on('connection', (ws, req) => { socks.add(ws); b.handle(createWebSocketStream(ws), req); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const pub = (t, p, retain = false) => b.publish({ topic: 'WpalaControl/' + t, payload: typeof p === 'string' ? p : JSON.stringify(p), qos: 0, retain }, () => {});
  if (o.connected !== null) pub('connected', o.connected ?? '2', true);
  pub('WiFi', { rssi: o.rssi ?? -60 }, true);
  const all = () => ({ STATUS: o.status ?? 6, LSTATUS: o.status ?? 6, FSTATUS: 0, SETP: 21, PWR: 3, F2L: 3, T1: o.room ?? 20.4, T3: 150, BECO: 0 });
  b.on('publish', (p) => {
    if (p.topic !== 'WpalaControl/cmd' || o.mute) return;
    const c = p.payload.toString(); sent.push(c);
    const ok = (d) => pub('result', { INFO: { CMD: c, RSP: 'OK' }, SUCCESS: true, DATA: d }), k = c.split(' ').slice(0, 2).join(' ');
    if (o.noStove && k !== 'WPC ALLS') return pub('result', { INFO: { CMD: c, RSP: 'TIMEOUT', MSG: 'Stove communication failed' }, SUCCESS: false, DATA: { NODATA: true } });
    if (k === 'GET STDT') return ok({ SN: 'LT' + '1234'.repeat(3), WSSID: 'Box-Dupont', WMAC: '84:F3:EB:01:02:03', WADR: '10.0.' + '0.12', LABEL: 'chez-dupont', WPWR: '-60 dBm', STOVETYPE: 1, MAINTPROBE: 0, FAN2TYPE: 2, FAN2MODE: 2, SPLMIN: 7, UICONFIG: 1, MOD: 5, VER: 13 });
    if (k === 'GET ALLS') return ok(all());
    if (k === 'GET STAT') return ok({ STATUS: o.status ?? 6, LSTATUS: 6, FSTATUS: 0 });
    if (k === 'GET CNTR') return ok({ IGN: 40, IGNERRORS: o.ignErr ?? 1, OVERTMPERRORS: 0 });
    if (k === 'GET TIME') return ok({ STOVE_DATETIME: stamp(Date.now() - (o.gap ?? 0) * 60000) });
    if (k === 'SET TIME') { o.gap = 0; return ok({ STOVE_DATETIME: stamp(Date.now()) }); }
    if (k === 'CMD OFF') { o.status = 0; return ok({ STATUS: 0 }); }
    return pub('result', { INFO: { CMD: c, MSG: 'Unknown command' }, SUCCESS: false, DATA: { NODATA: true } });
  });
  const stop = () => { socks.forEach((s) => s.terminate()); srv.close(); };
  return { o, url: 'ws://127.0.0.1:' + srv.address().port, stop, sent, end: () => { stop(); b.close(); } };
}

(async () => {
  const br = await pw.chromium.launch();
  const ok = (n, c, t) => { console.log(`  ${c ? 'ok' : 'ERREUR'} : ${n} — ${t}`); if (!c) errs.push(n + ' — ' + t); };
  async function run(name, o, want, more = {}) {
    if (process.env.SEUL && !new RegExp(process.env.SEUL).test(name)) return;
    const B = await bench(o), cx = await br.newContext({ viewport: { width: more.w || 360, height: 740 }, colorScheme: more.w ? 'dark' : 'light' }), p = await cx.newPage();
    p.on('pageerror', (e) => errs.push(name + ' : ' + e.message));
    await cx.route(/githubusercontent|gstatic/, (r) => (more.noNet ? r.abort() : r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' })));
    await p.addInitScript(([url, j]) => {
      if (localStorage.getItem('monpoele.cfg')) return;
      localStorage.setItem('monpoele.cfg', JSON.stringify({ mode: 'mqtt', url, user: '', pass: 'x', base: 'WpalaControl' }));
      localStorage.setItem('monpoele.bilan', '1'); localStorage.setItem('monpoele.vu', '99999'); // bilan et nouveautés ont leurs propres essais, plus bas
      localStorage.setItem('monpoele.aide', JSON.stringify({ name: 'Test', phone: '0000000000' }));
      if (j) localStorage.setItem('monpoele.journal', JSON.stringify({ scope: url + '|WpalaControl', ev: [], cnt: [{ t: Date.now() - 36e5 * 9, u: Date.now() - 36e5 * 3, i: 1, o: 0 }], boot: 0 }));
    }, [B.url, !!more.journal]);
    if (more.before) B.stop();
    await p.goto(URL0 + 'index.html');
    if (more.splash) { await p.waitForSelector('#splashDiag', { state: 'visible', timeout: 36000 }); await p.click('#splashDiag'); }
    else {
      await p.waitForTimeout(2500); if (more.then) more.then(B);
      if (more.offline) { B.stop(); await cx.setOffline(true); await p.waitForTimeout(300); }
      if (await p.isVisible('#splash')) await p.evaluate(() => openDiag()); else { await p.click('.tabbtn[data-tab="help"]'); await p.click('#diagBtn'); }
    }
    const done = () => p.waitForFunction(() => !DIAG.busy, null, { timeout: 50000 }), t0 = Date.now(), n0 = B.sent.length;
    await p.waitForTimeout(100); await done();
    const got = await p.textContent('#diagHead');
    ok(name, await p.isVisible('#diagCall'), 'appel à l\'aide proposé');
    if (o.status === 253) { await p.click('#diagClose'); await p.click('#alarmDiag'); await p.waitForTimeout(200); ok(name, !(await p.isVisible('#diagCall')), 'bandeau : diagnostic d\'abord'); await done(); }
    ok(name, want.every((w) => got.includes(w)), `${got.slice(0, 95).trim()} (${Math.round((Date.now() - t0) / 1000)} s)`);
    ok(name, !B.sent.slice(n0).some((c) => /^(SET|CMD)/.test(c)), 'le contrôle ne modifie rien');
    ok(name, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('#diagSheet .sheet').scrollWidth <= document.querySelector('#diagSheet .sheet').clientWidth), 'rien ne dépasse');
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/d-${name.replace(/\W+/g, '_')}.png` });
    if (more.act) {
      await p.click(`[data-diag="${more.act}"]`); await p.waitForSelector('#confirm:not(.hidden)'); await p.click('#confirmNo'); await p.waitForTimeout(400);
      ok(name, !B.sent.slice(n0).some((c) => /^(SET|CMD)/.test(c)), 'répondre Non n\'envoie rien');
      await p.waitForTimeout(300); await done();
      await p.click(`[data-diag="${more.act}"]`); await p.waitForSelector('#confirm:not(.hidden)'); await p.click('#confirmYes'); await p.waitForTimeout(3600); await done();
      ok(name, (await p.textContent('#diagHead')).includes('Tout fonctionne'), 'corrigé puis recontrôlé');
    }
    if (more.sms) {
      await p.click('#diagCall'); await p.waitForTimeout(500);
      const m = await p.textContent('#helpSheetMsg'); ok(name, /DIAGNOSTIC \d\d:\d\d/.test(m) && m.includes(want[0].slice(0, 12)), 'résultat dans le SMS');
      ok(name, await p.evaluate(() => monpoeleBack() && document.getElementById('helpSheet').classList.contains('hidden')), 'bouton retour');
    }
    await cx.close(); B.end();
  }
  // Premier lancement : le bilan s'ouvre seul, ne contient rien de privé, ne modifie rien et ne revient pas
  async function bilan(name, o, want, fail) {
    if (process.env.SEUL && !new RegExp(process.env.SEUL).test(name)) return;
    const B = await bench(o), cx = await br.newContext({ viewport: { width: fail ? 320 : 390, height: 844 }, colorScheme: fail ? 'dark' : 'light' }), p = await cx.newPage(), T = 'Zz9' + 'x'.repeat(61);
    p.on('pageerror', (e) => errs.push(name + ' : ' + e.message));
    await cx.route(/githubusercontent|gstatic/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
    await p.addInitScript(() => { localStorage.setItem('monpoele.aide', JSON.stringify({ name: 'Zebulon', phone: '06' + '7'.repeat(8) })); window.MonPoeleAndroid = { version: () => 'test', updateInfo: () => '{"build":1,"name":"t","state":"ok"}', storeAll: () => '{}', storeSet() {}, storeRemove() {}, bootOk() {}, copy: (t) => { window.__copie = t; }, share: (t) => { window.__part = t; } }; });
    await p.goto(URL0 + 'index.html'); await p.fill('#s_url', B.url); await p.fill('#s_user', T); await p.click('#s_save');
    if (await p.isVisible('#confirm')) await p.click('#confirmYes');
    await p.waitForSelector('#bilanSheet:not(.hidden)', { timeout: 45000 }); ok(name, true, 'le bilan s\'ouvre tout seul');
    await p.waitForFunction(() => !BILAN.busy && BILAN.sms, null, { timeout: 60000 });
    const sms = await p.evaluate(() => BILAN.sms), full = await p.evaluate(() => BILAN.full);
    if (process.env.SHOTS) { await p.screenshot({ path: `${process.env.SHOTS}/b-${fail ? 'ko' : 'ok'}.png` }); require('fs').writeFileSync(`${process.env.SHOTS}/b-${fail ? 'ko' : 'ok'}.txt`, sms + '\n\n=======\n' + full); }
    for (const w of want) ok(name, sms.includes(w) && full.includes(w), 'contient « ' + w + ' »');
    for (const x of [T, 'Zebulon', '7'.repeat(8), 'LT1234', 'Dupont', 'dupont', '84:F3', '10.0.' + '0.12']) ok(name, !sms.includes(x) && !full.includes(x), 'ne contient pas ' + x.slice(0, 10));
    ok(name, sms.length < 2300, `longueur du SMS : ${sms.length} caractères, ${await p.evaluate(() => smsParts(BILAN.sms))} parties`);
    ok(name, !B.sent.some((c) => /^(SET|CMD|WPC (TM|CH|CJ)WR)/.test(c)), 'ne modifie rien');
    ok(name, await p.evaluate(() => { const s = document.querySelector('#bilanSheet .sheet'); return s.scrollWidth <= s.clientWidth; }), 'rien ne dépasse');
    await p.evaluate(() => document.addEventListener('click', (e) => { const a = e.target.closest('#bilanSms'); if (a) { window.__sms = e.defaultPrevented ? '' : a.href; e.preventDefault(); } }));
    await p.click('#bilanSms'); ok(name, (await p.evaluate(() => window.__sms)) === '', 'sans numéro : pas de SMS');
    await p.fill('#bilanPhone', '06 ' + '00 '.repeat(4)); await p.click('#bilanSms');
    ok(name, decodeURIComponent(await p.evaluate(() => window.__sms)) === 'sms:06' + '0'.repeat(8) + '?body=' + sms, 'SMS préparé pour ce numéro');
    await p.click('#bilanCopy'); await p.click('#bilanShare'); ok(name, await p.evaluate(() => window.__copie === BILAN.full && window.__part === BILAN.full), 'copier et partager');
    ok(name, await p.evaluate(() => monpoeleBack() && document.getElementById('bilanSheet').classList.contains('hidden')), 'bouton retour');
    if (fail) { ok(name, await p.isVisible('#splashBilan'), 'relance possible depuis l\'écran d\'échec'); await p.waitForTimeout(2500); ok(name, !(await p.isVisible('#bilanSheet')), 'ne revient pas tout seul'); }
    else {
      await p.reload(); await p.waitForSelector('#splash.hidden', { state: 'attached', timeout: 20000 }); await p.waitForTimeout(6000); ok(name, !(await p.isVisible('#bilanSheet')), 'ne revient pas au lancement suivant'); ok(name, !(await p.isVisible('#newsSheet')), 'première installation : pas de fenêtre Nouveautés');
      await p.click('.tabbtn[data-tab="adv"]'); await p.click('#advUnlock'); await p.click('#confirmYes'); await p.click('#bilanBtn'); ok(name, await p.isVisible('#bilanSheet'), 'relance depuis les réglages avancés');
    }
    await cx.close(); B.end();
  }
  // Nouveautés : une seule fois après une mise à jour, après le bilan, jamais pendant une alarme
  async function news() {
    const name = 'nouveautés'; if (process.env.SEUL && !new RegExp(process.env.SEUL).test(name)) return;
    const o = { status: 253 }, B = await bench(o), cx = await br.newContext({ viewport: { width: 320, height: 640 } }), p = await cx.newPage(), vis = () => p.isVisible('#newsSheet');
    p.on('pageerror', (e) => errs.push(name + ' : ' + e.message));
    await cx.route(/githubusercontent|gstatic/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
    await p.addInitScript((url) => { if (!localStorage.getItem('monpoele.cfg')) localStorage.setItem('monpoele.cfg', JSON.stringify({ mode: 'mqtt', url, user: '', pass: 'x', base: 'WpalaControl' })); }, B.url);
    await p.goto(URL0 + 'index.html'); await p.waitForSelector('#bilanSheet:not(.hidden)', { timeout: 20000 }); ok(name, !(await vis()), 'le bilan passe d\'abord');
    await p.waitForFunction(() => !BILAN.busy, null, { timeout: 40000 }); await p.click('#bilanClose'); await p.waitForTimeout(3000); ok(name, !(await vis()), 'pas pendant une alarme');
    o.status = 6; await p.waitForSelector('#newsSheet:not(.hidden)', { timeout: 20000 }); const n = await p.locator('#newsList li').count(); ok(name, n >= 1 && n <= 4, `${n} phrases`);
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/n.png' });
    await p.click('#newsClose'); ok(name, !(await vis()), 'se ferme'); await p.reload(); await p.waitForSelector('#splash.hidden', { state: 'attached', timeout: 20000 }); await p.waitForTimeout(4000); ok(name, !(await vis()), 'une seule fois');
    await p.evaluate(() => localStorage.setItem('monpoele.vu', String(NEWS_LAST - 1))); await p.reload(); await p.waitForSelector('#newsSheet:not(.hidden)', { timeout: 20000 }); ok(name, true, 'revient après la mise à jour suivante');
    ok(name, await p.evaluate(() => monpoeleBack() && document.getElementById('newsSheet').classList.contains('hidden')), 'bouton retour');
    await cx.close(); B.end();
  }
  await Promise.all([
    news(),
    bilan('bilan, poêle connecté', {}, ['Tout fonctionne', '1 OK Internet', 'STATUS=6', 'jeton de 64', 'GET ALLS'], false),
    bilan('bilan, boîtier hors ligne', { connected: '0', mute: 1 }, ['3 ERREUR', 'module 0'], true),
    run('tout va bien', {}, ['Tout fonctionne', 'en chauffe']),
    run('petit écran sombre', { status: 0 }, ['Tout fonctionne', 'éteint'], { w: 320 }),
    run('jeton refusé', { auth: 1 }, ['code de connexion n\'est plus accepté']),
    run('nom refusé', { topic: 1 }, ['nom du boîtier n\'est pas accepté']),
    run('serveur en panne', {}, ['serveur de liaison ne répond pas'], { before: 1 }),
    run('serveur coupé en route', {}, ['serveur de liaison ne répond pas'], { then: (B) => B.stop() }),
    run('téléphone sans Internet', {}, ['n\'a pas Internet'], { offline: 1 }),
    run('réseau sans Internet', {}, ['n\'a pas Internet'], { before: 1, noNet: 1 }),
  ]);
  await Promise.all([
    run('boîtier hors ligne', { connected: '0', mute: 1 }, ['n\'est plus en ligne'], { splash: 1, sms: 1 }),
    run('coupure récente', {}, ['n\'est plus en ligne'], { then: (B) => { B.o.mute = 1; } }),
    run('boîtier jamais vu', { connected: null, mute: 1 }, ['Aucun boîtier']),
    run('câble débranché', { connected: '1', noStove: 1 }, ['le poêle ne lui répond pas']),
    run('plus de granulés', { status: 253 }, ['plus de granulés', 'Remplissez-le'], { act: 'reset' }),
    run('heure fausse', { gap: 12 }, ['heure du poêle est fausse'], { act: 'clock' }),
    run('sonde', { room: 85 }, ['température de la pièce paraît fausse']),
    run('wifi faible et allumage raté', { rssi: -84, ignErr: 2 }, ['capte mal', '1 allumage raté'], { journal: 1 }),
  ]);
  await br.close();
  if (errs.length) { console.log('ERREURS :\n- ' + errs.join('\n- ')); process.exit(1); }
  console.log('DIAGNOSTIC BON'); process.exit(0);
})().catch((e) => { console.log('ERREUR : ' + e.message); process.exit(1); });
