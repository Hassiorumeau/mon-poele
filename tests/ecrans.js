// Ouvre l'appli en mode démo dans Chromium, parcourt tous les écrans et échoue à la moindre erreur. Usage : node ecrans.js <url>
const { execSync } = require('child_process');
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
(async () => {
  const b = await pw.chromium.launch(); const errs = [];
  const ok = (c, t) => { if (c) console.log('  ok : ' + t); else errs.push(t); };
  for (const [name, size, dark] of [['téléphone', { width: 390, height: 844 }, false], ['petit écran sombre', { width: 320, height: 568 }, true]]) {
    console.log(name);
    const p = await b.newPage({ viewport: size, colorScheme: dark ? 'dark' : 'light' });
    p.on('pageerror', (e) => errs.push(name + ' : ' + e.message));
    // version.json absent du dossier : sans gravité (la version 1.7 le demandait encore)
    p.on('console', (m) => { if (m.type() === 'error' && !/version\.json/.test(m.location().url)) errs.push(name + ' (console) : ' + m.text()); });
    p.on('response', (r) => { if (r.status() >= 400 && !/version\.json/.test(r.url())) errs.push(name + ' : ' + r.status() + ' ' + r.url()); });
    await p.addInitScript(() => {
      window.__boot = 0;
      const h = { updateInfo: () => JSON.stringify({ build: 1, name: 'test', state: 'ok', lastCheck: Date.now() }), storeAll: () => '{}', version: () => 'test', bootOk: () => { window.__boot++; }, checkUpdate: () => { window.__chk = 1; } };
      window.MonPoeleAndroid = new Proxy(h, { get: (t, k) => (k in t ? t[k] : () => '') });
    });
    await p.goto(process.argv[2] + 'index.html?demo');
    await p.waitForFunction(() => document.getElementById('splash').classList.contains('hidden'), null, { timeout: 20000 });
    ok(await p.evaluate(() => window.__boot > 0), 'démarrage confirmé à Android (bootOk)');
    ok(/\d/.test(await p.textContent('#targetValue')), 'température affichée');
    for (const t of ['prog', 'info', 'help', 'adv', 'home']) {
      await p.click(`.tabbtn[data-tab="${t}"]`); await p.waitForTimeout(300);
      ok(await p.isVisible('#tab-' + t), 'écran ' + t);
      const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      ok(w <= 1, `écran ${t} : rien ne dépasse en largeur`);
    }
    await p.click('.tabbtn[data-tab="help"]');
    ok(!(await p.isVisible('text=Appeler à l\'aide')), 'pas d\'appel à l\'aide avant le diagnostic'); await p.click('#diagBtn');
    ok(!(await p.isVisible('#diagCall')), 'pas d\'appel à l\'aide pendant le diagnostic');
    await p.waitForFunction(() => !DIAG.busy && DIAG.last, null, { timeout: 40000 });
    ok(/Tout fonctionne/.test(await p.textContent('#diagHead')), 'diagnostic');
    ok(await p.isVisible('#diagCall'), 'appel à l\'aide proposé après le diagnostic'); await p.click('#diagClose');
    ok(!(await p.isVisible('#diagSheet')), 'fermer le diagnostic'); await p.click('.tabbtn[data-tab="home"]');
    await p.click('.tabbtn[data-tab="adv"]'); await p.click('#legalBtn');
    ok(/Hébergeur[\s\S]*GitHub/.test(await p.textContent('#legalSheet')) && await p.isVisible('#legalClose'), 'mentions légales');
    ok(await p.evaluate(() => { const s = document.querySelector('.legal'); s.querySelector('details').open = true; return s.scrollWidth <= s.clientWidth; }), 'mentions légales : rien ne dépasse');
    ok(await p.evaluate(() => monpoeleBack()) && !(await p.isVisible('#legalSheet')), 'bouton retour ferme les mentions légales'); await p.click('.tabbtn[data-tab="home"]');
    const before = await p.textContent('#targetValue');
    await p.click('#btnPlus');
    await p.waitForSelector('#confirm:not(.hidden)', { timeout: 8000 });
    await p.click('#confirmNo'); await p.waitForTimeout(600);
    ok((await p.textContent('#targetValue')) === before, 'annuler remet la température');
    await p.click('#btnPlus'); await p.waitForSelector('#confirm:not(.hidden)', { timeout: 8000 });
    await p.click('#confirmYes'); await p.waitForTimeout(2500);
    ok((await p.textContent('#targetValue')) !== before, 'confirmer change la température');
    await p.click('.tabbtn[data-tab="adv"]'); await p.click('#advUnlock'); await p.waitForTimeout(300);
    if (await p.isVisible('#confirm')) await p.click('#confirmYes');
    await p.waitForTimeout(300);
    ok(await p.isVisible('#advArea'), 'réglages avancés');
    ok(!(await p.isVisible('#bilanSheet')), 'démo : le bilan ne s\'ouvre pas tout seul');
    await p.click('#bilanBtn'); await p.waitForFunction(() => !BILAN.busy && BILAN.sms, null, { timeout: 40000 });
    ok(/^ESSAI/.test(await p.textContent('#bilanText')), 'bilan complet'); await p.click('#bilanClose');
    await p.evaluate(() => document.querySelectorAll('.pgroup').forEach((d) => { d.open = true; }));
    await p.waitForFunction(() => PARAM_GROUPS.every((g) => g.items.every((x) => PV[x.t + x.n] !== undefined)), null, { timeout: 120000 });
    ok((await p.evaluate(() => [...document.querySelectorAll('.prow [data-act], .prow select')].map((e) => e.closest('.prow').dataset.k).filter((k, i, a) => a.indexOf(k) === i).sort().join())) === 'HPAR57,PARM50,PARM60,PARM92,PARM94', 'seuls les 5 réglages vérifiés sont modifiables');
    await p.evaluate(() => { const s = LINK.send.bind(LINK); window.__tx = []; LINK.send = (c, ...a) => { window.__tx.push(c); return s(c, ...a); }; document.getElementById('expertBox').open = true; });
    for (const c of ['SET PARM 55 200', 'set+hpar+57+1', 'CMD OFF', 'XX']) { await p.fill('#rawCmd', c); await p.click('#rawSend'); }
    ok(await p.evaluate(() => !window.__tx.some((c) => !/^GET|^WPC ALLS/.test(c)) && document.getElementById('confirm').classList.contains('hidden')), 'accès direct : aucune écriture possible');
    ok(await p.evaluate(() => FAQ.every((g) => g.items.every((q) => (q.go || []).every((l) => !l.p || (PIDX[l.p] && !PIDX[l.p].ro))))), 'aide : aucun bouton vers un réglage inconnu ou bloqué');
    ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1), 'réglages avancés ouverts : rien ne dépasse');
    ok(await p.evaluate(() => [...document.querySelectorAll('#paramCatalog *')].every((e) => e.getBoundingClientRect().right <= e.closest('.pgroup').getBoundingClientRect().right + 1)), 'réglages avancés : aucun bouton coupé');
    ok(!/undefined|NaN|null/.test(await p.textContent('#paramCatalog')), 'réglages avancés : aucun texte cassé');
    await p.evaluate(() => document.getElementById('u_check').click());
    ok(await p.evaluate(() => window.__chk === 1), 'bouton Vérifier maintenant');
    await p.close();
  }
  await b.close();
  if (errs.length) { console.log('ERREURS :\n- ' + errs.join('\n- ')); process.exit(1); }
})().catch((e) => { console.log('ERREUR : ' + e.message); process.exit(1); });
