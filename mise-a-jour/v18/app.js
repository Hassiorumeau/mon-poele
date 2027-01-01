/* Mon Poêle — application pour piloter un poêle via le module WPalaControl.
 * Liaison : MQTT sur WebSocket sécurisé (ex. flespi.io). Le module reçoit les commandes sur <base>/cmd
 * et répond sur <base>/result (même liste de commandes que l'API HTTP du module).
 */
'use strict';

/* =========================================================================
 * Textes
 * ========================================================================= */
const STATUS_TEXT = {
  0: 'Éteint', 1: 'Éteint (attente programmation)', 2: 'Test allumage', 3: 'Préchauffage', 4: 'Allumage des granulés',
  5: 'Test allumage', 6: 'En chauffe', 7: 'En chauffe (modulation)', 8: 'En chauffe (limite fumées)', 9: 'Veille éco',
  10: 'Extinction', 11: 'Nettoyage du brasier', 12: 'Refroidissement', 17: 'Maintien du feu',
  239: 'Alarme porte', 240: 'Erreur de feu', 241: 'Alarme cheminée', 243: 'Erreur grille', 244: 'Alarme sonde NTC2',
  245: 'Alarme sonde NTC3', 246: 'Alarme sonde TC2', 247: 'Porte ouverte', 248: 'Alarme dépression', 249: 'Alarme sonde NTC1',
  250: 'Alarme sonde TC1', 252: 'Alarme gaz', 253: 'Plus de granulés', 254: 'Erreur de configuration',
};
const ALARM_HELP = {
  253: 'Le réservoir est vide. Remplissez-le de granulés, puis appuyez sur « Réinitialiser l\'alarme ».',
  247: 'La porte du poêle semble ouverte. Fermez-la bien.',
  240: 'Le feu ne s\'est pas allumé. Videz le brasier (une fois froid), puis réinitialisez l\'alarme.',
  241: 'La cheminée tire mal. Vérifiez qu\'elle n\'est pas bouchée. Appelez le technicien si cela recommence.',
  248: 'Problème de tirage. Vérifiez la porte et le conduit.',
};
const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const FAN_LABEL = { 0: 'Arrêt', 6: 'Max', 7: 'Auto' };
const PROG_COLORS = ['#ff7a1a', '#3b8beb', '#2fa86a', '#b25ee0', '#e0452f', '#d4a20b', '#14a3a3', '#8a6d55'];

/* =========================================================================
 * Petits utilitaires
 * ========================================================================= */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => (v === undefined || v === null || v === '' || isNaN(Number(v)) ? null : Number(v));
const fr = (v, d = 1) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));
const pad = (n) => String(n).padStart(2, '0');
const minToHHMM = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const hhmmToMin = (s) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };
const todayIdx = () => (new Date().getDay() + 6) % 7; // lundi = 0
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Pour le bilan : dernières erreurs de l'appli et suivi de la connexion (rien n'est envoyé) */
const JSERR = [], NETLOG = [], T_START = Date.now();
const noteErr = (e) => { const t = String((e && e.message) || e).slice(0, 120); if (!JSERR.includes(t)) JSERR.push(t); if (JSERR.length > 5) JSERR.shift(); };
window.addEventListener('error', (e) => noteErr(`${e.message} (${String(e.filename || '').split('/').pop()}:${e.lineno || 0})`));
window.addEventListener('unhandledrejection', (e) => noteErr(e.reason));
const noteNet = (x) => { if (NETLOG.length && NETLOG[NETLOG.length - 1].endsWith(' ' + x)) return; NETLOG.push(`${Math.round((Date.now() - T_START) / 1000)}s ${x}`); if (NETLOG.length > 20) NETLOG.shift(); };

function toast(msg, isErr = false) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'toast' + (isErr ? ' err' : '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), isErr ? 4500 : 2600);
}

/* Le symbole ⏻ n'existe pas dans les polices de nombreux téléphones Android : on le dessine */
/* Mode automatique : un A entouré de deux flèches qui tournent */
const AUTO_SVG = '<svg class="ico-auto" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 10A8.8 8.8 0 0 0 5 6.6M3.5 14A8.8 8.8 0 0 0 19 17.4"/><path d="M5 2.8v4h4M19 21.2v-4h-4"/><path d="M8.9 15.6L12 8.2l3.1 7.4M10 13.2h4"/></svg>';
const POWER_SVG = '<svg class="ico-power" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v9" /><path d="M6.3 6.8a8 8 0 1 0 11.4 0" /></svg>';
function confirmBox(icon, text) {
  return new Promise((resolve) => {
    if (icon === 'power') $('confirmIcon').innerHTML = POWER_SVG;
    else if (icon === 'auto') $('confirmIcon').innerHTML = AUTO_SVG;
    else $('confirmIcon').textContent = icon;
    $('confirmText').textContent = text;
    $('confirm').classList.remove('hidden');
    const done = (v) => { $('confirm').classList.add('hidden'); $('confirmYes').onclick = $('confirmNo').onclick = $('confirm').onclick = null; resolve(v); };
    $('confirmYes').onclick = () => done(true);
    $('confirmNo').onclick = () => done(false);
    $('confirm').onclick = (e) => { if (e.target.id === 'confirm') done(false); };
  });
}

/* =========================================================================
 * Configuration (stockée sur le téléphone)
 * ========================================================================= */
const DEFAULT_CFG = { mode: '', url: 'wss://mqtt.flespi.io', user: '', pass: '', base: 'WpalaControl', fine: false };
function loadCfg() {
  try { return { ...DEFAULT_CFG, ...JSON.parse(localStorage.getItem('monpoele.cfg') || '{}') }; } catch { return { ...DEFAULT_CFG }; }
}
function saveCfg(c) { try { localStorage.setItem('monpoele.cfg', JSON.stringify(c)); } catch { /* stockage indisponible */ } }
function b64urlEncode(str) { return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64urlDecode(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }
// Pont vers l'appli Android (APK) : présent seulement dans l'APK
const APK = window.MonPoeleAndroid || null;
// Dans l'APK, chaque réglage gardé sur le téléphone (clés monpoele.*) est aussi copié dans la mémoire d'Android :
// s'il manquait dans la WebView (données effacées par le système), il est remis au démarrage.
if (APK && APK.storeAll) {
  try {
    const saved = JSON.parse(APK.storeAll() || '{}');
    for (const k of Object.keys(saved)) if (localStorage.getItem(k) === null) localStorage.setItem(k, saved[k]);
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith('monpoele.') && saved[k] !== localStorage.getItem(k)) APK.storeSet(k, localStorage.getItem(k));
    }
    const set = Storage.prototype.setItem, del = Storage.prototype.removeItem;
    Storage.prototype.setItem = function (k, v) { set.call(this, k, v); if (this === localStorage && String(k).startsWith('monpoele.')) try { APK.storeSet(String(k), String(v)); } catch { /* rien */ } };
    Storage.prototype.removeItem = function (k) { del.call(this, k); if (this === localStorage && String(k).startsWith('monpoele.')) try { APK.storeRemove(String(k)); } catch { /* rien */ } };
  } catch { /* mémoire Android indisponible */ }
}
function setupLink(c) {
  const payload = b64urlEncode(JSON.stringify({ u: c.url, n: c.user, p: c.pass, b: c.base }));
  // Dans l'APK, il n'y a pas d'adresse web : on donne un code (monpoele:setup=…), à coller dans l'appli
  if (APK || !/^https?:$/.test(location.protocol)) return 'monpoele:setup=' + payload;
  return location.origin + location.pathname + '#setup=' + payload;
}
// Lit un code ou un lien de configuration (n'importe quel texte qui contient « setup=… »)
function parseSetup(text) {
  const m = String(text || '').match(/setup=([A-Za-z0-9_-]{8,})/);
  if (!m) return null;
  try {
    const o = JSON.parse(b64urlDecode(m[1]));
    if (!o || (!o.n && !o.p)) return null;
    return { url: o.u || DEFAULT_CFG.url, user: o.n || '', pass: o.p || '', base: o.b || DEFAULT_CFG.base };
  } catch { return null; }
}
function cfgFromHash() { return location.hash.includes('setup=') ? parseSetup(location.hash) : null; }

let CFG = loadCfg();

/* =========================================================================
 * Liaison MQTT
 * ========================================================================= */
class MqttLink {
  constructor(cfg, handlers) {
    this.cfg = cfg; this.h = handlers; this.queue = []; this.inflight = null; this.client = null;
    this.base = cfg.base.replace(/\/+$/, '');
  }
  start() {
    this.h.status('connecting');
    const opts = {
      clientId: 'monpoele-' + Math.random().toString(16).slice(2, 10),
      keepalive: 30, reconnectPeriod: 4000, connectTimeout: 12000, clean: true, protocolVersion: 4,
    };
    // MQTT 3.1.1 : pas de mot de passe sans identifiant
    if (this.cfg.user || this.cfg.pass) opts.username = this.cfg.user || 'monpoele';
    if (this.cfg.pass) opts.password = this.cfg.pass;
    try {
      this.client = mqtt.connect(this.cfg.url, opts);
    } catch (e) {
      this.h.status('error', e.message); return;
    }
    const c = this.client;
    c.on('connect', () => {
      c.subscribe(this.base + '/#', { qos: 0 }, (err, granted) => {
        // Jeton flespi limité par une règle ACL : le serveur refuse l'abonnement (code 128) si le sujet ne correspond pas (majuscules comprises)
        if (err || (granted && granted[0] && granted[0].qos === 128)) { this.h.status('topic', this.base); return; }
        this.h.status('online'); this._pump();
      });
    });
    c.on('reconnect', () => this.h.status('connecting'));
    c.on('offline', () => this.h.status('offline'));
    c.on('close', () => { if (!c.connected) this.h.status('offline'); });
    c.on('error', (e) => this.h.status('error', e && e.message));
    c.on('message', (topic, payload) => this._message(topic, payload.toString()));
  }
  stop() { if (this.client) this.client.end(true); this.client = null; const l = this.queue; this.queue = []; if (this.inflight) { clearTimeout(this.inflight.timer); l.unshift(this.inflight); this.inflight = null; } l.forEach((j) => j.reject(new Error('stopped'))); }
  get connected() { return !!(this.client && this.client.connected); }
  send(cmd, timeout = 12000) {
    return new Promise((resolve, reject) => {
      this.queue.push({ cmd: cmd.trim(), resolve, reject, timeout });
      this._pump();
    });
  }
  _pump() {
    if (this.inflight || !this.connected || !this.queue.length) return;
    const job = this.queue.shift();
    this.inflight = job;
    job.timer = setTimeout(() => {
      this.inflight = null;
      job.reject(new Error('timeout'));
      this._pump();
    }, job.timeout);
    this.client.publish(this.base + '/cmd', job.cmd, { qos: 0, retain: false });
  }
  static key8(s) { return String(s || '').toUpperCase().replace(/\+/g, ' ').trim().slice(0, 8); }
  _message(topic, payload) {
    if (!topic.startsWith(this.base + '/')) return;
    const sub = topic.slice(this.base.length + 1);
    if (sub === 'cmd') return;
    if (sub === 'result') {
      let r; try { r = JSON.parse(payload); } catch { return; }
      this.h.result(r);
      const job = this.inflight;
      const rc = MqttLink.key8(r && r.INFO && r.INFO.CMD);
      if (job && (rc === MqttLink.key8(job.cmd) || rc === 'UNKNOWN')) {
        clearTimeout(job.timer);
        this.inflight = null;
        job.resolve(r);
        this._pump();
      }
      return;
    }
    if (sub === 'connected') { this.h.module(payload); return; }
    this.h.raw(sub, payload);
  }
}

/* =========================================================================
 * Mode démo : un poêle simulé, pour découvrir l'application
 * ========================================================================= */
class DemoLink {
  constructor(handlers) {
    this.h = handlers;
    this.s = {
      STATUS: 6, LSTATUS: 6, FSTATUS: 0, SETP: 21, PWR: 3, F2L: 7, F3L: 2, F4L: 0, T1: 20.4, T2: 0, T3: 158, T4: 0, T5: 21.2,
      F1V: 1200, F1RPM: 1450, F2V: 1, F2LF: 0, CHRSTATUS: 0, BECO: 1, SECO: 0.6, PQT: 1243, FDR: 1.8, DP: 38, DPT: 40,
      FANLMINMAX: [0, 6, 0, 5, 0, 5], IGN: 412, IGNERRORS: 3, POWERTIME: '2134:20', HEATTIME: '1890:10', SERVICETIME: '311:45',
      ONTIME: '3:12', OVERTMPERRORS: 0, MOD: 5, VER: 13, FWDATE: '2019-04-17', SN: 'LT000000000000', SLNT: 0,
    };
    this.stdt = { SPLMIN: 7, SPLMAX: 51, FLUID: 0, STOVETYPE: 1, FAN2TYPE: 4, FAN2MODE: 3, MAINTPROBE: 4, UICONFIG: 1,
      MOD: 5, VER: 13, FWDATE: '2019-04-17', SN: 'LT000000000000', LABEL: 'wpalacontrol', WSSID: 'Box-Maison', WPWR: '-61 dBm',
      NOMINALPWR: 8, PELLETTYPE: 1 };
    this.wpc = { CLOCKSRC: 'ntp', CHRSRC: 1, CHRON: 1, CHRST: 'slot', CHRPROG: 'Confort', TIMER: null };
    this.timerEnd = 0; this.timerAction = 0;
    this.chr = { on: true, gap: true, rea: false,
      p: [['Confort', 210, null, 7, null, null], ['Eco', 180, 2, null, null, null], null, null, null, null, null, null],
      w: ['360-480:1,1050-1350:1', '360-480:1,1050-1350:1', '360-480:1,1050-1350:1', '360-480:1,1050-1350:1',
        '360-480:1,1020-1380:1', '480-720:1,720-1080:2,1080-1380:1', '480-720:1,720-1080:2,1080-1380:1'] };
    this.chrd = { CHRSTATUS: 0 };
    for (let i = 1; i <= 6; i++) this.chrd['P' + i] = { CHRSETP: 19 + (i % 3), START: i === 1 ? '06:30' : '00:00', STOP: i === 1 ? '08:30' : '00:00' };
    for (let d = 1; d <= 7; d++) this.chrd['D' + d] = { M1: 'P1', M2: 'OFF', M3: 'OFF' };
    this.parms = { PARM92: 2 };
  }
  get connected() { return true; }
  start() {
    this.h.status('online');
    this.h.module('2');
    this.tick = setInterval(() => this._simulate(), 3000);
  }
  stop() { clearInterval(this.tick); }
  _simulate() {
    const s = this.s;
    if ([2, 3, 4, 5].includes(s.STATUS) && Date.now() - this.since > 9000) { s.STATUS = 6; }
    if ([10, 12].includes(s.STATUS) && Date.now() - this.since > 9000) { s.STATUS = 0; }
    const room = 'T' + (this.stdt.MAINTPROBE + 1);
    const heating = [6, 7, 8].includes(s.STATUS);
    s[room] = Math.round((s[room] + (heating ? 0.05 * s.PWR : -0.03)) * 10) / 10;
    if (heating && s.BECO && s[room] >= s.SETP + 0.4) s.STATUS = 9;
    else if (heating && s[room] >= s.SETP) s.STATUS = 7; else if (s.STATUS === 7 && s[room] < s.SETP) s.STATUS = 6;
    if (s.STATUS === 9 && s[room] < s.SETP - s.SECO) this._set(3);
    if (s.F2L === 7 && heating) s.PWR = Math.max(1, Math.min(5, Math.round(1 + (s.SETP - s[room]) * 2)));
    s.T3 = heating ? 120 + s.PWR * 15 : Math.max(25, s.T3 - 8);
    if (this.timerAction !== null && this.timerEnd && Date.now() >= this.timerEnd) {
      this._cmd(this.timerAction ? 'CMD ON' : 'CMD OFF'); this.timerEnd = 0; this.wpc.TIMER = null;
    }
  }
  _set(status) { this.s.STATUS = status; this.since = Date.now(); }
  _cmd(cmd) {
    const p = cmd.trim().split(/\s+/);
    const c = p.slice(0, 2).join(' ');
    const s = this.s;
    const ok = (data) => ({ INFO: { CMD: cmd.slice(0, 32), RSP: 'OK' }, DATA: data || {}, SUCCESS: true });
    const err = (m) => ({ INFO: { CMD: cmd.slice(0, 32), RSP: 'ERROR', MSG: m }, SUCCESS: false });
    const timerJson = () => (this.timerEnd ? { ACTION: this.timerAction, LEFT: Math.round((this.timerEnd - Date.now()) / 1000), END: -1 } : null);
    switch (c) {
      case 'GET ALLS': return ok({ ...s, CHRSTATUS: this.chrd.CHRSTATUS });
      case 'GET STDT': return ok(this.stdt);
      case 'GET STAT': return ok({ STATUS: s.STATUS, LSTATUS: s.STATUS, FSTATUS: 0 });
      case 'GET SETP': return ok({ SETP: s.SETP });
      case 'GET TMPS': return ok({ T1: s.T1, T2: s.T2, T3: s.T3, T4: s.T4, T5: s.T5 });
      case 'GET CNTR': case 'GET CUNT': return ok({ IGN: s.IGN, POWERTIME: s.POWERTIME, HEATTIME: s.HEATTIME, SERVICETIME: s.SERVICETIME, ONTIME: s.ONTIME, OVERTMPERRORS: 0, IGNERRORS: s.IGNERRORS, PQT: s.PQT });
      case 'GET DPRS': return ok({ DP_TARGET: s.DPT, DP_PRESS: s.DP });
      case 'GET TIME': { const d = new Date(); return ok({ STOVE_DATETIME: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`, STOVE_WDAY: (d.getDay() + 6) % 7 + 1 }); }
      case 'GET CHRD': return ok(JSON.parse(JSON.stringify(this.chrd)));
      case 'GET PARM': case 'GET HPAR': {
        const k = p[1] + p[2];
        if (!(k in this.parms)) {
          const def = typeof PARAM_GROUPS !== 'undefined' && PARAM_GROUPS.flatMap((g) => g.items).find((x) => x.t === p[1] && x.n === Number(p[2]));
          this.parms[k] = def && def.def !== undefined ? def.def : ({ PARM50: Math.round(s.SECO * 10), PARM76: 1, HPAR2: 13, HPAR3: 5 }[k] ?? 0);
        }
        return ok({ [(p[1] === 'PARM' ? 'PAR' : 'HPAR') + p[2]]: this.parms[k] });
      }
      case 'SET PARM': case 'SET HPAR': this.parms[p[1] + p[2]] = Number(p[3]); if (p[1] + p[2] === 'PARM50') s.SECO = Number(p[3]) / 10; return ok({ [(p[1] === 'PARM' ? 'PAR' : 'HPAR') + p[2]]: Number(p[3]) });
      case 'CMD ON': if (s.STATUS < 2 || s.STATUS >= 239) this._set(3); return ok({ STATUS: s.STATUS });
      case 'CMD OFF': this._set(s.STATUS >= 239 || s.STATUS < 2 ? 0 : 10); return ok({ STATUS: s.STATUS });
      case 'SET SETP': case 'SET STPF': s.SETP = Number(p[2]); return ok({ SETP: s.SETP });
      case 'SET POWR': s.PWR = Number(p[2]); return ok({ PWR: s.PWR });
      case 'SET RFAN': s.F2L = Number(p[2]); return ok({ F2L: s.F2L });
      case 'SET FN3L': s.F3L = Number(p[2]); return ok({ F3L: s.F3L });
      case 'SET FN4L': s.F4L = Number(p[2]); return ok({ F4L: s.F4L });
      case 'SET SLNT': s.SLNT = Number(p[2]); return ok({ SLNT: s.SLNT });
      case 'SET TIME': return ok({ STOVE_DATETIME: p[2] + ' ' + p[3] });
      case 'SET CSST': this.chrd.CHRSTATUS = Number(p[2]); return ok({ CHRSTATUS: this.chrd.CHRSTATUS });
      case 'SET CPRD': { const P = this.chrd['P' + p[2]]; P.CHRSETP = Number(p[3]); P.START = `${pad(p[4])}:${pad(p[5])}`; P.STOP = `${pad(p[6])}:${pad(p[7])}`; return ok({}); }
      case 'SET CDAY': this.chrd['D' + p[2]]['M' + p[3]] = Number(p[4]) ? 'P' + p[4] : 'OFF'; return ok({});
      case 'WPC ALLS': return ok({ ...this.wpc, CHRON: this.chr.on ? 1 : 0, TIMER: timerJson() });
      case 'WPC TMRD': return ok({ TIMER: timerJson() });
      case 'WPC TMWR': {
        const a = Number(p[2]), m = Number(p[3]);
        if (!m) { this.timerEnd = 0; this.wpc.TIMER = null; } else { this.timerAction = a; this.timerEnd = Date.now() + m * 60000; }
        return ok({ TIMER: timerJson() });
      }
      case 'WPC CHWR':
        if (this.wpc.CHRSRC === 1) this.chr.on = p[2] === '1'; else this.chrd.CHRSTATUS = Number(p[2]);
        return ok({ CHRON: this.chr.on ? 1 : 0 });
      case 'WPC CJRD': return ok({ chrsrc: this.wpc.CHRSRC, chr: JSON.parse(JSON.stringify(this.chr)) });
      case 'WPC CJWR': {
        try {
          const j = JSON.parse(cmd.slice(9));
          if (j.chrsrc !== undefined) { this.wpc.CHRSRC = j.chrsrc; if (j.chrsrc === 1) this.chrd.CHRSTATUS = 0; }
          if (j.chr) Object.assign(this.chr, j.chr);
          return ok({});
        } catch { return err('Invalid chrono'); }
      }
      default: return err('Unknown command');
    }
  }
  async send(cmd) {
    await sleep(250 + Math.random() * 300);
    const r = this._cmd(cmd);
    this.h.result(r);
    return r;
  }
}

/* =========================================================================
 * État de l'application
 * ========================================================================= */
const S = {
  d: {},          // valeurs du poêle (fusion de GET ALLS, TMPS, CNTR, WPC ALLS, etc.)
  stdt: null,     // données fixes du poêle (GET STDT)
  sys: {},        // infos du module (Core, WiFi…)
  chrd: null,     // programmation du poêle (GET CHRD)
  cjrd: null,     // programmation du module (WPC CJRD)
  wpcOk: null,    // le module connaît les commandes WPC (firmware récent)
  broker: 'idle', // idle | connecting | online | offline | error
  brokerErr: '',
  module: null,   // '0' module hors ligne, '1' module sans poêle, '2' tout va bien
  lastData: 0,
  setpEditUntil: 0,
};
let LINK = null;

/* Le module donne le temps restant (LEFT, en secondes) : on note quand on l'a reçu pour le décompter */
function stampTimer(t) { return t && typeof t === 'object' ? { ...t, _rx: Date.now() } : null; }
function handleResult(r) {
  if (!r || !r.SUCCESS || !r.DATA) return;
  const cmd = String((r.INFO && r.INFO.CMD) || '').toUpperCase().replace(/\+/g, ' ');
  S.lastData = Date.now();
  if (cmd.startsWith('GET STDT')) S.stdt = r.DATA;
  else if (cmd.startsWith('GET CHRD')) { S.chrd = r.DATA; S.d.CHRSTATUS = r.DATA.CHRSTATUS; }
  else if (cmd.startsWith('WPC CJRD')) S.cjrd = r.DATA;
  else if (cmd.startsWith('GET PARM') || cmd.startsWith('GET HPAR') || cmd.startsWith('BKP')) { /* rien */ }
  else {
    if (/^GET C(NTR|UNT)/.test(cmd)) noteCounters(r.DATA);
    if (cmd.startsWith('WPC')) S.wpcOk = true;
    if (cmd.startsWith('WPC ALLS') || cmd.startsWith('WPC TM')) S.d.TIMER = stampTimer(r.DATA.TIMER);
    if (cmd.startsWith('GET DPRS')) { S.d.DPT = r.DATA.DP_TARGET; S.d.DP = r.DATA.DP_PRESS; }
    if (cmd.startsWith('GET TIME')) S.timeAt = Date.now();
    Object.assign(S.d, cmd.startsWith('WPC') ? { ...r.DATA, TIMER: S.d.TIMER } : r.DATA);
  }
  scheduleRender();
}

const PUSH_SYS = ['Core', 'WiFi', 'App', 'update'];
function handleRaw(sub, payload) {
  const key = sub.split('/').pop();
  let v = payload;
  try { v = JSON.parse(payload); } catch { /* texte brut */ }
  if (sub.startsWith('update/')) return;
  if (PUSH_SYS.includes(sub)) { S.sys[sub] = v; if (sub === 'Core' && v && num(v.uptime) !== null) { const b = Date.now() - num(v.uptime) * 1000; if (Math.abs(b - J.boot) > 120000) { J.boot = b; saveJournal(); } } scheduleRender(); return; }
  // Le module publie le minuteur en texte (« On at 12:30 », « No timer »), sans le temps restant : on garde celui lu avec WPC ALLS
  const isObj = v && typeof v === 'object' && !Array.isArray(v);
  const tm = isObj ? v.TIMER : key === 'TIMER' ? v : undefined;
  if (typeof tm === 'string') {
    if (tm === 'No timer') S.d.TIMER = null;
    else if (!S.d.TIMER) probeWpc();
  }
  if (isObj) { const { TIMER, ...rest } = v; Object.assign(S.d, rest); }
  else if (key !== 'TIMER') S.d[key] = v;
  if (S.d.STOVE_DATETIME && (key === 'STOVE_DATETIME' || (isObj && 'STOVE_DATETIME' in v))) S.timeAt = Date.now();
  S.lastData = Date.now();
  scheduleRender();
}

function startLink() {
  if (LINK) LINK.stop();
  S.d = {}; S.stdt = null; S.chrd = null; S.cjrd = null; S.wpcOk = null; S.module = null; S.authErr = false; S.topicErr = false;
  S.lastData = 0; S.timeAt = 0; loadJournal(); DIAG.last = null;
  S.broker = 'idle'; // pour relire toutes les données dès la nouvelle connexion
  if (typeof PV !== 'undefined') { Object.keys(PV).forEach((k) => delete PV[k]); Object.keys(PEDIT).forEach((k) => delete PEDIT[k]); loadOrig(); addMasked(); buildCatalog(); document.querySelectorAll('.prow[data-k]').forEach((el) => updateRowEl(el, el.dataset.k)); }
  const handlers = {
    status: (st, err) => {
      const was = S.broker;
      S.broker = st; S.brokerErr = st === 'topic' ? '' : err || ''; noteNet(st);
      if (st === 'online') { S.authErr = false; S.topicErr = false; }
      if (st === 'topic') S.topicErr = true;
      if (st === 'error' && /not authori|bad user|password|refused/i.test(err || '')) S.authErr = true;
      if (st === 'online' && was !== 'online') refreshAll();
      scheduleRender();
    },
    module: (v) => {
      const was = S.module; S.module = String(v); noteNet('module=' + S.module);
      if (S.module === '2' && was !== null && was !== '2') refreshAll(); // le poêle revient : on relit tout
      scheduleRender();
    },
    result: handleResult,
    raw: handleRaw,
  };
  if (CFG.mode === 'demo') LINK = new DemoLink(handlers);
  else LINK = new MqttLink(CFG, handlers);
  LINK.start();
}

/* Envoi d'une commande avec retour visuel */
/* Toute commande qui modifie le poêle demande une confirmation, avec une phrase claire */
const isWriteCmd = (c) => /^(SET|CMD)\s|^WPC\s+(TMWR|CHWR|CJWR)\s/i.test(c.trim());
function durTxt(m) { m = Number(m); return m >= 60 ? (m % 60 ? `${Math.floor(m / 60)} h ${pad(m % 60)}` : `${m / 60} h`) : `${m} min`; }
function describeCmd(c) {
  const p = c.trim().split(/\s+/), k = (p[0] + ' ' + (p[1] || '')).toUpperCase(), v = p[2];
  switch (k) {
    case 'CMD ON': return ['🔥', 'Allumer le poêle ?'];
    case 'CMD OFF': return ['power', isAlarm() ? 'Réinitialiser l\'alarme ? Le poêle restera éteint.' : 'Éteindre le poêle ?'];
    case 'SET SETP': case 'SET STPF': return ['🌡️', `Régler la température sur ${fr(Number(v), k === 'SET STPF' ? 1 : 0)} °C ?`];
    case 'SET POWR': return ['🔥', `Mettre la force du feu sur ${v} ?`];
    case 'SET RFAN': return v === '7' || v === 7
      ? ['auto', 'Passer en réglage automatique ? Le poêle choisira tout seul la force du feu et la ventilation, selon la température de la pièce.']
      : ['🌀', `Mettre la ventilation sur « ${FAN_LABEL[v] ?? v} » ?`];
    case 'SET FN3L': return ['🌀', `Mettre le ventilateur 3 sur ${Number(v) === 0 ? 'Arrêt' : v} ?`];
    case 'SET FN4L': return ['🌀', `Mettre le ventilateur 4 sur ${Number(v) === 0 ? 'Arrêt' : v} ?`];
    case 'SET SLNT': return ['🤫', v === '1' ? 'Activer le mode silencieux ?' : 'Désactiver le mode silencieux ?'];
    case 'SET TIME': return ['🕒', 'Mettre le poêle à l\'heure du téléphone ?'];
    case 'SET CSST': case 'WPC CHWR': return ['📅', v === '1' ? 'Activer la programmation automatique ?' : 'Désactiver la programmation automatique ? Le poêle ne s\'allumera plus tout seul.'];
    case 'WPC TMWR': return ['⏲️', Number(p[3]) === 0 ? 'Annuler le minuteur ?' : `${v === '1' ? 'Allumer' : 'Éteindre'} le poêle dans ${durTxt(p[3])} ?`];
    case 'WPC CJWR': return ['📅', /"chrsrc"\s*:\s*1/.test(c) ? 'Confier la programmation au module WPala ?' : /"chrsrc"\s*:\s*0/.test(c) ? 'Confier la programmation au poêle ?' : 'Enregistrer la programmation ?'];
    case 'SET CPRD': case 'SET CDAY': return ['📅', 'Enregistrer la programmation ?'];
    case 'SET PARM': case 'SET HPAR': return ['🔧', `Changer le paramètre ${v} à ${p[3]} ?`];
    default: return ['⚠️', `Envoyer « ${c} » au poêle ?`];
  }
}
/* Avant de demander une confirmation : le poêle peut-il recevoir l'ordre ? */
function canWrite(quiet = false) {
  if (!LINK || !LINK.connected) { if (!quiet) toast('Pas de connexion pour le moment 😕', true); return false; }
  const cs = connState();
  if (cs.cls === 'bad' && (S.module === '0' || S.module === '1')) { if (!quiet) toast(`${cs.icon} ${cs.title}. ${cs.help}`, true); return false; }
  return true;
}
async function cmd(c, okMsg, { quiet = false, timeout, confirmed = false } = {}) {
  if (!LINK || !LINK.connected) { if (!quiet) toast('Pas de connexion pour le moment 😕', true); throw new Error('offline'); }
  if (isWriteCmd(c) && !canWrite(quiet)) throw new Error('offline');
  if (isWriteCmd(c) && !confirmed) {
    const [icon, q] = describeCmd(c);
    if (!(await confirmBox(icon, q))) { toast('Annulé, rien n\'a été changé.'); return { SUCCESS: false, cancelled: true, INFO: { MSG: 'annulé' } }; }
  }
  try {
    const r = await LINK.send(c, timeout);
    if (!r.SUCCESS) {
      if (!quiet) toast('Le poêle a refusé : ' + ((r.INFO && r.INFO.MSG) || 'erreur'), true);
      return r;
    }
    if (okMsg && !quiet) toast(okMsg);
    return r;
  } catch (e) {
    if (!quiet) toast(e.message === 'timeout' ? 'Le poêle ne répond pas. Réessayez dans un instant.' : 'Échec de l\'envoi', true);
    throw e;
  }
}

/* Firmware récent ? « WPC ALLS » refusé = ancien module ; pas de réponse = on réessaiera plus tard */
async function probeWpc() {
  try { const r = await cmd('WPC ALLS', null, { quiet: true }); if (!r || !r.SUCCESS) S.wpcOk = false; } catch { /* inconnu, on réessaiera */ }
}
let refreshing = null;
function refreshAll() {
  if (!refreshing) refreshing = doRefreshAll().finally(() => { refreshing = null; });
  return refreshing;
}
async function doRefreshAll() {
  if (!LINK || !LINK.connected) return;
  const q = { quiet: true };
  try { if (!S.stdt) await cmd('GET STDT', null, q); } catch { /* suite */ }
  try { await cmd('GET ALLS', null, q); } catch { /* suite */ }
  if (S.wpcOk !== false) await probeWpc();
  try { await cmd('GET CNTR', null, q); } catch { /* suite */ }
  try { await cmd('GET DPRS', null, q); } catch { /* suite */ }
  try { await cmd('GET TIME', null, q); } catch { /* suite */ }
  loadChrono(false);
  scheduleRender();
}

async function loadChrono(rebuild = true) {
  const q = { quiet: true };
  try {
    if (S.wpcOk) await cmd('WPC CJRD', null, q);
    if (!S.wpcOk || (S.cjrd && S.cjrd.chrsrc === 0)) await cmd('GET CHRD', null, q);
  } catch { /* rien */ }
  if (currentTab === 'prog') renderProg(rebuild); else scheduleRender();
}

/* Actualisation régulière quand l'application est ouverte : les changements faits sur l'écran du poêle
   (consigne, force du feu, ventilation, marche/arrêt, mode éco, programmation, réglages) apparaissent tout seuls. */
const POLL_MS = 10000;
let polls = 0;
setInterval(async () => {
  if (document.hidden || !LINK || !LINK.connected || refreshing) return;
  const q = { quiet: true };
  // Lecture ratée au démarrage (poêle branché après le module, coupure) : sans elle, la sonde de la pièce et le bouton Automatique sont inconnus
  if (!S.stdt) try { await cmd('GET STDT', null, q); } catch { /* on réessaiera */ }
  try { await cmd('GET ALLS', null, q); } catch { /* rien */ }
  if (S.wpcOk !== false && polls % 3 === 0) await probeWpc();
  polls++;
  const busy = !$('confirm').classList.contains('hidden');
  if (!busy && currentTab === 'prog' && polls % 3 === 0) refreshChrono();
  if (!busy && currentTab === 'adv' && advUnlocked && polls % 3 === 0) rereadOpenGroups();
}, POLL_MS);
// Relit la programmation ; l'éditeur n'est reconstruit que s'il n'y a pas de changement en cours
async function refreshChrono() {
  const before = JSON.stringify(chronoUsesModule() ? S.cjrd && S.cjrd.chr : S.chrd);
  await loadChrono(false);
  const after = JSON.stringify(chronoUsesModule() ? S.cjrd && S.cjrd.chr : S.chrd);
  if (after !== before && !(ED && ED.touched)) buildEditor();
}
// Relit les réglages avancés des groupes ouverts (sauf ceux en cours de modification)
let rereading = false;
async function rereadOpenGroups() {
  if (rereading) return;
  rereading = true;
  try {
    for (const det of document.querySelectorAll('.pgroup[open]')) {
      const g = PARAM_GROUPS.find((x) => x.id === det.dataset.g);
      if (!g) continue;
      for (const p of g.items) {
        const k = pkey(p);
        if (PEDIT[k] !== undefined || PV[k] === undefined) continue;
        if (!det.open || currentTab !== 'adv' || !$('confirm').classList.contains('hidden')) return;
        try { const v = await readParam(p); if (v !== null && v !== PV[k]) { PV[k] = v; updateRow(k); } } catch { return; }
      }
    }
  } finally { rereading = false; }
}
setInterval(async () => {
  if (document.hidden || !LINK || !LINK.connected || currentTab !== 'info') return;
  const q = { quiet: true };
  try { await cmd('GET CNTR', null, q); await cmd('GET DPRS', null, q); await cmd('GET TIME', null, q); } catch { /* rien */ }
}, 120000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAll(); });

/* =========================================================================
 * Informations dérivées
 * ========================================================================= */
const status = () => num(S.d.STATUS);
const isAlarm = () => status() !== null && status() >= 239;
const isOn = () => { const s = status(); return s !== null && ((s >= 2 && s <= 9) || s === 11 || s === 17); };
const isHeating = () => { const s = status(); return s !== null && ((s >= 2 && s <= 8) || s === 11); };
const stdt = () => S.stdt || {};
const stoveType = () => num(stdt().STOVETYPE);
const isHydro = () => [2, 4, 6].includes(stoveType());
const hasPower = () => S.stdt ? stoveType() !== 8 : true;
const hasOnOff = () => S.stdt ? ![7, 8].includes(stoveType()) : true;
const hasRoomFan = () => S.stdt ? num(stdt().FAN2TYPE) > 1 : num(S.d.F2L) !== null;
const hasFanAuto = () => [2, 3].includes(num(stdt().FAN2MODE));
const isAutoPower = () => num(S.d.F2L) === 7;
// Dernière ventilation choisie à la main (1 à 5), 3 par défaut
const lastManualFan = () => { const v = Number(localStorage.getItem('monpoele.fan')); return v >= 1 && v <= 5 ? v : 3; };
const hasFan3 = () => num(stdt().FAN2TYPE) > 3;
const hasFan4 = () => num(stdt().FAN2TYPE) > 2;
function roomProbe() {
  const ui = num(stdt().UICONFIG);
  if (isHydro() && [1, 3, 4].includes(ui)) return 'T1';
  return 'T' + ((num(stdt().MAINTPROBE) ?? 0) + 1);
}
function setpRange() {
  const min = num(stdt().SPLMIN) ?? 7;
  const ui = num(stdt().UICONFIG);
  const max = isHydro() && [1, 3, 4].includes(ui) ? (num(stdt().SPLMAX) ?? 80) : min + 2 * (19 - min);
  return { min, max: Math.max(max, min + 1) };
}
const fineStep = () => CFG.fine && num(stdt().FLUID) === 0;
const setpStep = () => (fineStep() ? 0.2 : 1);
function chronoUsesModule() { return S.wpcOk && num(S.d.CHRSRC) === 1; }
function chronoOn() { return chronoUsesModule() ? num(S.d.CHRON) === 1 : num(S.d.CHRSTATUS) === 1; }

function timerText(t) {
  if (!t) return null;
  const left = Math.max(0, (num(t.LEFT) || 0) - (t._rx ? (Date.now() - t._rx) / 1000 : 0));
  const at = new Date(Date.now() + left * 1000);
  const mins = Math.ceil(left / 60);
  const dur = mins >= 60 ? `${Math.floor(mins / 60)} h ${pad(mins % 60)}` : `${mins} min`;
  return `${num(t.ACTION) === 1 ? '🔥 Allumage' : '🌙 Extinction'} dans ${dur} (vers ${pad(at.getHours())}:${pad(at.getMinutes())})`;
}

/* =========================================================================
 * Rendu
 * ========================================================================= */
let renderPending = false;
function scheduleRender() {
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => { renderPending = false; render(); });
}

function render() {
  splashCheck();
  renderConn();
  renderHome();
  if (currentTab === 'prog') renderProg(false);
  if (currentTab === 'info') renderInfo();
  if (currentTab === 'adv') renderAdv();
}

function connState() {
  if (CFG.mode === 'demo') return { cls: 'ok', pill: 'Démo', icon: '🎮', title: 'Mode démo', help: 'Aucun vrai poêle n\'est piloté : tout est simulé pour découvrir l\'application.' };
  if (S.topicErr) return { cls: 'bad', pill: 'Accès refusé', icon: '🔑', title: 'Nom du module refusé', help: `Le jeton n'a pas le droit d'utiliser le nom « ${CFG.base} ». Le nom doit être écrit exactement comme dans le jeton flespi et dans le module, majuscules comprises (par exemple WpalaControl). Demandez un nouveau code de connexion à la personne qui a installé l'application.`, banner: true };
  if (S.authErr) return { cls: 'bad', pill: 'Accès refusé', icon: '🔑', title: 'Connexion refusée', help: 'Les informations de connexion ne sont plus bonnes. Demandez un nouveau code de connexion à la personne qui a installé l\'application.', banner: true };
  if (S.broker === 'offline' || S.broker === 'error') return { cls: 'bad', pill: 'Hors ligne', icon: '📶', title: 'Pas d\'Internet sur le téléphone', help: 'Vérifiez que le Wi-Fi ou la 4G fonctionne. L\'application réessaie toute seule.', banner: true };
  if (S.broker !== 'online') return { cls: 'wait', pill: 'Connexion…', icon: '⏳', title: 'Connexion en cours…', help: 'Patientez quelques secondes.' };
  if (S.module === '0') return { cls: 'bad', pill: 'Poêle injoignable', icon: '🔌', title: 'Le boîtier du poêle ne répond pas', help: 'Vérifiez que le poêle est branché sur le secteur et que la box Internet de la maison est allumée.', banner: true };
  if (S.module === '1') return { cls: 'bad', pill: 'Poêle injoignable', icon: '🔌', title: 'Le boîtier ne parle plus au poêle', help: 'Vérifiez le câble entre le petit boîtier WPala et le poêle.', banner: true };
  if (S.module === '2' || S.lastData) return { cls: 'ok', pill: 'Connecté', icon: '✅', title: 'Tout fonctionne', help: 'Le téléphone est bien relié au poêle.' };
  return { cls: 'wait', pill: 'Recherche…', icon: '⏳', title: 'Recherche du poêle…', help: 'Patientez quelques secondes.' };
}
const alarmFaq = (code) => { for (const g of FAQ) for (const it of g.items) if (it.codes && it.codes.includes(code)) return it.id; return null; };
const stoveReachable = () => connState().cls === 'ok';

function renderConn() {
  const c = connState();
  $('connPill').className = 'pill ' + c.cls;
  $('connText').textContent = c.pill;
  if (!$('connSheet').classList.contains('hidden')) fillConnSheet();
  document.querySelectorAll('#tab-home .card, #tab-prog .card').forEach((el) => el.classList.toggle('offline-ui', c.cls === 'bad'));

  const b = $('banner');
  let html = '', bcls = '';
  if (isAlarm()) {
    const s = status();
    bcls = 'bad';
    html = `<b>🚨 ${esc(STATUS_TEXT[s] || 'Alarme ' + s)}</b><br>${esc(ALARM_HELP[s] || 'Le poêle s\'est mis en sécurité. Vérifiez-le, puis réinitialisez l\'alarme.')}`
      + '<br><button class="btn" id="resetAlarm">Réinitialiser l\'alarme</button>'
      + (alarmFaq(s) ? ` <button class="btn secondary" id="alarmHelp">❓ Que faire ?</button>` : '')
      + ' <button class="btn secondary" id="alarmDiag">🔍 Auto-diagnostic</button>';
  } else if (c.banner) {
    bcls = 'warnb';
    html = `${c.icon} <b>${esc(c.title)}.</b> ${esc(c.help)}`;
  }
  b.className = 'banner ' + bcls + (html ? '' : ' hidden');
  if (b.dataset.html !== html) {
    b.innerHTML = html; b.dataset.html = html;
    if ($('alarmHelp')) $('alarmHelp').onclick = () => openFaq(alarmFaq(status()) || '');
    if ($('alarmDiag')) $('alarmDiag').onclick = openDiag;
    const rb = $('resetAlarm');
    if (rb) rb.onclick = async () => {
      if (canWrite() && await confirmBox('🚨', 'Réinitialiser l\'alarme ? Le poêle restera éteint, vous pourrez le rallumer ensuite.')) {
        await cmd('CMD OFF', 'Alarme réinitialisée', { confirmed: true }).catch(() => {});
        setTimeout(() => cmd('GET ALLS', null, { quiet: true }).catch(() => {}), 2000);
      }
    };
  }
}

/* ----- Thermostat (même présentation que la carte thermostat de Home Assistant) ----- */
const DIAL = { cx: 110, cy: 110, r: 90, a0: 135, sweep: 270 };
let localTarget = null;
let setpBase = null; // consigne du poêle au moment où l'on a commencé à la changer dans l'appli
let setpCheck = null;
// Au premier appui, on relit la consigne du poêle (en même temps que l'attente d'1 s) : si elle a été changée
// sur l'écran du poêle, on abandonne le changement en cours au lieu de l'écraser.
function startSetpEdit() {
  if (localTarget !== null) return;
  setpBase = num(S.d.SETP);
  setpCheck = cmd('GET SETP', null, { quiet: true, timeout: 6000 }).catch(() => null).then(() => {
    setpCheck = null;
    const now = num(S.d.SETP);
    if (setpBase !== null && now !== null && now !== setpBase && localTarget !== null) {
      clearTimeout(sendTimer); sendTimer = null; localTarget = null; setpBase = null; dialDrag = false; $('dial').classList.remove('dragging'); scheduleRender();
      toast(`La température a été changée sur le poêle : ${fr(now, now % 1 ? 1 : 0)} °C. Vérifiez, puis réglez de nouveau si besoin.`, true);
    }
  });
}
let sendTimer = null;

function polar(angleDeg, r = DIAL.r) {
  const a = (angleDeg * Math.PI) / 180;
  return [DIAL.cx + r * Math.cos(a), DIAL.cy + r * Math.sin(a)];
}
function arcPath(a1, a2) {
  if (a2 - a1 < 0.01) a2 = a1 + 0.01;
  const [x1, y1] = polar(a1), [x2, y2] = polar(a2);
  const large = a2 - a1 > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${DIAL.r} ${DIAL.r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
function valueToAngle(v) {
  const { min, max } = setpRange();
  const f = Math.min(1, Math.max(0, (v - min) / (max - min)));
  return DIAL.a0 + f * DIAL.sweep;
}
function angleToValue(a) {
  const { min, max } = setpRange();
  let rel = a - DIAL.a0;
  while (rel < -45) rel += 360;
  while (rel > 315) rel -= 360;
  rel = Math.min(DIAL.sweep, Math.max(0, rel));
  const step = setpStep();
  const v = min + (rel / DIAL.sweep) * (max - min);
  return Math.round(Math.round(v / step) * step * 10) / 10;
}
function shownTarget() {
  if (localTarget !== null) return localTarget;
  return num(S.d.SETP);
}

/* Position du rond : il suit le doigt en continu, et glisse en douceur vers le degré choisi dans les autres cas */
let dialDrag = false, dialAngle = null, dialGoal = null, dialRaf = 0;
const DIAL_STILL = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)').matches : false;
function drawDial(a) {
  dialAngle = a;
  $('arcActive').setAttribute('d', arcPath(DIAL.a0, a));
  const [hx, hy] = polar(a);
  $('handle').setAttribute('cx', hx); $('handle').setAttribute('cy', hy);
}
function moveDial(goal) {
  if (dialDrag) return;
  dialGoal = goal;
  if (dialAngle === null || DIAL_STILL || document.hidden) { drawDial(goal); return; }
  if (dialRaf || dialAngle === goal) return;
  let last = performance.now();
  const step = (t) => {
    dialRaf = 0;
    if (dialDrag) return;
    const gap = dialGoal - dialAngle, k = 1 - Math.exp(-Math.max(0, Math.min(100, t - last)) / 70); last = t;
    if (Math.abs(gap) < 0.15) { drawDial(dialGoal); return; }
    drawDial(dialAngle + gap * k);
    dialRaf = requestAnimationFrame(step);
  };
  dialRaf = requestAnimationFrame(step);
}

function homeSentence(s, target, cur) {
  const it = cur !== null ? ` Il fait <b>${fr(cur, 1)} °C</b>.` : '';
  const tg = target !== null ? `${fr(target, setpStep() < 1 ? 1 : 0)} °C` : '';
  if (s === null) return stoveReachable() || CFG.mode === 'demo' ? 'Lecture du poêle…' : 'Le poêle n\'est pas joignable pour le moment.';
  if (!stoveReachable() && connState().cls === 'bad') return `⚠️ <b>Le poêle n'est pas joignable</b> pour le moment (voir le bandeau en haut). Les valeurs affichées sont les dernières connues.`;
  if (s >= 239) return '🚨 <b>Le poêle est en alarme.</b> Lisez le bandeau rouge en haut.';
  if (s === 0) return `Le poêle est <b>éteint</b>.${it}`;
  if (s === 1) return `Le poêle est <b>éteint</b> et attend la prochaine plage de la programmation.${it}`;
  if (s >= 2 && s <= 5) return '🔥 <b>Le poêle s\'allume.</b> Cela prend quelques minutes.';
  if (s >= 6 && s <= 8) return cur !== null && target !== null && cur >= target
    ? `🔥 Il fait <b>${fr(cur, 1)} °C</b> : la température demandée est atteinte, le poêle chauffe doucement.`
    : `🔥 <b>Le poêle chauffe</b> pour atteindre ${tg}.${it}`;
  if (s === 9) return `💤 Il fait assez chaud : le poêle est <b>en veille</b> et se rallumera tout seul.${it}`;
  if (s === 10 || s === 12) return '❄️ <b>Le poêle s\'éteint</b> et refroidit. Cela prend quelques minutes.';
  if (s === 11) return '🧹 Le poêle nettoie son brasier, c\'est normal.';
  if (s === 17) return `Le poêle garde une petite flamme.${it}`;
  return esc(STATUS_TEXT[s] || 'État ' + s);
}

/* ----- Appeler à l'aide : SMS préparé, envoyé seulement si la personne appuie sur Envoyer dans son appli de messages ----- */
const cleanPhone = (v) => { const t = String(v || '').trim(); return (t.startsWith('+') ? '+' : '') + t.replace(/\D/g, ''); };
const phoneOk = (v) => /^\+?\d{10,15}$/.test(v);
let HELPER = { name: '', phone: '' };
try { HELPER = { ...HELPER, ...JSON.parse(localStorage.getItem('monpoele.aide') || '{}') }; } catch { /* stockage indisponible */ }
/* Journal des erreurs. Le module ne garde aucun historique : l'appli note ce qu'elle voit quand elle est ouverte,
   et compare les compteurs du poêle (allumages ratés, surchauffes) pour retrouver ce qui s'est passé quand elle était fermée. */
const DAY_MS = 864e5;
const newJournal = () => ({ ev: [], cnt: [], boot: 0 });
let J = newJournal(), jKey = null;
function loadJournal() {
  J = newJournal(); jKey = CFG.mode === 'mqtt' ? 'monpoele.journal' : null;
  if (jKey) {
    try { const o = JSON.parse(localStorage.getItem(jKey) || '{}'); if (o.scope === CFG.url + '|' + CFG.base) J = { ...J, ...o }; } catch { /* stockage indisponible */ }
    J.scope = CFG.url + '|' + CFG.base;
  } else if (CFG.mode === 'demo') { // exemple d'incident passé, pour la démo seulement
    const n = Date.now();
    J.ev = [{ k: 'a240', x: 'Erreur de feu (code 240)', t: n - 5 * 36e5, e: n - 4.6 * 36e5 }];
    J.cnt = [{ t: n - 20 * 36e5, u: n - 9 * 36e5, i: 2, o: 0 }]; J.boot = n - 3.2 * DAY_MS;
  }
}
let jSaved = '';
function saveJournal() {
  if (!jKey) return;
  const t = JSON.stringify(J); if (t === jSaved) return;
  try { localStorage.setItem(jKey, t); jSaved = t; } catch { /* stockage indisponible */ }
}
function noteCounters(d) {
  const i = num(d.IGNERRORS), o = num(d.OVERTMPERRORS), now = Date.now(); if (i === null && o === null) return;
  const l = J.cnt[J.cnt.length - 1];
  if (l && l.i === i && l.o === o) l.u = now; else J.cnt.push({ t: now, u: now, i, o });
  J.cnt = J.cnt.slice(-20); saveJournal();
}
let jSince = {}, jVisible = Date.now();
document.addEventListener('visibilitychange', () => { jVisible = Date.now(); jSince = {}; });
function journalTick() {
  if (document.hidden || !CFG.mode) return;
  const now = Date.now(), c = connState(), fresh = now - S.lastData < 60000, P = {};
  if (isAlarm() && fresh) P['a' + status()] = `${STATUS_TEXT[status()] || 'Alarme'} (code ${status()})`;
  if (c.cls === 'bad') P['c' + c.title] = c.title;
  else if (CFG.mode === 'mqtt' && c.cls === 'ok' && S.lastData && now - S.lastData > 90000 && now - jVisible > 90000) P.n = 'Le poêle ne répond plus aux demandes';
  for (const k of Object.keys(P)) {
    jSince[k] = jSince[k] || now;
    if (J.ev.some((e) => e.k === k && !e.e)) continue;
    if (k[0] === 'c' && now - jSince[k] < 20000) continue; // petite coupure au réveil du téléphone : ce n'est pas une panne
    J.ev.push({ k, x: P[k], t: jSince[k] });
  }
  for (const k of Object.keys(jSince)) if (!P[k]) delete jSince[k];
  for (const e of J.ev) if (!e.e && !P[e.k] && c.cls === 'ok' && fresh) e.e = now;
  J.ev = J.ev.filter((e) => !e.e || now - e.e < DAY_MS).slice(-30);
  saveJournal();
}
setInterval(journalTick, 5000);

const hm = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const dhm = (t) => { const d = new Date(t); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${hm(t)}`; };
const ago = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 1 ? 'moins d\'1 min' : m < 60 ? `${m} min` : m < 2880 ? `${Math.floor(m / 60)} h ${pad(m % 60)}` : `${Math.floor(m / 1440)} j ${Math.floor((m % 1440) / 60)} h`; };
function errorLines() {
  const now = Date.now(), from = now - DAY_MS, l = [];
  for (const e of J.ev) if (!e.e || e.e > from) l.push([e.t, `- ${dhm(e.t)} : ${e.x}${e.e ? `, fini à ${hm(e.e)}` : ', toujours en cours'}`]);
  for (let i = 1; i < J.cnt.length; i++) {
    const a = J.cnt[i - 1], b = J.cnt[i]; if (b.t < from) continue;
    const when = b.t - a.u < 180000 ? `vers ${dhm(b.t)}` : `entre ${dhm(a.u)} et ${dhm(b.t)}`;
    const di = (b.i ?? 0) - (a.i ?? 0), dd = (b.o ?? 0) - (a.o ?? 0);
    if (di > 0) l.push([b.t, `- ${di} allumage${di > 1 ? 's' : ''} raté${di > 1 ? 's' : ''} ${when}`]);
    if (dd > 0) l.push([b.t, `- ${dd} surchauffe${dd > 1 ? 's' : ''} ${when}`]);
  }
  if (J.boot > from) l.push([J.boot, `- ${dhm(J.boot)} : le module a redémarré (coupure de courant ?)`]);
  return l.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
let APP_VERSION = '';
// Dans l'appli Android, c'est Android qui connaît la version installée (version.json est celui de l'APK, pas de la mise à jour)
try { APP_VERSION = JSON.parse(APK.updateInfo()).name || ''; } catch { /* navigateur */ }
if (!APP_VERSION) fetch('version.json').then((r) => r.json()).then((v) => { APP_VERSION = v.name || ''; }).catch(() => {});

/* Un SMS avec « ê » ou « ° » coûte deux fois plus cher : on garde les seules lettres accentuées prévues par le SMS (é è à ù). */
const smsText = (t) => t.replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/ ?°C/g, ' C').replace(/[’‘]/g, "'").replace(/[«»]/g, '"').replace(/…/g, '...')
  .replace(/[êëâîïôûç]/g, (c) => ({ ê: 'e', ë: 'e', â: 'a', î: 'i', ï: 'i', ô: 'o', û: 'u', ç: 'c' }[c])).replace(/[ÈÊ]/g, 'E').replace(/À/g, 'A');
function helpMessage() {
  const d = S.d, s = status(), t = (v) => fr(num(v), num(v) % 1 ? 1 : 0), has = (v) => num(v) !== null, c = connState();
  const l = [`Bonjour${HELPER.name ? ' ' + HELPER.name : ''}, j'ai besoin d'aide avec le poêle.`, `Relevé du ${dhm(Date.now())}`];
  if (CFG.mode === 'demo') l.unshift('ESSAI : poêle simulé (mode démo), valeurs inventées', '');
  const add = (...x) => { const y = x.filter(Boolean).join(', '); if (y) l.push(y); };
  const age = S.lastData ? Date.now() - S.lastData : null;

  if (DIAG.last && Date.now() - DIAG.last < 15 * 60000) l.push('', `DIAGNOSTIC ${hm(DIAG.last)}`, DIAG.sum);
  l.push('', 'POÊLE');
  if (s === null) l.push('Aucune information reçue du poêle');
  else {
    l.push(`${isAlarm() ? 'ALARME : ' : 'État : '}${STATUS_TEXT[s] || 'inconnu'} (code ${s})`);
    if (age > 60000) l.push(`Attention, infos vieilles de ${ago(age)}`);
    const p = roomProbe();
    add(has(d[p]) && `Pièce ${t(d[p])} °C`, has(d.SETP) && `demandé ${t(d.SETP)} °C`);
    add(has(d.PWR) && `Force du feu ${d.PWR}/5${isAutoPower() ? ' (auto)' : ''}`, has(d.F2L) && `ventilation ${String(FAN_LABEL[d.F2L] ?? d.F2L).toLowerCase()}`);
    add(has(d.T3) && `Fumées ${t(d.T3)} °C`, has(d.F1RPM) && `extracteur ${d.F1RPM} tr/min`);
    add(has(d.DP) && `Dépression ${d.DP} Pa (cible ${d.DPT ?? '?'})`, has(d.FDR) && `vis à granulés ${t(d.FDR)} s`);
    const o = ['T1', 'T2', 'T4', 'T5'].filter((k) => k !== p && num(d[k])).map((k) => `${k} ${t(d[k])}`);
    if (o.length) l.push('Autres sondes : ' + o.join(', '));
    add(has(d.BECO) && `Mode éco ${ecoOn() ? 'oui' : 'non'}`, (d.CHRSTATUS !== undefined || d.CHRON !== undefined) && `programmation ${chronoOn() ? 'active' : 'inactive'}`, d.TIMER && 'minuteur en cours');
  }

  const w = S.sys.WiFi || {}, core = S.sys.Core || {}, rssi = num(w.rssi) ?? num(String(stdt().WPWR || '').replace(/[^-\d]/g, ''));
  l.push('', 'CONNEXION');
  l.push(`Téléphone : ${S.broker === 'online' || CFG.mode === 'demo' ? 'connecté au serveur' : S.authErr || S.topicErr ? 'refusé par le serveur' : 'non connecté'}`);
  l.push(`Module : ${{ 0: 'hors ligne (débranché ou sans Internet)', 1: 'en ligne, mais ne parle plus au poêle', 2: 'en ligne, relié au poêle' }[S.module] || 'aucune réponse'}`);
  if (c.cls === 'bad') l.push('Appli : ' + c.title);
  if (rssi) l.push(`Wi-Fi du module ${rssi} dBm (${rssi >= -67 ? 'bon' : rssi >= -75 ? 'moyen' : 'faible'})`);
  if (J.boot) l.push(S.module === '2' || S.module === '1' ? `Module allumé depuis ${ago(Date.now() - J.boot)}` : `Dernier démarrage connu du module ${dhm(J.boot)}`);
  const sd = d.STOVE_DATETIME ? new Date(String(d.STOVE_DATETIME).replace(' ', 'T')) : null;
  if (sd && !isNaN(sd) && S.timeAt) { const m = Math.round(Math.abs(sd - S.timeAt) / 60000); l.push(m > 5 ? `Heure du poêle fausse de ${ago(m * 60000)}` : 'Heure du poêle juste'); }

  l.push('', 'ERREURS 24 H');
  const er = errorLines();
  l.push(...(er.length ? er : ['Aucune erreur notée']));
  if (!J.cnt.length) l.push('Compteurs du poêle non lus');
  else if (J.cnt[0].t > Date.now() - DAY_MS) l.push(`Suivi depuis le ${dhm(J.cnt[0].t)}`);
  l.push('(alarmes et coupures notées seulement appli ouverte)');

  if (has(d.IGN)) {
    l.push('', 'COMPTEURS');
    l.push(`${d.IGN} allumages dont ${d.IGNERRORS ?? '?'} ratés, ${d.OVERTMPERRORS ?? '?'} surchauffe(s)`);
    add(d.POWERTIME && `Chauffe ${hours(d.POWERTIME)}`, d.SERVICETIME && `depuis entretien ${hours(d.SERVICETIME)}`);
    add(d.ONTIME && `Depuis allumage ${hours(d.ONTIME)}`, has(d.PQT) && `${d.PQT} kg brûlés`);
  }
  const st = stdt(), v = (k) => d[k] ?? '?';
  l.push('', 'TECHNIQUE');
  l.push(`Codes ${v('STATUS')}/${v('LSTATUS')}/${v('FSTATUS')}, erreurs ${v('EFLAGS')}, entrées ${v('IN')}, sorties ${v('OUT')}`);
  add(st.MOD !== undefined && `Poêle ${st.MOD}/${st.VER}`, st.SN && `n° ${st.SN}`.replace('°', 'o'));
  add(core.version && `Module ${core.version}`, APP_VERSION && `appli ${APP_VERSION}`);
  return smsText(l.join('\n'));
}
function fillHelpSheet() {
  const has = phoneOk(HELPER.phone), msg = has ? helpMessage() : '';
  $('helpSheetText').textContent = has ? `Demander de l'aide à ${HELPER.name || HELPER.phone} ?` : 'Aucun numéro enregistré';
  $('helpSheetMsg').textContent = has ? msg : 'La personne qui a installé l\'application peut ajouter son numéro dans Réglages, puis « Afficher les réglages avancés », puis « Personne à prévenir ».';
  for (const id of ['helpSms', 'helpCall']) $(id).classList.toggle('hidden', !has);
  if (!has) return;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  $('helpSms').href = `sms:${HELPER.phone}${ios ? '&' : '?'}body=${encodeURIComponent(msg)}`;
  $('helpCall').href = 'tel:' + HELPER.phone;
}
/* Le compte rendu s'affiche tout de suite, puis se complète avec une lecture toute fraîche du poêle */
async function openHelpSheet() {
  journalTick(); fillHelpSheet();
  $('helpSheet').classList.remove('hidden');
  if (!phoneOk(HELPER.phone) || !stoveReachable()) return;
  $('helpWait').classList.remove('hidden');
  await Promise.race([refreshAll(), new Promise((ok) => setTimeout(ok, 15000))]).catch(() => {});
  $('helpWait').classList.add('hidden');
  journalTick();
  if (!$('helpSheet').classList.contains('hidden')) fillHelpSheet();
}
$('helpClose').onclick = () => $('helpSheet').classList.add('hidden');
$('helpSheet').onclick = (e) => { if (e.target.id === 'helpSheet') $('helpSheet').classList.add('hidden'); };
$('helperName').value = HELPER.name; $('helperPhone').value = HELPER.phone;
$('helperSave').onclick = () => {
  const phone = cleanPhone($('helperPhone').value);
  if (phone && !phoneOk(phone)) return toast('Ce numéro ne semble pas complet.', true);
  HELPER = { name: $('helperName').value.trim(), phone };
  try { localStorage.setItem('monpoele.aide', JSON.stringify(HELPER)); } catch { return toast('Le téléphone n\'a pas pu enregistrer le numéro.', true); }
  toast(phone ? '✓ Numéro enregistré' : 'Numéro effacé');
  scheduleRender();
};
/* À propos et mentions légales */
$('legalBtn').onclick = () => { $('legalSheet').classList.remove('hidden'); $('legalSheet').firstElementChild.scrollTop = 0; };
$('legalClose').onclick = () => $('legalSheet').classList.add('hidden');
$('legalSheet').onclick = (e) => { if (e.target.id === 'legalSheet') $('legalSheet').classList.add('hidden'); };
document.querySelectorAll('[data-ico=auto]').forEach((e) => (e.innerHTML = AUTO_SVG));

/* Poêle animé au centre du cadran : il montre l'état réel lu sur le poêle */
const stoveColor = () => { try { return localStorage.getItem('monpoele.couleur') || 'anthracite'; } catch { return 'anthracite'; } };
const DIAL_STOVE = new StoveView($('dialStove'), () => {
  const s = status(), t = num(S.d.SETP);
  return { ...stoveScene(s, num(S.d.PWR)), lcd: isAlarm() ? '!' : isOn() && t !== null ? fr(t, 0) + '°' : '' };
});
/* Écran de chargement : la flamme naît puis grandit pendant l'attente */
const SPLASH_STOVE = new StoveView($('splashStove'), () => {
  const el = (Date.now() - (SPLASH.t0 || Date.now())) / 1000, bad = $('splash').classList.contains('failed');
  return bad ? stoveScene(0) : { fire: Math.min(0.8, 0.15 + el * 0.25), ember: 1, pellets: true, smoke: false, lcd: '' };
});
function applyStoveColor() {
  const c = stoveColor();
  DIAL_STOVE.setColor(c); SPLASH_STOVE.setColor(c);
  [...$('stoveColor').children].forEach((b) => b.classList.toggle('sel', b.dataset.c === c));
}
[...$('stoveColor').children].forEach((b) => (b.onclick = () => { // réglage de l'appli seulement, rien n'est envoyé au poêle
  try { localStorage.setItem('monpoele.couleur', b.dataset.c); } catch { /* stockage indisponible */ }
  applyStoveColor();
}));
$('modeHeatIcon').innerHTML = FLAME_SVG;

function renderHome() {
  DIAL_STOVE.update();
  const s = status();
  const on = isOn();
  const target = shownTarget();
  const cur = num(S.d[roomProbe()]);
  const card = document.querySelector('.thermo-card');
  card.classList.toggle('off', !on);
  card.classList.toggle('heating', isHeating());

  $('arcTrack').setAttribute('d', arcPath(DIAL.a0, DIAL.a0 + DIAL.sweep));
  $('arcHit').setAttribute('d', arcPath(DIAL.a0, DIAL.a0 + DIAL.sweep));
  const ta = target !== null ? valueToAngle(target) : DIAL.a0;
  moveDial(ta);
  if (cur !== null) {
    const [mx, my] = polar(valueToAngle(cur));
    $('curMarker').setAttribute('cx', mx); $('curMarker').setAttribute('cy', my);
    $('curMarker').style.display = '';
  } else $('curMarker').style.display = 'none';

  let action = '—';
  if (s !== null) {
    if (s === 0) action = 'Éteint';
    else if (s === 1) action = 'Éteint · programmation';
    else if (s >= 2 && s <= 5) action = 'Allumage…';
    else if (s >= 6 && s <= 8) action = 'Chauffe';
    else if (s === 9) action = 'Veille éco';
    else if (s === 10) action = 'Extinction…';
    else if (s === 11) action = 'Nettoyage';
    else if (s === 12) action = 'Refroidissement';
    else if (s === 17) action = 'Maintien';
    else if (s >= 239) action = '⚠️ Alarme';
    else action = STATUS_TEXT[s] || 'État ' + s;
  }
  $('actionLabel').textContent = action;
  $('targetValue').textContent = target === null ? '--' : (setpStep() < 1 ? fr(target, 1) : fr(target, 0));
  $('currentValue').textContent = cur === null ? '--' : fr(cur, 1);
  $('sendingLabel').classList.toggle('hidden', !sendTimer);

  // Boutons marche / arrêt : le bouton coloré montre l'état, l'autre dit ce qu'il fait
  const igniting = s !== null && s >= 2 && s <= 5, stopping = s === 10 || s === 12;
  $('modeOff').classList.toggle('sel', s !== null && !on);
  $('modeHeat').classList.toggle('sel', on);
  $('modeOffText').textContent = stopping ? 'Extinction…' : (s !== null && !on) ? 'Éteint' : 'Éteindre';
  $('modeHeatText').textContent = igniting ? 'Allumage…' : on ? 'Allumé' : 'Allumer';
  if (!dialDrag) $('homeSentence').innerHTML = homeSentence(s, target, cur); // une phrase qui change de hauteur ferait sauter le cadran sous le doigt
  document.querySelector('.modes').classList.toggle('hidden', !hasOnOff());

  // Force du feu
  $('powerCard').classList.toggle('hidden', !hasPower());
  const pwr = num(S.d.PWR);
  const fl = $('flames');
  if (!fl.children.length) {
    for (let i = 1; i <= 5; i++) {
      const b = document.createElement('button');
      b.className = 'flame'; b.dataset.p = i;
      b.innerHTML = `${FLAME_SVG}<small>${i}</small>`;
      b.setAttribute('aria-label', 'Force du feu ' + i);
      b.onclick = () => setPower(i);
      fl.appendChild(b);
    }
  }
  [...fl.children].forEach((b) => b.classList.toggle('on', pwr !== null && Number(b.dataset.p) <= pwr));
  // Régulation automatique : sur le Delphine (notice, menu Ventilation), « Auto » règle seul la ventilation ET la force du feu
  const autoPwr = isAutoPower();
  fl.classList.toggle('auto', autoPwr);
  $('powerAuto').classList.toggle('hidden', !(hasRoomFan() && (hasFanAuto() || autoPwr)));
  $('powerAuto').classList.toggle('sel', autoPwr);
  $('powerAuto').innerHTML = AUTO_SVG + (autoPwr ? ' Automatique : activé' : ' Automatique');
  $('powerHint').textContent = autoPwr
    ? `Le poêle choisit tout seul la force du feu${pwr ? ` (en ce moment ${pwr} sur 5)` : ''} et la ventilation, selon la température de la pièce. Touchez une flamme pour choisir vous-même.`
    : pwr ? `Force du feu : ${pwr} sur 5. Plus il y a de flammes, plus le poêle chauffe fort.` : 'Plus il y a de flammes, plus le poêle chauffe fort.';

  // Ventilation
  $('fanCard').classList.toggle('hidden', !hasRoomFan());
  const f = num(S.d.F2L);
  const vals = [0, 1, 2, 3, 4, 5, 6].concat(hasFanAuto() || f === 7 ? [7] : []);
  const fc = $('fanChips');
  const key = vals.join(',');
  if (fc.dataset.k !== key) {
    fc.dataset.k = key;
    fc.innerHTML = vals.map((v) => `<button class="chip" data-v="${v}">${v === 7 ? AUTO_SVG + ' ' : v === 6 ? '💨 ' : ''}${FAN_LABEL[v] ?? v}</button>`).join('');
    [...fc.children].forEach((b) => (b.onclick = () => setFan(Number(b.dataset.v))));
  }
  [...fc.children].forEach((b) => b.classList.toggle('sel', Number(b.dataset.v) === f));

  // Infos
  renderAuto();
}

/* Encadré « Automatique » : ce que le poêle va faire tout seul */
const ecoOn = () => num(S.d.BECO) === 1;
const ecoDelta = () => num(S.d.SECO) ?? 0.6;
function nextChronoEvent() {
  if (!chronoOn()) return null;
  const now = todayIdx() * 1440 + nowMin();
  const ev = [];
  const gap = chronoUsesModule() ? !!(S.cjrd && S.cjrd.chr && S.cjrd.chr.gap) : true;
  for (let d = 0; d < 7; d++) {
    const slots = daySlots(d);
    if (!slots) return null;
    slots.forEach((sl, i) => {
      ev.push({ at: d * 1440 + sl.start, on: true, name: sl.name, temp: sl.temp });
      const nextStartsNow = slots.some((o, j) => j !== i && o.start === sl.end);
      if (gap && !nextStartsNow) ev.push({ at: d * 1440 + sl.end, on: false });
    });
  }
  if (!ev.length) return null;
  ev.forEach((e) => { e.wait = (e.at - now + 10080) % 10080 || 10080; });
  ev.sort((a, b) => a.wait - b.wait);
  return ev.find((e) => !(e.on && isOn())) || null;
}
function whenText(waitMin) {
  const t = new Date(Date.now() + waitMin * 60000);
  const hm = `${pad(t.getHours())}:${pad(t.getMinutes())}`;
  const days = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - new Date(new Date().setHours(0, 0, 0, 0))) / 86400000);
  if (days === 0) return `aujourd'hui à ${hm}`;
  if (days === 1) return `demain à ${hm}`;
  return `${DAYS[(t.getDay() + 6) % 7].toLowerCase()} à ${hm}`;
}
function renderAuto() {
  const lines = [];
  const s = status(), setp = num(S.d.SETP), cur = num(S.d[roomProbe()]);
  const dec = setpStep() < 1 || ecoDelta() % 1 ? 1 : 0;
  if (s === 9) {
    lines.push(['💤', `<b>En veille éco.</b> Il se rallumera tout seul quand la pièce descendra sous <b>${fr(setp - ecoDelta(), 1)} °C</b>${cur !== null ? ` (il fait ${fr(cur, 1)} °C)` : ''}.`]);
  } else if (ecoOn() && setp !== null && isOn()) {
    lines.push(['🌿', `<b>Mode éco activé.</b> Il s'éteindra tout seul quand la pièce aura atteint ${fr(setp, dec)} °C, puis se rallumera sous <b>${fr(setp - ecoDelta(), 1)} °C</b>.`]);
  } else if (S.d.BECO !== undefined && !ecoOn() && isOn()) {
    lines.push(['🔥', 'Mode éco désactivé : le poêle reste allumé et baisse sa flamme quand la pièce est chaude.']);
  }
  if (isOn() && isAutoPower()) lines.push(['🔥', `Force du feu automatique${num(S.d.PWR) ? ` (en ce moment ${num(S.d.PWR)} sur 5)` : ''} : le poêle chauffe plus fort quand la pièce est froide, plus doucement près de la température demandée.`]);
  const t = S.d.TIMER;
  if (t) { const tt = timerText(t).replace(/^\S+ /, ''); lines.push(['⏲️', 'Minuteur : ' + esc(tt.charAt(0).toLowerCase() + tt.slice(1)) + '.']); }
  const e = nextChronoEvent();
  if (e) {
    lines.push([e.on ? '📅' : '📅', e.on
      ? `Prochain allumage automatique : <b>${whenText(e.wait)}</b> (${esc(e.name)}${e.temp !== null && e.temp !== undefined ? ', ' + fr(e.temp, e.temp % 1 ? 1 : 0) + ' °C' : ''}).`
      : `Prochaine extinction automatique : <b>${whenText(e.wait)}</b>.`]);
  } else if (S.d.CHRSTATUS !== undefined || S.d.CHRON !== undefined) {
    if (!chronoOn()) lines.push(['📅', 'Programmation désactivée.']);
  }
  if (!lines.length) lines.push(['✋', 'Aucun allumage ni extinction automatique prévu.']);
  const html = lines.map(([i, t]) => `<div><span class="ai">${i}</span><span>${t}</span></div>`).join('');
  if ($('autoLines').innerHTML !== html) $('autoLines').innerHTML = html;
}

/* Glisser sur le cadran */
(function setupDial() {
  const svg = $('dial');
  let rect = null, prev = 0, raw = 0, aim = 0, raf = 0;
  // Angle du doigt sur le cadran, de 0 (début de l'arc) à 360
  const relAngle = (e) => {
    const x = ((e.clientX - rect.left) / rect.width) * 220 - DIAL.cx, y = ((e.clientY - rect.top) / rect.height) * 220 - DIAL.cy;
    let a = (Math.atan2(y, x) * 180) / Math.PI - DIAL.a0;
    while (a < 0) a += 360;
    return { a: a % 360, d: Math.hypot(x, y), x, y };
  };
  const show = () => { // une image par rafraîchissement d'écran, et seulement le rond, l'arc et le nombre
    raf = 0;
    if (!dialDrag) return;
    drawDial(DIAL.a0 + aim);
    const v = angleToValue(DIAL.a0 + aim);
    if (v !== localTarget) { localTarget = v; $('targetValue').textContent = setpStep() < 1 ? fr(v, 1) : fr(v, 0); DIAL_STOVE.update(); }
  };
  const follow = (e) => {
    const p = relAngle(e);
    if (p.d < 12) return; // trop près du centre, l'angle n'a plus de sens
    let turn = p.a - prev; prev = p.a;
    if (turn > 180) turn -= 360; else if (turn < -180) turn += 360;
    raw = Math.min(DIAL.sweep + 90, Math.max(-90, raw + turn)); // on additionne les petits mouvements : pas de saut d'un bout de l'arc à l'autre
    aim = Math.min(DIAL.sweep, Math.max(0, raw));
    if (!raf) raf = requestAnimationFrame(show);
  };
  svg.addEventListener('pointerdown', (e) => {
    if (dialDrag || num(S.d.SETP) === null) return;
    rect = svg.getBoundingClientRect();
    const p = relAngle(e);
    if (p.d < DIAL.r - 30 || p.d > DIAL.r + 25) return;
    if (!canWrite()) return;
    e.preventDefault();
    const [hx, hy] = polar(dialAngle);
    const onHandle = Math.hypot(p.x + DIAL.cx - hx, p.y + DIAL.cy - hy) < 28;
    dialDrag = true; try { e.target.setPointerCapture(e.pointerId); } catch { /* rien */ }
    clearTimeout(sendTimer); sendTimer = null;
    startSetpEdit();
    localTarget = shownTarget();
    svg.classList.add('dragging');
    prev = p.a;
    raw = onHandle ? dialAngle - DIAL.a0 : p.a <= DIAL.sweep ? p.a : p.a > 315 ? 0 : DIAL.sweep; // pris par le rond : il ne saute pas sous le doigt
    aim = Math.min(DIAL.sweep, Math.max(0, raw));
    if (!raf) raf = requestAnimationFrame(show);
  });
  svg.addEventListener('pointermove', (e) => { if (dialDrag) follow(e); });
  const end = () => {
    if (!dialDrag) return;
    if (raf) { cancelAnimationFrame(raf); show(); }
    dialDrag = false; svg.classList.remove('dragging');
    if (localTarget !== null) queueSetp(); else scheduleRender();
  };
  // Sans cela, Android prend le geste pour un défilement de la page et coupe le mouvement après quelques pixels
  for (const t of ['touchstart', 'touchmove']) svg.addEventListener(t, (e) => { if (dialDrag && e.cancelable) e.preventDefault(); }, { passive: false });
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
})();

function nudge(dir) {
  const cur = shownTarget();
  if (cur === null || (localTarget === null && !canWrite())) return;
  const { min, max } = setpRange();
  const step = setpStep();
  startSetpEdit();
  localTarget = Math.min(max, Math.max(min, Math.round((cur + dir * step) * 10) / 10));
  if (navigator.vibrate) navigator.vibrate(10);
  queueSetp();
}
function queueSetp() {
  clearTimeout(sendTimer);
  sendTimer = setTimeout(sendSetp, 1200);
  scheduleRender();
}
async function sendSetp() {
  const v = localTarget;
  sendTimer = null;
  if (v === null) return;
  // Le poêle a peut-être été réglé sur son écran entre-temps : la relecture lancée au premier appui doit être finie
  if (setpCheck) { await setpCheck; if (localTarget === null) return; }
  setpBase = null;
  const c = fineStep() ? `SET STPF ${v.toFixed(1)}` : `SET SETP ${Math.round(v)}`;
  try {
    const r = await cmd(c, `✓ Température réglée sur ${fr(v, fineStep() ? 1 : 0)} °C`);
    if (r && r.SUCCESS) S.d.SETP = v;
  } catch { /* message déjà affiché */ }
  if (!sendTimer) localTarget = null;
  scheduleRender();
}
$('btnMinus').onclick = () => nudge(-1);
$('btnPlus').onclick = () => nudge(1);

$('modeHeat').onclick = async () => {
  if (isOn()) { toast('Le poêle est déjà allumé 🔥'); return; }
  if ([10, 12].includes(status())) { toast('Le poêle refroidit. Vous pourrez le rallumer dans quelques minutes.', true); return; }
  if (isAlarm()) { toast('Réinitialisez d\'abord l\'alarme (en haut).', true); return; }
  await cmd('CMD ON', '🔥 Allumage demandé ! Le poêle démarre (quelques minutes).').catch(() => {});
  setTimeout(() => cmd('GET ALLS', null, { quiet: true }).catch(() => {}), 3000);
};
$('modeOff').onclick = async () => {
  if (!isOn()) { toast(isAlarm() ? 'Pour arrêter l\'alarme, utilisez le bouton du bandeau rouge.' : 'Le poêle est déjà éteint.'); return; }
  if (!canWrite() || !(await confirmBox('power', 'Éteindre le poêle ?'))) return;
  await cmd('CMD OFF', 'Extinction demandée. Le poêle refroidit doucement.', { confirmed: true }).catch(() => {});
  setTimeout(() => cmd('GET ALLS', null, { quiet: true }).catch(() => {}), 3000);
};
async function setPower(p) {
  if (isAutoPower()) {
    // Reprendre la main : on quitte « Auto » en remettant la dernière ventilation choisie, puis la force du feu
    if (!canWrite()) return;
    const f = lastManualFan();
    if (!(await confirmBox('🔥', `Arrêter le réglage automatique ? La force du feu passera sur ${p} et la ventilation sur « ${FAN_LABEL[f] ?? f} ».`))) return;
    const r1 = await cmd('SET RFAN ' + f, null, { confirmed: true }).catch(() => null);
    if (!(r1 && r1.SUCCESS)) return;
    S.d.F2L = f;
    const r2 = await cmd('SET POWR ' + p, `Réglage manuel : force du feu ${p} 🔥`, { confirmed: true }).catch(() => null);
    if (r2 && r2.SUCCESS) S.d.PWR = p;
    scheduleRender();
    return;
  }
  const r = await cmd('SET POWR ' + p, `Force du feu : ${p} 🔥`).catch(() => null);
  if (r && r.SUCCESS) { S.d.PWR = p; scheduleRender(); }
}
async function setFan(v) {
  const r = await cmd('SET RFAN ' + v, v === 7 ? 'Automatique : le poêle règle seul la force du feu et la ventilation' : 'Ventilation : ' + (FAN_LABEL[v] ?? v)).catch(() => null);
  if (r && r.SUCCESS) {
    if (v !== 7) try { localStorage.setItem('monpoele.fan', String(v)); } catch {}
    S.d.F2L = v; scheduleRender();
  }
}
$('powerAuto').onclick = () => {
  if (isAutoPower()) { toast('Le réglage automatique est déjà activé. Touchez une flamme pour choisir vous-même la force du feu.'); return; }
  setFan(7);
};

/* ----- Programmes ----- */
const TIMER_PRESETS = [[30, '30 min'], [60, '1 h'], [120, '2 h'], [240, '4 h'], [480, '8 h']];
(function setupTimerButtons() {
  for (const [id, action] of [['timerOn', 1], ['timerOff', 0]]) {
    $(id).innerHTML = TIMER_PRESETS.map(([m, l]) => `<button class="chip" data-m="${m}">${l}</button>`).join('');
    [...$(id).children].forEach((b) => (b.onclick = () => setTimer(action, Number(b.dataset.m))));
  }
  $('timerCancel').onclick = () => setTimer(0, 0);
  $('timerAtGo').onclick = () => {
    const target = hhmmToMin($('timerAtTime').value);
    let m = target - nowMin();
    if (m <= 0) m += 1440;
    setTimer(Number($('timerAtAction').value), m);
  };
})();
async function setTimer(action, minutes) {
  if (S.wpcOk === null) { toast('Vérification du module en cours, réessayez dans un instant.', true); return; }
  if (!S.wpcOk) { toast('Le minuteur demande une mise à jour du module WPala.', true); return; }
  const label = minutes === 0 ? 'Minuteur annulé' : `✓ Le poêle ${action ? 's\'allumera' : 's\'éteindra'} dans ${durTxt(minutes)}`;
  await cmd(`WPC TMWR ${action} ${minutes}`, label).catch(() => {});
  cmd('WPC ALLS', null, { quiet: true }).catch(() => {});
}

let chronoBusy = false;
$('chronoSwitch').onchange = async (e) => {
  const v = e.target.checked ? 1 : 0;
  const c = S.wpcOk ? `WPC CHWR ${v}` : `SET CSST ${v}`;
  chronoBusy = true;
  try {
    const r = await cmd(c, v ? '✓ Programmation activée' : 'Programmation désactivée').catch(() => null);
    if (!r || !r.SUCCESS) { e.target.checked = !v; return; }
    await cmd('GET ALLS', null, { quiet: true }).catch(() => {});
    if (S.wpcOk) await cmd('WPC ALLS', null, { quiet: true }).catch(() => {});
  } finally { chronoBusy = false; renderProg(false); }
};

/* Plages d'un jour, quelle que soit la programmation : [{start, end, name, temp, color}] */
function daySlots(dayIdx) {
  if (chronoUsesModule() && S.cjrd && S.cjrd.chr) {
    const chr = S.cjrd.chr;
    return parseDay(chr.w[dayIdx]).map((sl) => {
      const p = chr.p[sl.prog - 1];
      return { start: sl.start, end: sl.end, name: p ? p[0] : '?', temp: p ? p[1] / 10 : null, color: PROG_COLORS[(sl.prog - 1) % 8] };
    });
  }
  if (S.chrd) {
    const D = S.chrd['D' + (dayIdx + 1)] || {};
    const out = [];
    for (const m of ['M1', 'M2', 'M3']) {
      const pn = D[m];
      if (!pn || pn === 'OFF') continue;
      const P = S.chrd[pn];
      if (!P) continue;
      const st = hhmmToMin(P.START), en = hhmmToMin(P.STOP);
      if (en > st) out.push({ start: st, end: en, name: 'Programme ' + pn.slice(1), temp: num(P.CHRSETP), color: PROG_COLORS[(Number(pn.slice(1)) - 1) % 8] });
      else if (en < st) { out.push({ start: st, end: 1440, name: 'Programme ' + pn.slice(1), temp: num(P.CHRSETP), color: PROG_COLORS[(Number(pn.slice(1)) - 1) % 8] }); }
    }
    return out.sort((a, b) => a.start - b.start);
  }
  return null;
}
function parseDay(str) {
  if (!str) return [];
  return String(str).split(',').filter(Boolean).map((x) => {
    const m = x.match(/^(\d+)-(\d+):(\d+)$/);
    return m ? { start: Number(m[1]), end: Number(m[2]), prog: Number(m[3]) } : null;
  }).filter(Boolean);
}

function renderDayBar(el, slots) {
  const n = nowMin();
  el.innerHTML = (slots || []).map((s) => `<div class="seg" style="left:${(s.start / 1440) * 100}%;width:${((s.end - s.start) / 1440) * 100}%;background:${s.color}"></div>`).join('')
    + `<div class="now" style="left:${(n / 1440) * 100}%"></div>`;
  if (!el.nextElementSibling || !el.nextElementSibling.classList.contains('daybar-scale')) {
    el.insertAdjacentHTML('afterend', '<div class="daybar-scale"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>24h</span></div>');
  }
}

function renderProg(rebuildEditor) {
  const t = S.d.TIMER;
  $('timerActive').classList.toggle('hidden', !t);
  $('timerSet').classList.toggle('hidden', !!t || S.wpcOk === false);
  $('timerOld').classList.toggle('hidden', S.wpcOk !== false);
  if (t) $('timerText').textContent = timerText(t);

  const on = chronoOn();
  if (!chronoBusy) $('chronoSwitch').checked = on;
  let info = chronoUsesModule() ? 'Gérée par le module WPala.' : 'Gérée par le poêle.';
  if (chronoUsesModule() && on) {
    const st = S.d.CHRST;
    if (st === 'slot' && S.d.CHRPROG) info += ` En ce moment : « ${S.d.CHRPROG} ».`;
    else if (st === 'gap') info += ' En ce moment : entre deux plages.';
    else if (st === 'paused') info += ' En pause (heure inconnue).';
  }
  if (!on) info += ' Le poêle ne s\'allume et ne s\'éteint pas tout seul.';
  $('chronoInfo').textContent = info;

  const slots = daySlots(todayIdx());
  renderDayBar($('todayBar'), slots);
  const n = nowMin();
  $('todayList').innerHTML = slots === null ? '<p class="hint">Chargement…</p>'
    : !slots.length ? '<p class="hint">Aucune plage aujourd\'hui.</p>'
      : slots.map((s) => `<div class="slot${n >= s.start && n < s.end ? ' cur' : ''}"><span><span class="colorbox" style="background:${s.color}"></span>${minToHHMM(s.start)} → ${minToHHMM(s.end)}</span><span>${esc(s.name)}${s.temp !== null ? ' · ' + fr(s.temp, s.temp % 1 ? 1 : 0) + ' °C' : ''}</span></div>`).join('');

  $('chronoSourceBox').classList.toggle('hidden', !S.wpcOk);
  [...$('chronoSource').children].forEach((b) => b.classList.toggle('sel', Number(b.dataset.src) === (chronoUsesModule() ? 1 : 0)));
  if (rebuildEditor || !$('editorBody').dataset.built) buildEditor();
}

$('chronoSource').addEventListener('click', async (e) => {
  const b = e.target.closest('.chip');
  if (!b) return;
  const src = Number(b.dataset.src);
  if (src === (chronoUsesModule() ? 1 : 0)) return;
  if (!canWrite()) return;
  const ok = await confirmBox('📅', src ? 'Confier la programmation au module WPala ? La programmation du poêle sera désactivée.' : 'Confier la programmation au poêle ?');
  if (!ok) return;
  await cmd('WPC CJWR ' + JSON.stringify({ chrsrc: src }), '✓ C\'est noté', { confirmed: true }).catch(() => {});
  await cmd('WPC ALLS', null, { quiet: true }).catch(() => {});
  await cmd('GET ALLS', null, { quiet: true }).catch(() => {});
  delete $('editorBody').dataset.built;
  loadChrono();
});

/* --- Éditeur : programmation du module (WPC) --- */
let ED = null;
// Une modification en cours dans l'éditeur : il ne sera pas remplacé par la relecture automatique
['input', 'change', 'click'].forEach((ev) => $('editorBody').addEventListener(ev, (e) => {
  if (ED && (ev !== 'click' || e.target.closest('button'))) ED.touched = true;
}));
function buildEditor() {
  const body = $('editorBody');
  body.dataset.built = '1';
  if (chronoUsesModule()) {
    if (!S.cjrd || !S.cjrd.chr) { body.innerHTML = '<p class="hint">Chargement…</p>'; delete body.dataset.built; return; }
    ED = { kind: 'wpc', chr: JSON.parse(JSON.stringify(S.cjrd.chr)) };
    ED.days = ED.chr.w.map(parseDay);
  } else {
    if (!S.chrd) { body.innerHTML = '<p class="hint">Chargement…</p>'; delete body.dataset.built; return; }
    ED = { kind: 'stove', chrd: JSON.parse(JSON.stringify(S.chrd)), orig: JSON.parse(JSON.stringify(S.chrd)) };
  }
  drawEditor();
}

function progOptions(sel, withNone) {
  const chr = ED.chr;
  let h = withNone ? `<option value="0">—</option>` : '';
  chr.p.forEach((p, i) => { if (p) h += `<option value="${i + 1}"${sel === i + 1 ? ' selected' : ''}>${esc(p[0])}</option>`; });
  return h;
}
function settingOptions(values, sel, labels) {
  let h = `<option value=""${sel === null ? ' selected' : ''}>Inchangé</option>`;
  for (const v of values) h += `<option value="${v}"${sel === v ? ' selected' : ''}>${labels ? (labels[v] ?? v) : v}</option>`;
  return h;
}

function drawEditor() {
  const body = $('editorBody');
  if (ED.kind === 'wpc') {
    const chr = ED.chr;
    let h = '<h3>Programmes</h3><p class="hint">Un programme = une température (et si besoin une force du feu et une ventilation).</p>';
    chr.p.forEach((p, i) => {
      if (!p) return;
      const fanVals = [0, 1, 2, 3, 4, 5, 6].concat(hasFanAuto() ? [7] : []);
      h += `<div class="prog" data-i="${i}">
        <div class="row"><span class="colorbox" style="background:${PROG_COLORS[i]}"></span>
          <input type="text" maxlength="16" value="${esc(p[0])}" data-f="name" aria-label="Nom du programme">
          <button class="iconbtn" data-act="delprog" aria-label="Supprimer">🗑️</button></div>
        <div class="row"><span>Température</span><div class="stepper"><button class="iconbtn" data-act="tminus">−</button><b>${fr(p[1] / 10, p[1] % 10 ? 1 : 0)} °C</b><button class="iconbtn" data-act="tplus">+</button></div></div>
        ${hasPower() ? `<div class="row"><span>Force du feu</span><select data-f="power">${settingOptions([1, 2, 3, 4, 5], p[2])}</select></div>` : ''}
        ${hasRoomFan() ? `<div class="row"><span>Ventilation</span><select data-f="fan">${settingOptions(fanVals, p[3], FAN_LABEL)}</select></div>` : ''}
      </div>`;
    });
    if (chr.p.some((p) => !p)) h += '<button class="btn secondary" data-act="addprog">+ Ajouter un programme</button>';
    h += '<h3>Semaine</h3>';
    ED.days.forEach((slots, d) => {
      h += `<div class="day" data-d="${d}"><div class="day-head"><span>${DAYS[d]}</span><button class="chip" data-act="copyday">Copier sur tous les jours</button></div>`;
      slots.forEach((s, k) => {
        h += `<div class="slotline" data-k="${k}"><input type="time" value="${minToHHMM(s.start)}" data-f="start"><span>→</span>
          <input type="time" value="${minToHHMM(s.end % 1440)}" data-f="end"><select data-f="prog">${progOptions(s.prog)}</select>
          <button class="iconbtn" data-act="delslot" aria-label="Supprimer">✕</button></div>`;
      });
      if (slots.length < 8) h += '<button class="chip" data-act="addslot">+ Ajouter une plage</button>';
      h += '</div>';
    });
    h += `<h3>Options</h3>
      <label class="switch-row"><span>Éteindre le poêle entre deux plages</span><input type="checkbox" data-f="gap"${chr.gap ? ' checked' : ''}><span class="switch"></span></label>
      <label class="switch-row"><span>Ré-appliquer les réglages toutes les heures</span><input type="checkbox" data-f="rea"${chr.rea ? ' checked' : ''}><span class="switch"></span></label>
      <p class="hint">Une fin à 00:00 veut dire minuit (fin de journée).</p>
      <button class="btn wide" data-act="save">💾 Enregistrer la programmation</button>`;
    body.innerHTML = h;
  } else {
    const c = ED.chrd;
    let h = '<p class="hint">Le poêle propose 6 programmes (horaires + température) et jusqu\'à 3 programmes par jour.</p><h3>Programmes</h3>';
    for (let i = 1; i <= 6; i++) {
      const P = c['P' + i];
      h += `<div class="prog" data-p="${i}"><div class="row"><b><span class="colorbox" style="background:${PROG_COLORS[i - 1]}"></span>Programme ${i}</b></div>
        <div class="row"><input type="time" value="${P.START}" data-f="START"><span>→</span><input type="time" value="${P.STOP}" data-f="STOP"></div>
        <div class="row"><span>Température</span><div class="stepper"><button class="iconbtn" data-act="ctminus">−</button><b>${fr(P.CHRSETP, 0)} °C</b><button class="iconbtn" data-act="ctplus">+</button></div></div></div>`;
    }
    h += '<h3>Semaine</h3>';
    for (let d = 1; d <= 7; d++) {
      const D = c['D' + d];
      h += `<div class="day" data-dd="${d}"><div class="day-head"><span>${DAYS[d - 1]}</span><button class="chip" data-act="copystoveday">Copier sur tous les jours</button></div><div class="slotline">`;
      for (const m of ['M1', 'M2', 'M3']) {
        const cur = D[m] === 'OFF' ? 0 : Number(String(D[m]).slice(1));
        h += `<select data-m="${m}"><option value="0">—</option>${[1, 2, 3, 4, 5, 6].map((p) => `<option value="${p}"${cur === p ? ' selected' : ''}>P${p}</option>`).join('')}</select>`;
      }
      h += '</div></div>';
    }
    h += '<button class="btn wide" data-act="savestove">💾 Enregistrer la programmation</button>';
    body.innerHTML = h;
  }
}

$('editorBody').addEventListener('input', (e) => {
  const t = e.target;
  if (!ED) return;
  if (ED.kind === 'wpc') {
    const progEl = t.closest('.prog');
    if (progEl) {
      const p = ED.chr.p[Number(progEl.dataset.i)];
      if (t.dataset.f === 'name') p[0] = t.value;
      if (t.dataset.f === 'power') p[2] = t.value === '' ? null : Number(t.value);
      if (t.dataset.f === 'fan') p[3] = t.value === '' ? null : Number(t.value);
      return;
    }
    const dayEl = t.closest('.day');
    const line = t.closest('.slotline');
    if (dayEl && line) {
      const s = ED.days[Number(dayEl.dataset.d)][Number(line.dataset.k)];
      if (t.dataset.f === 'start' && t.value) s.start = hhmmToMin(t.value);
      if (t.dataset.f === 'end' && t.value) { s.end = hhmmToMin(t.value); if (s.end === 0) s.end = 1440; }
      if (t.dataset.f === 'prog') s.prog = Number(t.value);
      return;
    }
    if (t.dataset.f === 'gap') ED.chr.gap = t.checked;
    if (t.dataset.f === 'rea') ED.chr.rea = t.checked;
  } else {
    const progEl = t.closest('.prog');
    if (progEl && t.value) { ED.chrd['P' + progEl.dataset.p][t.dataset.f] = t.value; return; }
    const dayEl = t.closest('.day');
    if (dayEl && t.dataset.m) ED.chrd['D' + dayEl.dataset.dd][t.dataset.m] = Number(t.value) ? 'P' + t.value : 'OFF';
  }
});

$('editorBody').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || !ED) return;
  const act = b.dataset.act;
  const progEl = b.closest('.prog');
  const dayEl = b.closest('.day');
  if (ED.kind === 'wpc') {
    const chr = ED.chr;
    if (act === 'tminus' || act === 'tplus') {
      const p = chr.p[Number(progEl.dataset.i)];
      const { min, max } = setpRange();
      p[1] = Math.min(max * 10, Math.max(min * 10, p[1] + (act === 'tplus' ? 5 : -5)));
      drawEditor();
    } else if (act === 'delprog') {
      const i = Number(progEl.dataset.i);
      if (ED.days.some((d) => d.some((s) => s.prog === i + 1))) { toast('Ce programme est utilisé dans la semaine. Retirez d\'abord ses plages.', true); return; }
      if (chr.p.filter(Boolean).length <= 1) { toast('Il faut garder au moins un programme.', true); return; }
      chr.p[i] = null; drawEditor();
    } else if (act === 'addprog') {
      const i = chr.p.findIndex((p) => !p);
      chr.p[i] = ['Programme ' + (i + 1), 200, null, null, null, null]; drawEditor();
    } else if (act === 'addslot') {
      const d = ED.days[Number(dayEl.dataset.d)];
      const last = d.length ? Math.max(...d.map((s) => s.end)) : 360;
      const start = Math.min(last, 1380);
      d.push({ start, end: Math.min(start + 120, 1440), prog: chr.p.findIndex(Boolean) + 1 });
      drawEditor();
    } else if (act === 'delslot') {
      ED.days[Number(dayEl.dataset.d)].splice(Number(b.closest('.slotline').dataset.k), 1); drawEditor();
    } else if (act === 'copyday') {
      const src = ED.days[Number(dayEl.dataset.d)];
      if (!(await confirmBox('📋', `Copier le ${DAYS[Number(dayEl.dataset.d)].toLowerCase()} sur tous les jours ?`))) return;
      ED.days = ED.days.map(() => src.map((s) => ({ ...s }))); drawEditor();
    } else if (act === 'save') {
      saveWpcChrono();
    }
  } else {
    if (act === 'ctminus' || act === 'ctplus') {
      const P = ED.chrd['P' + progEl.dataset.p];
      const { min, max } = setpRange();
      P.CHRSETP = Math.min(max, Math.max(min, Math.round(Number(P.CHRSETP)) + (act === 'ctplus' ? 1 : -1)));
      drawEditor();
    } else if (act === 'copystoveday') {
      const d = dayEl.dataset.dd;
      if (!(await confirmBox('📋', `Copier le ${DAYS[d - 1].toLowerCase()} sur tous les jours ?`))) return;
      for (let k = 1; k <= 7; k++) ED.chrd['D' + k] = { ...ED.chrd['D' + d] };
      drawEditor();
    } else if (act === 'savestove') {
      saveStoveChrono();
    }
  }
});

// Le module accepte 16 octets par nom, et une lettre accentuée en prend 2
function cutName(t) { let c = [...t]; while (new TextEncoder().encode(c.join('')).length > 16) c.pop(); return c.join('').trim(); }
async function saveWpcChrono() {
  const chr = ED.chr;
  for (const p of chr.p) if (p && !p[0].trim()) { toast('Chaque programme doit avoir un nom.', true); return; }
  const w = [];
  for (let d = 0; d < 7; d++) {
    const slots = ED.days[d].slice().sort((a, b) => a.start - b.start);
    for (let k = 0; k < slots.length; k++) {
      const s = slots[k];
      if (s.end <= s.start) { toast(`${DAYS[d]} : une plage finit avant de commencer.`, true); return; }
      if (k && slots[k - 1].end > s.start) { toast(`${DAYS[d]} : deux plages se chevauchent.`, true); return; }
      if (!chr.p[s.prog - 1]) { toast(`${DAYS[d]} : choisissez un programme.`, true); return; }
    }
    w.push(slots.map((s) => `${s.start}-${s.end}:${s.prog}`).join(','));
  }
  const p = chr.p.map((x) => (x ? [cutName(x[0].replace(/\+/g, ' ').trim()), x[1], x[2], x[3], x[4], x[5]] : null));
  const payload = { chr: { gap: !!chr.gap, rea: !!chr.rea, p, w } };
  const r = await cmd('WPC CJWR ' + JSON.stringify(payload), '✓ Programmation enregistrée').catch(() => null);
  if (r && r.cancelled) { buildEditor(); return; }
  if (r && r.SUCCESS) { await cmd('WPC CJRD', null, { quiet: true }).catch(() => {}); await cmd('WPC ALLS', null, { quiet: true }).catch(() => {}); buildEditor(); }
}

async function saveStoveChrono() {
  const c = ED.chrd, o = ED.orig;
  const cmds = [];
  for (let i = 1; i <= 6; i++) {
    const P = c['P' + i], Q = o['P' + i];
    if (P.START !== Q.START || P.STOP !== Q.STOP || Number(P.CHRSETP) !== Number(Q.CHRSETP)) {
      const [sh, sm] = P.START.split(':').map(Number), [eh, em] = P.STOP.split(':').map(Number);
      cmds.push(`SET CPRD ${i} ${Math.round(Number(P.CHRSETP))} ${sh} ${sm} ${eh} ${em}`);
    }
  }
  for (let d = 1; d <= 7; d++) for (const m of ['M1', 'M2', 'M3']) {
    if (c['D' + d][m] !== o['D' + d][m]) cmds.push(`SET CDAY ${d} ${m.slice(1)} ${c['D' + d][m] === 'OFF' ? 0 : c['D' + d][m].slice(1)}`);
  }
  if (!cmds.length) { toast('Rien n\'a changé.'); return; }
  if (!canWrite()) return;
  // La programmation a-t-elle été changée sur l'écran du poêle pendant la modification ?
  const r0 = await cmd('GET CHRD', null, { quiet: true }).catch(() => null);
  if (r0 && r0.SUCCESS && r0.DATA) {
    const f = r0.DATA;
    let clash = false;
    for (let i = 1; i <= 6; i++) { const F = f['P' + i], Q = o['P' + i]; if (F && Q && (F.START !== Q.START || F.STOP !== Q.STOP || Number(F.CHRSETP) !== Number(Q.CHRSETP))) clash = true; }
    for (let d = 1; d <= 7; d++) for (const m of ['M1', 'M2', 'M3']) if (f['D' + d] && f['D' + d][m] !== o['D' + d][m]) clash = true;
    if (clash) { toast('La programmation a été changée sur le poêle entre-temps. Voici la version du poêle : refaites votre changement.', true); buildEditor(); return; }
  }
  if (!(await confirmBox('📅', `Enregistrer la programmation ? (${cmds.length} changement${cmds.length > 1 ? 's' : ''})`))) { toast('Annulé, rien n\'a été changé.'); buildEditor(); return; }
  toast(`Envoi de ${cmds.length} réglage(s)…`);
  let done = true;
  for (const x of cmds) {
    const r = await cmd(x, null, { confirmed: true }).catch(() => null);
    if (!r || !r.SUCCESS) { done = false; break; }
  }
  await cmd('GET CHRD', null, { quiet: true }).catch(() => {});
  if (done) toast('✓ Programmation enregistrée'); else toast('Enregistrement interrompu : le poêle n\'a pas tout accepté. Vérifiez la programmation affichée.', true);
  buildEditor();
}

/* ----- Infos ----- */
function kv(rows) {
  return rows.filter((r) => r[1] !== null && r[1] !== undefined && r[1] !== '' && r[1] !== '—')
    .map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('') || '<p class="hint">En attente des données…</p>';
}
const temp = (v) => (num(v) === null ? null : fr(num(v), 1) + ' °C');
function hours(v) { if (!v) return null; const [h, m] = String(v).split(':'); return `${Number(h).toLocaleString('fr-FR')} h ${pad(m || 0)}`; }
function renderInfo() {
  const d = S.d, probe = roomProbe();
  const tRows = [[isHydro() ? 'Température de consigne (eau)' : 'Pièce', temp(d[probe])], ['Consigne', temp(d.SETP)], ['Fumées', temp(d.T3)]];
  for (const t of ['T1', 'T2', 'T4', 'T5']) if (t !== probe && num(d[t])) tRows.push(['Sonde ' + t.slice(1), temp(d[t])]);
  $('tempsList').innerHTML = kv(tRows);
  $('usageList').innerHTML = kv([
    ['Granulés brûlés (total)', num(d.PQT) !== null ? num(d.PQT).toLocaleString('fr-FR') + ' kg' : null],
    ['Allumages', num(d.IGN) !== null ? num(d.IGN).toLocaleString('fr-FR') : null],
    ['Allumages ratés', d.IGNERRORS],
    ['Heures de chauffe (total)', hours(d.POWERTIME)],
    ['Depuis le dernier entretien', hours(d.SERVICETIME)],
    ['Depuis le dernier allumage', hours(d.ONTIME)],
    ['Surchauffes', d.OVERTMPERRORS],
  ]);
  $('runList').innerHTML = kv([
    ['État', status() === null ? null : `${STATUS_TEXT[status()] || 'Code'} (${status()})`],
    ['Force du feu', d.PWR ? d.PWR + ' / 5' : null],
    ['Ventilation', d.F2L !== undefined ? (FAN_LABEL[d.F2L] ?? d.F2L) : null],
    ['Extracteur de fumées', d.F1RPM ? d.F1RPM + ' tr/min' : null],
    ['Vis à granulés', num(d.FDR) !== null ? fr(d.FDR, 1) + ' s' : null],
    ['Dépression (mesurée / cible)', d.DP !== undefined ? `${d.DP} / ${d.DPT ?? '—'} Pa` : null],
    ['Mode éco actif', d.BECO !== undefined ? (num(d.BECO) ? 'Oui' : 'Non') : null],
    ['Programmation', chronoOn() ? 'Active' : 'Désactivée'],
  ]);
  const st = stdt(), core = S.sys.Core || {};
  $('deviceList').innerHTML = kv([
    ['Heure du poêle', d.STOVE_DATETIME],
    ['Modèle / version poêle', st.MOD !== undefined ? `${st.MOD} / ${st.VER} (${st.FWDATE || ''})` : null],
    ['N° de série', st.SN],
    ['Puissance nominale', st.NOMINALPWR ? st.NOMINALPWR + ' kW' : null],
    ['Wi-Fi du module', st.WSSID ? `${st.WSSID} (${st.WPWR || ''})` : null],
    ['Version du module', core.version],
    ['Minuteur / programmation module', S.wpcOk === null ? null : S.wpcOk ? 'Disponibles' : 'Mise à jour du module nécessaire'],
  ]);
}
$('refreshAll').onclick = async () => { S.stdt = null; toast('Actualisation…'); await refreshAll(); toast('✓ À jour'); };

/* ----- Réglages ----- */
function renderAdv() {
  $('stoveClock').textContent = S.d.STOVE_DATETIME ? String(S.d.STOVE_DATETIME).replace(/^(\d{4})-(\d\d)-(\d\d) (\d\d:\d\d).*$/, '$3/$2/$1 à $4') : '—';
  const sd = S.d.STOVE_DATETIME ? new Date(String(S.d.STOVE_DATETIME).replace(' ', 'T')) : null;
  const drift = sd && !isNaN(sd) ? Math.round(Math.abs(sd - Date.now()) / 60000) : null;
  $('clockHint').textContent = drift === null ? '' : drift > 5 ? `⚠️ Le poêle n'est pas à l'heure (écart d'environ ${drift} min). Touchez le bouton ci-dessous.` : '✓ Le poêle est à l\'heure.';
  $('ecoState').innerHTML = kv([
    ['Mode éco sur ce poêle', S.d.BECO === undefined ? null : ecoOn() ? 'Activé ✅' : 'Désactivé'],
    ['Écart de rallumage', S.d.SECO === undefined ? null : fr(ecoDelta(), 1) + ' °C'],
    ['Rallumage sous', S.d.SECO === undefined || num(S.d.SETP) === null ? null : fr(num(S.d.SETP) - ecoDelta(), 1) + ' °C'],
  ]);
  $('fineSwitch').checked = !!CFG.fine;
  const f34 = $('fan34');
  const parts = [];
  const mm = Array.isArray(S.d.FANLMINMAX) ? S.d.FANLMINMAX : [0, 0, 0, 5, 0, 5];
  if (hasFan3()) parts.push(['Ventilateur 3', 'FN3L', num(S.d.F3L), mm[2] ?? 0, mm[3] ?? 5]);
  if (hasFan4()) parts.push(['Ventilateur 4', 'FN4L', num(S.d.F4L), mm[4] ?? 0, mm[5] ?? 5]);
  $('fan34Card').classList.toggle('hidden', !parts.length);
  const key = JSON.stringify(parts);
  if (f34.dataset.k !== key) {
    f34.dataset.k = key;
    f34.innerHTML = parts.map(([label, c, cur, lo, hi]) => {
      let chips = '';
      for (let v = lo; v <= hi; v++) chips += `<button class="chip${cur === v ? ' sel' : ''}" data-cmd="SET ${c} ${v}">${v === 0 ? 'Arrêt' : hi === 1 ? 'Marche' : v}</button>`;
      return `<p class="hint">${label}</p><div class="chips">${chips}</div>`;
    }).join('');
  }
  $('aboutVer').textContent = APP_VERSION;
  $('aboutMode').textContent = CFG.mode === 'demo' ? 'Mode démo : aucun vrai poêle n\'est piloté.' : `Serveur : ${CFG.url} · sujet « ${CFG.base} »`;
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('#tab-adv [data-cmd]');
  if (!b) return;
  await cmd(b.dataset.cmd, b.dataset.ok || '✓ C\'est fait').catch(() => {});
  cmd('GET ALLS', null, { quiet: true }).catch(() => {});
});
let advUnlocked = false;
function showAdv(on) {
  advUnlocked = on;
  $('advArea').classList.toggle('hidden', !on);
  $('advLock').classList.toggle('hidden', on);
}
$('advUnlock').onclick = async () => {
  if (await confirmBox('🔒', 'Ces réglages sont prévus pour la personne qui a installé l\'application. Les afficher ?')) showAdv(true);
};
$('advLockAgain').onclick = () => { showAdv(false); window.scrollTo(0, 0); };
$('syncClock').onclick = async () => {
  const d = new Date();
  const c = `SET TIME ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  await cmd(c, '✓ Le poêle est à l\'heure').catch(() => {});
  cmd('GET TIME', null, { quiet: true }).catch(() => {});
};
$('fineSwitch').onchange = async (e) => {
  const want = e.target.checked;
  if (!(await confirmBox('🌡️', want ? 'Régler la température au 0,2 °C près ?' : 'Régler la température au degré près ?'))) { e.target.checked = !want; return; }
  CFG.fine = want; saveCfg(CFG);
  if (CFG.fine && S.stdt && num(S.stdt.FLUID) !== 0) toast('Ce poêle ne permet pas le réglage au 0,2 °C.', true);
  scheduleRender();
};
$('parmRead').onclick = async () => {
  const n = $('parmNum').value;
  if (n === '') return toast('Indiquez un numéro de paramètre.', true);
  const r = await cmd(`GET ${$('parmType').value} ${n}`, null).catch(() => null);
  if (r && r.SUCCESS) {
    $('rawOut').textContent = JSON.stringify(r, null, 1);
  }
};
$('rawSend').onclick = async () => {
  const c = $('rawCmd').value.trim().replace(/\+/g, ' ');
  if (!c) return;
  // Lecture seulement : tout changement passe par les boutons de l'appli, dont l'effet est vérifié
  if (!/^GET\s|^WPC\s+(ALLS|TMRD|CJRD)$/i.test(c)) return toast('Ici, seules les commandes de lecture (GET…) sont permises.', true);
  $('rawOut').textContent = '…';
  try { const r = await LINK.send(c); $('rawOut').textContent = JSON.stringify(r, null, 1); } catch (e) { $('rawOut').textContent = 'Erreur : ' + e.message; }
};

/* ----- Catalogue des réglages internes (paramètres) ----- */
const PV = {};      // valeurs lues sur le poêle (brutes) ; null = non disponible
const PEDIT = {};   // valeurs en cours de modification
/* Valeurs d'origine : propres à chaque poêle, et jamais enregistrées en mode démo
   (sinon « Revenir à l'origine » pourrait envoyer au vrai poêle une valeur du poêle simulé). */
const origKey = () => (CFG.mode === 'demo' ? null : 'monpoele.orig.' + (CFG.url || '') + '|' + (CFG.base || ''));
let ORIG = {};
function loadOrig() {
  ORIG = {};
  const k = origKey();
  if (k) { try { ORIG = JSON.parse(localStorage.getItem(k) || '{}'); } catch { ORIG = {}; } }
}
function saveOrig() { const k = origKey(); if (k) { try { localStorage.setItem(k, JSON.stringify(ORIG)); } catch { /* stockage indisponible */ } } }
try { localStorage.removeItem('monpoele.orig'); } catch { /* ancienne clé commune à la démo et au vrai poêle */ }
const pkey = (p) => p.t + p.n;
const PIDX = {};
PARAM_GROUPS.forEach((g) => g.items.forEach((p) => { PIDX[pkey(p)] = p; }));
/* Réglages masqués depuis (effet non prouvé) mais déjà changés avec cette appli : on garde seulement « Revenir à l'origine » */
function addMasked() {
  const i = PARAM_GROUPS.findIndex((g) => g.id === 'masked');
  if (i >= 0) PARAM_GROUPS.splice(i, 1).forEach((g) => g.items.forEach((p) => delete PIDX[pkey(p)]));
  const items = Object.keys(ORIG).filter((k) => !PIDX[k] && /^(PARM|HPAR)\d+$/.test(k)).map((k) => ({ t: k.slice(0, 4), n: Number(k.slice(4)), name: `Réglage n° ${k.slice(4)}`, ro: true, desc: '' }));
  if (!items.length) return;
  items.forEach((p) => { PIDX[pkey(p)] = p; });
  PARAM_GROUPS.push({ id: 'masked', icon: '↩︎', title: 'Anciens réglages modifiés', intro: 'Ces réglages ont été changés avec l\'appli, puis masqués car leur effet n\'est pas certain. Vous pouvez seulement remettre la valeur d\'origine.', items });
}
/* Paramètre « double » : octet bas = % en force du feu 1, octet haut = % en force du feu 5 */
const unpack = (raw) => [raw & 255, (raw >> 8) & 255];
const repack = (lo, hi) => (hi << 8) | lo;
function pfmt(p, raw) {
  if (raw === null || raw === undefined) return '—';
  if (p.pack) { const [a, b] = unpack(raw); return `${a} % en force 1, ${b} % en force 5`; }
  if (p.opts && p.opts[raw] !== undefined) return p.opts[raw];
  const sc = p.scale ?? 1;
  return fr(raw * sc, sc < 1 ? 1 : 0) + (p.unit ? ' ' + p.unit : '');
}
function buildCatalog() {
  $('paramCatalog').innerHTML = PARAM_GROUPS.map((g) => `<details class="pgroup" data-g="${g.id}">
    <summary><span>${g.icon} ${esc(g.title)} <span class="pnum">(${g.items.length})</span></span></summary>
    <p class="gintro">${esc(g.intro)}</p>
    ${g.items.map((p) => `<div class="prow" data-k="${pkey(p)}">
      <div class="pname">${esc(p.name)}
        <span class="pnum">${p.t === 'HPAR' ? 'caché ' : ''}n° ${p.n}</span></div>
      ${p.desc ? `<div class="pdesc">${esc(p.desc)}</div>` : ''}
      <div class="pctl"><span class="hint">—</span></div><div class="pmeta"></div></div>`).join('')}
  </details>`).join('');
  $('paramCatalog').querySelectorAll('.pgroup').forEach((d) => d.addEventListener('toggle', () => { if (d.open) readGroup(d.dataset.g); }));
}
function updateRow(k) {
  document.querySelectorAll(`.prow[data-k="${k}"]`).forEach((el) => updateRowEl(el, k));
}
function updateRowEl(el, k) {
  const p = PIDX[k], cur = PV[k];
  const ed = PEDIT[k] ?? cur;
  const changed = PEDIT[k] !== undefined && PEDIT[k] !== cur;
  const ctl = el.querySelector('.pctl');
  if (cur === undefined) ctl.innerHTML = '<span class="hint">Lecture…</span>';
  else if (cur === null) ctl.innerHTML = '<span class="hint">Non disponible sur ce poêle</span>';
  else if (p.ro) ctl.innerHTML = `<span class="pval">${esc(pfmt(p, cur))}</span>`;
  else if (p.opts) {
    const opts = { ...p.opts };
    if (opts[cur] === undefined) opts[cur] = 'Valeur ' + cur;
    ctl.innerHTML = `<select data-act="psel" aria-label="${esc(p.name)}">${Object.entries(opts).map(([v, l]) => `<option value="${v}"${Number(v) === ed ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
      + (changed ? '<button class="btn" data-act="psave">Enregistrer</button><button class="linkbtn" data-act="pcancel">Annuler</button>' : '');
  } else if (p.pack) {
    const [a, b] = unpack(ed), [ca, cb] = unpack(cur);
    ctl.innerHTML = [[0, 'Force 1', a, ca], [1, 'Force 5', b, cb]].map(([i, lab, v, c]) => `<div class="packrow"><span class="hint">${lab}</span>`
      + `<button class="iconbtn" data-act="pminus" data-b="${i}" aria-label="Moins ${lab}">−</button><span class="pval${v !== c ? ' changed' : ''}">${v} %</span>`
      + `<button class="iconbtn" data-act="pplus" data-b="${i}" aria-label="Plus ${lab}">+</button></div>`).join('')
      + (changed ? '<button class="btn" data-act="psave">Enregistrer</button><button class="linkbtn" data-act="pcancel">Annuler</button>' : '');
  } else {
    ctl.innerHTML = `<button class="iconbtn" data-act="pminus" aria-label="Moins">−</button><span class="pval${changed ? ' changed' : ''}">${esc(pfmt(p, ed))}</span>`
      + '<button class="iconbtn" data-act="pplus" aria-label="Plus">+</button>'
      + (changed ? '<button class="btn" data-act="psave">Enregistrer</button><button class="linkbtn" data-act="pcancel">Annuler</button>' : '');
  }
  const meta = [];
  if (p.pack && !p.ro && cur !== null && cur !== undefined) meta.push(`de ${p.min} à ${p.max} % chacun`);
  else if (!p.ro && !p.opts && cur !== null && cur !== undefined) meta.push(`de ${esc(pfmt(p, p.min ?? 0))} à ${esc(pfmt(p, p.max ?? 255))}`);
  if (changed && cur && !p.opts && !p.pack) meta.push(`<b>${ed > cur ? '+' : ''}${Math.round(((ed - cur) / cur) * 100)} %</b> par rapport à maintenant`);
  if (!p.ro && cur !== null && cur !== undefined) {
    const out = p.pack ? unpack(cur).some((x) => x < p.min || x > p.max) : (p.min !== undefined && cur < p.min) || (p.max !== undefined && cur > p.max);
    if (out) meta.push('<b>⚠️ Valeur inhabituelle pour ce réglage : son rôle est peut-être différent sur ce poêle. Ne le changez pas sans l\'avis d\'un technicien.</b>');
  }
  const o = ORIG[k];
  if (o !== undefined && cur !== null && cur !== undefined && o !== cur) meta.push(`d'origine : ${esc(pfmt(p, o))} <button class="linkbtn" data-act="prestore">↩︎ Revenir à l'origine</button>`);
  el.querySelector('.pmeta').innerHTML = meta.join(' · ');
}
async function readParam(p) {
  const r = await cmd(`GET ${p.t} ${p.n}`, null, { quiet: true });
  if (!r || !r.SUCCESS) return null;
  const key = (p.t === 'PARM' ? 'PAR' : 'HPAR') + p.n;
  const v = r.DATA && (r.DATA[key] ?? Object.values(r.DATA)[0]);
  return v === undefined || v === null || isNaN(Number(v)) ? null : Number(v);
}
let readingGroups = new Set();
async function readGroup(gid) {
  if (readingGroups.has(gid)) return;
  readingGroups.add(gid);
  const g = PARAM_GROUPS.find((x) => x.id === gid);
  const det = document.querySelector(`.pgroup[data-g="${gid}"]`);
  g.items.forEach((p) => updateRow(pkey(p)));
  try {
    for (const p of g.items) {
      const k = pkey(p);
      if (PV[k] !== undefined) continue;
      if (!det.open) break;
      try { PV[k] = await readParam(p); } catch { toast('Le poêle ne répond pas, lecture interrompue.', true); break; }
      updateRow(k);
    }
  } finally { readingGroups.delete(gid); }
}
async function writeParam(p, v) {
  const k = pkey(p), cur = PV[k];
  if (p.ro && v !== ORIG[k]) return;
  if (!canWrite()) return;
  // Réglage peut-être changé sur l'écran du poêle depuis la dernière lecture : on relit avant de demander
  let fresh;
  try { fresh = await readParam(p); } catch { fresh = undefined; }
  if (fresh !== undefined && fresh !== null && cur !== undefined && cur !== null && fresh !== cur) {
    PV[k] = fresh; delete PEDIT[k]; updateRow(k);
    toast(`« ${p.name} » a été changé sur le poêle : ${pfmt(p, fresh)}. Vérifiez, puis refaites votre réglage si besoin.`, true);
    return;
  }
  if (!(await confirmBox('🔧', `Changer « ${p.name} » de ${pfmt(p, cur)} à ${pfmt(p, v)} ?`))) {
    delete PEDIT[k]; updateRow(k); toast('Annulé, rien n\'a été changé.'); return;
  }
  const r = await cmd(`SET ${p.t} ${p.n} ${v}`, null, { confirmed: true }).catch(() => null);
  if (!r || !r.SUCCESS) return;
  if (ORIG[k] === undefined && cur !== null && cur !== undefined) { ORIG[k] = cur; saveOrig(); }
  delete PEDIT[k];
  try { PV[k] = await readParam(p); } catch { PV[k] = v; }
  updateRow(k);
  if (k === 'PARM50') cmd('GET ALLS', null, { quiet: true }).catch(() => {});
  toast(PV[k] === v ? `✓ ${p.name} : ${pfmt(p, v)}` : 'Le poêle a gardé une autre valeur : ' + pfmt(p, PV[k]), PV[k] !== v);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('.prow [data-act]');
  if (!b || b.tagName === 'SELECT') return;
  const k = b.closest('.prow').dataset.k, p = PIDX[k];
  const cur = PEDIT[k] ?? PV[k];
  const act = b.dataset.act;
  if (act === 'pminus' || act === 'pplus') {
    if (cur === null || cur === undefined) return;
    const d = act === 'pplus' ? 1 : -1, lo = p.min ?? 0, hi = p.max ?? 255;
    let next;
    if (p.pack) {
      const v = unpack(cur), i = Number(b.dataset.b), n = v[i] + d;
      if ((d > 0 && n > hi) || (d < 0 && n < lo)) { toast(`Limite atteinte (${lo} à ${hi} %).`, true); return; }
      v[i] = n; next = repack(v[0], v[1]);
    } else {
      next = cur + d;
      // On ne saute jamais à une borne : depuis une valeur hors plage, on peut seulement revenir vers la plage
      if ((d > 0 && next > hi) || (d < 0 && next < lo)) { toast(`Limite atteinte (de ${pfmt(p, lo)} à ${pfmt(p, hi)}).`, true); return; }
    }
    PEDIT[k] = next;
    if (PEDIT[k] === PV[k]) delete PEDIT[k];
    updateRow(k);
  } else if (act === 'pcancel') { delete PEDIT[k]; updateRow(k); }
  else if (act === 'psave') writeParam(p, PEDIT[k]);
  else if (act === 'prestore') writeParam(p, ORIG[k]);
});
document.addEventListener('change', (e) => {
  if (e.target.dataset.act !== 'psel' || !e.target.closest('.prow')) return;
  const k = e.target.closest('.prow').dataset.k;
  PEDIT[k] = Number(e.target.value);
  if (PEDIT[k] === PV[k]) delete PEDIT[k];
  updateRow(k);
});
$('backupParams').onclick = async () => {
  if (!LINK || !LINK.connected) return toast('Pas de connexion pour le moment 😕', true);
  const out = { date: new Date().toISOString(), stove: stdt().SN || '', PARM: {}, HPAR: {} };
  const all = [];
  for (let n = 0; n <= 105; n++) all.push({ t: 'PARM', n });
  for (let n = 0; n <= 110; n++) all.push({ t: 'HPAR', n });
  $('backupParams').disabled = true;
  try {
    for (let i = 0; i < all.length; i++) {
      $('backupProgress').textContent = `Lecture ${i + 1} / ${all.length}…`;
      const v = await readParam(all[i]);
      out[all[i].t][all[i].n] = v;
      if (PIDX[pkey(all[i])]) { PV[pkey(all[i])] = v; updateRow(pkey(all[i])); }
    }
    const fname = `parametres-poele-${out.date.slice(0, 10)}.json`;
    let saved = '';
    if (APK) { try { saved = APK.saveFile(fname, JSON.stringify(out, null, 1)); } catch { saved = ''; } }
    else {
      const blob = new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fname;
      document.body.appendChild(a); a.click(); a.remove();
    }
    $('backupProgress').textContent = saved ? `✓ Sauvegarde terminée : fichier « ${fname} » dans le dossier Téléchargements.` : '✓ Sauvegarde terminée. Si aucun fichier n\'apparaît, copiez le texte ci-dessous et gardez-le.';
    $('backupText').value = JSON.stringify(out);
    $('backupText').classList.remove('hidden');
  } catch {
    $('backupProgress').textContent = 'Sauvegarde interrompue : le poêle ne répond pas.';
  } finally { $('backupParams').disabled = false; }
};
addMasked();
buildCatalog();

/* ----- Formulaire de connexion (premier lancement et réglages) ----- */
function connFormHtml(prefix) {
  return `<div class="form">
    <label for="${prefix}url">Adresse du serveur</label><input id="${prefix}url" type="url" value="${esc(CFG.url)}" autocomplete="off">
    <label for="${prefix}user">Identifiant (jeton flespi)</label><input id="${prefix}user" type="text" value="${esc(CFG.user)}" autocomplete="off" autocapitalize="off" spellcheck="false">
    <label for="${prefix}pass">Mot de passe (souvent vide)</label><input id="${prefix}pass" type="password" value="${esc(CFG.pass)}" autocomplete="off">
    <label for="${prefix}base">Nom du module (sujet MQTT)</label><input id="${prefix}base" type="text" value="${esc(CFG.base)}" autocomplete="off" autocapitalize="off" spellcheck="false">
    <p class="hint">À écrire exactement comme dans le module et le jeton flespi, majuscules comprises : WpalaControl n'est pas WPalaControl.</p>
    <button class="btn wide" id="${prefix}save" style="margin-top:14px">Se connecter</button>
    ${prefix === 'a_' ? `<button class="btn secondary wide" id="a_newcode">📋 Coller un nouveau code de connexion</button>
      ${APK ? '<button class="btn secondary wide" id="a_share">📤 Envoyer le code de connexion (SMS, WhatsApp…)</button>' : ''}
      <button class="btn secondary wide" id="a_link">🔗 Copier ${APK ? 'le code' : 'le lien'} de configuration</button>
      <textarea id="a_linkbox" class="linkbox hidden" rows="3" readonly></textarea>
      <p class="hint">Ce ${APK ? 'code' : 'lien'} contient la clé d'accès : ne l'envoyez qu'à la personne qui utilisera l'application.${APK ? ' Elle le colle dans l\'appli au premier lancement.' : ''}</p>
      <button class="btn secondary wide" id="a_demo">${CFG.mode === 'demo' ? 'Quitter le mode démo' : 'Passer en mode démo'}</button>` : ''}
  </div>`;
}
function bindConnForm(prefix, onDone) {
  $(prefix + 'save').onclick = () => {
    const c = { ...CFG, url: $(prefix + 'url').value.trim(), user: $(prefix + 'user').value.trim(), pass: $(prefix + 'pass').value, base: $(prefix + 'base').value.trim() || 'WpalaControl' };
    if (!/^wss?:\/\//.test(c.url)) return toast('L\'adresse doit commencer par wss://', true);
    if (!c.user && !c.pass) return toast('Indiquez l\'identifiant.', true);
    c.mode = 'mqtt';
    CFG = c; saveCfg(CFG);
    startLink();
    onDone && onDone();
    toast('✓ Enregistré sur le téléphone. Connexion en cours…');
  };
  if ($('a_link')) $('a_link').onclick = async () => {
    if (!CFG.user && !CFG.pass) { toast('Configurez d\'abord la connexion au vrai poêle (champs ci-dessus).', true); return; }
    const link = setupLink(CFG);
    const box = $('a_linkbox');
    box.value = link; box.classList.remove('hidden'); box.select();
    if (APK) { try { APK.copy(link); toast('✓ Code copié. Envoyez-le par SMS à la personne.'); } catch { toast('Copiez le code affiché sous le bouton (appui long → Copier).'); } return; }
    try { await navigator.clipboard.writeText(link); toast('✓ Lien copié. Envoyez-le par SMS à la personne.'); }
    catch { toast('Copiez le lien affiché sous le bouton (appui long → Copier).'); }
  };
  if ($('a_newcode')) $('a_newcode').onclick = () => showSetup();
  if ($('a_share')) $('a_share').onclick = () => {
    if (!CFG.user && !CFG.pass) { toast('Configurez d\'abord la connexion au vrai poêle (champs ci-dessus).', true); return; }
    APK.share('Code de connexion pour l\'appli Mon Poêle (à coller au premier lancement) :\n' + setupLink(CFG));
  };
  if ($('a_demo')) $('a_demo').onclick = () => {
    CFG.mode = CFG.mode === 'demo' ? (CFG.user || CFG.pass ? 'mqtt' : '') : 'demo';
    saveCfg(CFG);
    if (!CFG.mode) { showSetup(); return; }
    startLink(); drawConnBox(); toast(CFG.mode === 'demo' ? 'Mode démo' : 'Connexion au vrai poêle…');
  };
}
function drawConnBox() { $('connForm').innerHTML = connFormHtml('a_'); bindConnForm('a_'); drawUpdBox(); }

/* ----- Mises à jour automatiques (appli Android) ----- */
function updInfo() { try { return JSON.parse(APK.updateInfo() || '{}'); } catch { return {}; } }
const UPD_TXT = { ok: '✓ L\'appli est à jour.', new: '✓ Nouvelle version installée.', available: '⬇️ Une nouvelle version est disponible. Elle s\'installera au prochain lancement de l\'appli, avec la barre « Mise à jour en cours ».', error: '⚠️ Vérification impossible', bad: '⚠️ La dernière version ne démarrait pas : l\'appli est revenue à la version précédente.', checking: 'Vérification en cours…' };
function drawUpdBox() {
  if (!$('updBox')) return;
  $('updBox').classList.toggle('hidden', !(APK && APK.updateInfo));
  if (!(APK && APK.updateInfo)) return;
  const i = updInfo();
  const when = i.lastCheck ? new Date(i.lastCheck).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'jamais';
  $('updForm').innerHTML = `<p>Version installée : <b>${esc(i.name || '?')}</b> (n° ${esc(String(i.build ?? '?'))}).</p>
    <p class="hint">${esc(UPD_TXT[i.state] || '')}${i.state === 'error' && i.error ? ' : ' + esc(i.error) : ''} Dernière vérification : ${esc(when)}.</p>
    <p class="hint">À chaque lancement, l'appli cherche toute seule une nouvelle version sur Internet (GitHub) et l'installe en affichant « Mise à jour en cours… » avec une barre de progression. Rien à faire sur le téléphone.</p>
    <button class="btn wide" id="u_check">Vérifier maintenant</button>
    ${i.state === 'available' && APK.updateNow ? '<button class="btn secondary wide" id="u_now">⬇️ Mettre à jour maintenant</button>' : ''}`;
  if ($('u_now')) $('u_now').onclick = () => APK.updateNow();
  $('u_check').onclick = () => { APK.checkUpdate(); toast('Vérification en cours…'); };
}
window.monpoeleUpdateState = () => drawUpdBox();
function showSetup() {
  $('setupForm').innerHTML = `${connFormHtml('s_')}
    <details class="manual"><summary>J'ai reçu un code de connexion</summary>
    <button class="btn secondary wide" id="s_paste">📋 Coller le code reçu</button>
    <label for="s_code">Ou appuyez longuement dans la case, puis « Coller » :</label>
    <textarea id="s_code" class="linkbox" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="monpoele:setup=…"></textarea></details>
    ${CFG.mode ? '<button class="btn secondary wide" id="s_cancel" style="margin-top:10px">Annuler</button>' : ''}`;
  if ($('s_cancel')) $('s_cancel').onclick = () => $('setup').classList.add('hidden');
  bindConnForm('s_', () => { $('setup').classList.add('hidden'); splashStart(); });
  const tryCode = (text, loud) => {
    const c = parseSetup(text);
    if (!c) { if (loud) toast('Ce n\'est pas un code de connexion. Demandez-le à la personne qui a installé le module.', true); return false; }
    applySetup(c);
    return true;
  };
  $('s_code').addEventListener('input', () => tryCode($('s_code').value, $('s_code').value.trim().length > 20));
  $('s_paste').onclick = async () => {
    let text = '';
    try { text = APK ? APK.readClipboard() : await navigator.clipboard.readText(); } catch { /* lecture refusée */ }
    if (!text) { toast('Rien à coller. Copiez d\'abord le code reçu, ou collez-le dans la case.', true); $('s_code').focus(); return; }
    $('s_code').value = text;
    tryCode(text, true);
  };
  $('setup').classList.remove('hidden');
}
// Enregistre une configuration reçue (code collé, lien ou ouverture par l'APK) et se connecte
function applySetup(c) {
  CFG = { ...CFG, ...c, mode: 'mqtt' };
  saveCfg(CFG);
  $('setup').classList.add('hidden');
  startLink(); drawConnBox(); splashStart();
  toast('✓ Configuration enregistrée');
}
window.monpoeleApplyCode = (text) => { const c = parseSetup(text); if (c) applySetup(c); return !!c; };
// Bouton « retour » d'Android : ferme d'abord la fenêtre ouverte, puis revient à l'accueil
window.monpoeleBack = () => {
  if (!$('confirm').classList.contains('hidden')) { $('confirmNo').click(); return true; }
  if (!$('diagSheet').classList.contains('hidden')) { closeDiag(); return true; }
  for (const id of ['connSheet', 'helpSheet', 'legalSheet', 'bilanSheet', 'newsSheet']) if (!$(id).classList.contains('hidden')) { $(id).classList.add('hidden'); return true; }
  if (!$('setup').classList.contains('hidden') && CFG.mode) { $('setup').classList.add('hidden'); return true; }
  if (currentTab !== 'home') { switchTab('home'); return true; }
  return false;
};
$('demoBtn').onclick = () => { CFG.mode = 'demo'; saveCfg(CFG); $('setup').classList.add('hidden'); startLink(); drawConnBox(); splashStart(); };
function fillConnSheet() {
  const c = connState();
  $('connSheetIcon').textContent = c.icon;
  $('connSheetText').textContent = c.title;
  $('connSheetHelp').textContent = c.help;
}
$('connPill').onclick = () => { fillConnSheet(); $('connSheet').classList.remove('hidden'); };
$('connSheetClose').onclick = () => $('connSheet').classList.add('hidden');
$('connSheetRetry').onclick = () => { $('connSheet').classList.add('hidden'); startLink(); toast('Nouvelle tentative…'); };
$('connSheet').addEventListener('click', (e) => { if (e.target.id === 'connSheet') $('connSheet').classList.add('hidden'); });

/* =========================================================================
 * Onglets
 * ========================================================================= */
let currentTab = 'home';
function switchTab(name, after) {
  currentTab = name;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.id === 'tab-' + name));
  document.querySelectorAll('.tabbtn').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  window.scrollTo(0, 0);
  if (name === 'prog') { renderProg(false); loadChrono(); }
  if (name === 'adv') {
    if (PV.PARM50 === undefined && LINK && LINK.connected) readParam(PIDX.PARM50).then((v) => { PV.PARM50 = v; updateRow('PARM50'); }).catch(() => {});
    else updateRow('PARM50');
    if (LINK && LINK.connected) cmd('GET TIME', null, { quiet: true }).catch(() => {});
    if (advUnlocked && LINK && LINK.connected) setTimeout(rereadOpenGroups, 500);
  }
  render();
  after && after();
}
document.querySelectorAll('.tabbtn').forEach((b) => (b.onclick = () => switchTab(b.dataset.tab)));

/* =========================================================================
 * Aide « J'ai besoin d'aide » (contenu dans faq.js)
 * ========================================================================= */
const FAQ_TO = {
  eco: ['🌿 Mode éco et écart de rallumage', 'adv', 'ecoCard'], silent: ['🤫 Mode silencieux', 'adv', 'silentCard'],
  clock: ['🕒 Heure du poêle', 'adv', 'syncClock'], fan: ['🌀 Ventilation', 'home', 'fanCard'], power: ['🔥 Force du feu', 'home', 'powerCard'],
  prog: ['📅 Programmes', 'prog', null], info: ['📊 Infos', 'info', null], conn: ['📶 État de la connexion', null, null],
};
const normTxt = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function faqLinks(it) {
  if (!it.go || !it.go.length) return '';
  const chips = it.go.map((g, i) => {
    if (g.p) { const p = PIDX[g.p]; return p ? `<button class="chip faqgo" data-i="${i}">🔧 ${esc(p.name)}</button>` : ''; }
    const t = FAQ_TO[g.to]; return t ? `<button class="chip faqgo" data-i="${i}">${t[0]}</button>` : '';
  }).join('');
  const hasParam = it.go.some((g) => g.p);
  return `<div class="faqgo-box"><p class="hint">${hasParam ? 'Aller au réglage (🔧 = réglages avancés, prévus pour la personne qui a installé l\'appli) :' : 'Aller à :'}</p><div class="chips">${chips}</div>`
    + (it.tip ? `<p class="hint">${FAQ_TIP_SETTINGS}</p>` : '') + '</div>';
}
function buildFaq() {
  $('faqList').innerHTML = FAQ.map((g) => `<details class="card faqcat" data-g="${g.id}"><summary><h2>${g.icon} ${esc(g.title)}</h2> <span class="pnum">(${g.items.length})</span></summary>
    ${g.intro ? `<p class="hint">${esc(g.intro)}</p>` : ''}
    ${g.items.map((it) => `<details class="faqitem${it.warn ? ' warn-item' : ''}" data-id="${it.id}"><summary>${it.warn ? '⚠️ ' : ''}${esc(it.q)}</summary><div class="faqa">${it.a}${faqLinks(it)}</div></details>`).join('')}
  </details>`).join('');
}
const FAQ_IDX = {};
FAQ.forEach((g) => g.items.forEach((it) => { FAQ_IDX[it.id] = { g, it, text: normTxt(it.q + ' ' + it.a.replace(/<[^>]+>/g, ' ')) }; }));
$('faqSearch').addEventListener('input', () => {
  const words = normTxt($('faqSearch').value).split(/\s+/).filter((w) => w.length > 1);
  let shown = 0;
  document.querySelectorAll('.faqcat').forEach((cat) => {
    let n = 0;
    cat.querySelectorAll('.faqitem').forEach((el) => {
      const ok = !words.length || words.every((w) => FAQ_IDX[el.dataset.id].text.includes(w));
      el.classList.toggle('hidden', !ok); if (ok) n++;
    });
    cat.classList.toggle('hidden', !n);
    cat.open = !!words.length && n > 0;
    shown += n;
  });
  $('faqEmpty').classList.toggle('hidden', shown > 0);
});
function scrollToEl(el) {
  if (!el) return;
  try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch { /* rien */ }
  el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
}
async function faqGo(g) {
  if (g.to === 'conn') { fillConnSheet(); $('connSheet').classList.remove('hidden'); return; }
  if (g.to) {
    const [, tab, id] = FAQ_TO[g.to];
    switchTab(tab);
    if (id) setTimeout(() => scrollToEl($(id).closest('.card') || $(id)), 120);
    return;
  }
  const row = document.querySelector(`#paramCatalog .prow[data-k="${g.p}"]`);
  if (!row) return;
  if (!advUnlocked) {
    if (!(await confirmBox('🔒', 'Ce réglage fait partie des réglages avancés, prévus pour la personne qui a installé l\'application. Les afficher ?'))) return;
    showAdv(true);
  }
  switchTab('adv');
  const det = row.closest('.pgroup');
  if (!det.open) det.open = true; else readGroup(det.dataset.g);
  setTimeout(() => scrollToEl(row), 150);
  // Les lignes au-dessus changent de hauteur pendant la lecture : on recentre une fois la valeur lue
  const t0 = Date.now();
  const wait = setInterval(() => {
    if (PV[g.p] !== undefined || Date.now() - t0 > 20000) { clearInterval(wait); if (currentTab === 'adv') scrollToEl(row); }
  }, 300);
}
$('faqList').addEventListener('click', (e) => {
  const b = e.target.closest('.faqgo');
  if (!b) return;
  const it = FAQ_IDX[b.closest('.faqitem').dataset.id].it;
  faqGo(it.go[Number(b.dataset.i)]);
});
/* Ouvre une question de l'aide (depuis le bandeau d'alarme par exemple) */
function openFaq(id) {
  const el = document.querySelector(`.faqitem[data-id="${id}"]`);
  if (!el) return;
  $('faqSearch').value = ''; $('faqSearch').dispatchEvent(new Event('input'));
  switchTab('help');
  el.closest('.faqcat').open = true; el.open = true;
  setTimeout(() => scrollToEl(el), 120);
}
buildFaq();

/* =========================================================================
 * Auto-diagnostic (onglet Aide et écran de chargement en échec)
 * Contrôle la chaîne dans l'ordre et s'arrête au premier maillon cassé. Il ne fait que lire : rien n'est modifié sur le poêle.
 * ========================================================================= */
const DIAG_STEPS = ['Internet du téléphone', 'Serveur de liaison', 'Boîtier du poêle', 'Liaison avec le poêle', 'Alarmes', 'Mesures et heure'];
const DIAG = { run: 0, busy: false, rows: [], finds: [], last: null, sum: '' };
const DIAG_PANEL = 'En attendant, utilisez les boutons du poêle.';
const DIAG_CALL = 'Si cela continue, prévenez la personne qui a installé l\'application.';

const diagWait = async (test, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (test()) return true; return !!test(); };
/* Internet marche-t-il ? Deux adresses, pour ne pas accuser le téléphone si l'une des deux est en panne */
async function netProbe(url, opts) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  try { const r = await fetch(url, { cache: 'no-store', signal: ctl.signal, ...opts }); return r.ok || r.type === 'opaque'; } catch { return false; } finally { clearTimeout(t); }
}
async function hasInternet() {
  if (navigator.onLine === false) return false;
  const r = [netProbe('https://raw.githubusercontent.com/Hassiorumeau/mon-poele/main/mise-a-jour/version.json'), netProbe('https://www.gstatic.com/generate_204', { mode: 'no-cors' })];
  return (await r[0]) || (await r[1]);
}

/* Un problème trouvé : k = 'x' (bloquant) ou 'w' (à surveiller), t = la phrase, todo = quoi faire, act = boutons */
const DIAG_FIND = {
  net: () => ({ k: 'x', s: 'Pas de connexion', t: 'Le téléphone n\'a pas Internet.', todo: ['Activez le Wi-Fi ou les données mobiles, et vérifiez que le mode avion est coupé.', 'Si le Wi-Fi est déjà activé, coupez-le pour essayer avec les données mobiles.', DIAG_PANEL] }),
  srv: () => ({ k: 'x', s: 'Il ne répond pas', t: 'Internet marche, mais le serveur de liaison ne répond pas.', todo: ['Attendez quelques minutes, puis recommencez.', 'Si vous êtes en Wi-Fi, coupez-le pour essayer avec les données mobiles.', DIAG_PANEL, DIAG_CALL] }),
  auth: () => ({ k: 'x', s: 'Il refuse le code de connexion', t: 'Le code de connexion n\'est plus accepté.', todo: ['Prévenez la personne qui a installé l\'application : il faut un nouveau code.', DIAG_PANEL] }),
  topic: () => ({ k: 'x', s: 'Il refuse le nom du boîtier', t: 'Le nom du boîtier n\'est pas accepté par le serveur.', todo: [`Prévenez la personne qui a installé l'application : le nom « ${CFG.base} » doit être le même partout, majuscules comprises.`, DIAG_PANEL] }),
  box: () => ({ k: 'x', s: 'Il ne répond pas', t: 'Le boîtier du poêle n\'est plus en ligne.', todo: ['Regardez si le poêle est branché et si son écran est allumé.', 'Regardez si la box Internet de la maison est allumée.', 'Si tout vient d\'être rallumé, attendez 3 minutes, puis recommencez.', DIAG_CALL] }),
  never: () => ({ k: 'x', s: 'Jamais vu en ligne', t: 'Aucun boîtier ne s\'est annoncé sur le serveur.', todo: ['Regardez si le poêle est branché et si la box Internet de la maison est allumée.', `Prévenez la personne qui a installé l'application : le boîtier n'est pas encore relié au serveur, ou il n'utilise pas le nom « ${CFG.base} ».`] }),
  stove: () => ({ k: 'x', s: 'Le poêle ne répond pas au boîtier', t: 'Le boîtier est en ligne, mais le poêle ne lui répond pas.', todo: ['Regardez si l\'écran du poêle est allumé.', 'Vérifiez que le câble entre le petit boîtier et le poêle est bien enfoncé.', DIAG_PANEL, DIAG_CALL] }),
  alarm: (s) => ({ k: 'x', s: `${STATUS_TEXT[s] || 'Alarme'} (code ${s})`, t: `Le poêle signale : ${(STATUS_TEXT[s] || 'une alarme').replace(/^./, (c) => c.toLowerCase())}.`, todo: [ALARM_HELP[s] || 'Le poêle s\'est mis en sécurité. Vérifiez-le, puis réinitialisez l\'alarme.'], act: ['reset', alarmFaq(s) && 'faq'] }),
  past: (l) => ({ k: 'w', s: 'Aucune en ce moment', t: 'Tout fonctionne, mais le poêle a eu un souci ces dernières 24 heures.', list: l }),
  probe: (v) => ({ k: 'w', s: v === null ? 'Température de la pièce inconnue' : `Température de la pièce : ${fr(v, 1)} °C`, t: 'La température de la pièce paraît fausse.', todo: ['La sonde du poêle est peut-être débranchée ou abîmée.', DIAG_CALL] }),
  clock: (m) => ({ k: 'w', s: `L'heure du poêle est fausse de ${ago(m * 60000)}`, t: 'L\'heure du poêle est fausse.', todo: ['La programmation peut se déclencher au mauvais moment.'], act: ['clock'] }),
  wifi: () => ({ k: 'w', s: 'En ligne, mais Wi-Fi faible', t: 'Le boîtier du poêle capte mal le Wi-Fi.', todo: ['Rapprochez la box du poêle, ou ajoutez un répéteur Wi-Fi, si des coupures reviennent.'] }),
};
const clockGap = () => { const d = S.d.STOVE_DATETIME ? new Date(String(S.d.STOVE_DATETIME).replace(' ', 'T')) : null; return d && !isNaN(d) && S.timeAt ? Math.round(Math.abs(d - S.timeAt) / 60000) : null; };
const boxRssi = () => num((S.sys.WiFi || {}).rssi) ?? num(String(stdt().WPWR || '').replace(/[^-\d]/g, ''));

async function runDiag() {
  const id = ++DIAG.run, demo = CFG.mode === 'demo', live = () => id === DIAG.run, link = LINK;
  Object.assign(DIAG, { busy: true, rows: DIAG_STEPS.map(() => ({ k: '', s: '' })), finds: [], last: null, sum: '' });
  let i = -1;
  const step = () => { i++; DIAG.rows[i] = { k: 'run', s: 'Vérification…' }; drawDiag(); return sleep(350); }; // assez lent pour être lu
  const good = (s) => { DIAG.rows[i] = { k: 'ok', s }; };
  const found = (f, row = i) => { DIAG.finds.push(f); DIAG.rows[row] = { k: f.k, s: f.s }; };
  const end = () => {
    if (!live()) return;
    DIAG.busy = false; DIAG.last = Date.now();
    const x = DIAG.finds.filter((f) => f.k === 'x');
    DIAG.sum = (x.length ? x : DIAG.finds).map((f) => f.t).join(' ') || 'Tout fonctionne.';
    drawDiag();
  };
  const q = { quiet: true };

  await step();
  if (!demo && S.broker !== 'online' && !S.topicErr && !(await hasInternet()) && S.broker !== 'online') { if (live()) found(DIAG_FIND.net()); return end(); }
  if (!live()) return;
  good('Il fonctionne');

  await step();
  await diagWait(() => !live() || S.broker === 'online' || S.authErr || S.topicErr, 15000);
  if (!live()) return;
  if (S.broker !== 'online') { found(S.topicErr ? DIAG_FIND.topic() : S.authErr ? DIAG_FIND.auth() : DIAG_FIND.srv()); return end(); }
  good('Il répond, accès accepté');

  await step();
  await diagWait(() => !live() || S.module !== null || demo, 6000);
  if (!live()) return;
  if (S.module === '0') { found(DIAG_FIND.box()); return end(); }
  // On interroge vraiment le poêle : après une coupure de courant, le serveur croit encore le boîtier en ligne pendant une à deux minutes
  let r = null;
  for (let n = 0; n < 2 && !r && live(); n++) r = await cmd('GET STAT', null, { ...q, timeout: 8000 }).catch(() => null);
  if (!live()) return;
  if (LINK !== link || !LINK.connected) { found(DIAG_FIND.srv(), 1); DIAG.rows[2] = { k: '', s: '' }; return end(); }
  if (!r || S.module === '0') { found(S.module === null ? DIAG_FIND.never() : DIAG_FIND.box()); return end(); }
  const rssi = boxRssi();
  if (rssi && rssi < -78) found(DIAG_FIND.wifi()); else good(rssi ? `En ligne, signal Wi-Fi ${rssi >= -67 ? 'bon' : 'moyen'}` : 'En ligne');

  await step();
  const s = r.SUCCESS && r.DATA ? num(r.DATA.STATUS) : null;
  if (s === null) { found(DIAG_FIND.stove()); return end(); }
  good('Le poêle a répondu');

  await step();
  for (const c of ['GET ALLS', 'GET CNTR', 'GET TIME']) if (live()) await cmd(c, null, { ...q, timeout: 8000 }).catch(() => {});
  if (!live()) return;
  journalTick();
  const past = errorLines().filter((l) => /raté|surchauffe|\(code \d+\)/.test(l)).slice(-4);
  if (s >= 239) found(DIAG_FIND.alarm(s)); else if (past.length) found(DIAG_FIND.past(past)); else good('Aucune');

  await step();
  if (!live()) return;
  const cur = num(S.d[roomProbe()]), gap = clockGap();
  good(`Pièce ${cur === null ? '?' : fr(cur, 1)} °C${gap === null ? '' : ', heure juste'}`);
  if (cur === null || cur < -10 || cur > 60) found(DIAG_FIND.probe(cur));
  if (gap !== null && gap > 5) found(DIAG_FIND.clock(gap));
  end();
}

const DIAG_ACT = { reset: 'Réinitialiser l\'alarme', faq: 'Que faire ?', clock: 'Mettre le poêle à l\'heure' };
function drawDiag() {
  if ($('diagSheet').classList.contains('hidden')) return;
  const F = [...DIAG.finds].sort((a, b) => (a.k === 'x' ? 0 : 1) - (b.k === 'x' ? 0 : 1)), s = status();
  $('diagDemo').classList.toggle('hidden', CFG.mode !== 'demo');
  $('diagHead').innerHTML = DIAG.busy ? '<div class="diagres run">Vérification en cours… Cela peut prendre 30 secondes.</div>'
    : F.length ? F.map((f) => `<div class="diagres ${f.k}">${esc(f.t)}</div>`
      + (f.todo ? (f.todo.length > 1 ? `<ol class="diagtodo">${f.todo.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : `<p class="diagtodo">${esc(f.todo[0])}</p>`) : '')
      + (f.list ? `<ul class="diagtodo">${f.list.map((t) => `<li>${esc(t.replace(/^- /, ''))}</li>`).join('')}</ul>` : '')
      + (f.act || []).filter(Boolean).map((a) => `<button class="btn wide${a === 'faq' ? ' secondary' : ''}" type="button" data-diag="${a}">${DIAG_ACT[a]}</button>`).join('')).join('')
      : `<div class="diagres ok">Tout fonctionne.</div><p class="diagtodo">${s === null ? '' : `État du poêle : ${esc((STATUS_TEXT[s] || 'code ' + s).toLowerCase())}. `}Si quelque chose vous gêne quand même, cherchez-le dans la liste de l'onglet Aide, ou appelez à l'aide.</p>`;
  $('diagRows').innerHTML = DIAG_STEPS.map((n, i) => {
    const r = DIAG.rows[i] || { k: '', s: '' };
    return `<li class="${r.k || 'no'}"><i aria-hidden="true">${{ ok: '✓', x: '!', w: '!' }[r.k] || ''}</i><span>${n}<small>${esc(r.s || (DIAG.busy ? 'En attente' : 'Pas vérifié'))}</small></span></li>`;
  }).join('');
  $('diagAgain').disabled = DIAG.busy;
  $('diagCall').classList.toggle('hidden', DIAG.busy); // seule entrée vers l'appel à l'aide : le diagnostic est toujours fait avant
}
function openDiag() { $('diagSheet').classList.remove('hidden'); $('diagSheet').firstElementChild.scrollTop = 0; runDiag(); }
function closeDiag() { DIAG.run++; if (DIAG.busy) { DIAG.busy = false; DIAG.last = null; } $('diagSheet').classList.add('hidden'); }
$('diagBtn').onclick = $('splashDiag').onclick = $('diagAgain').onclick = openDiag;
$('diagClose').onclick = closeDiag;
$('diagCall').onclick = () => { closeDiag(); openHelpSheet(); };
$('diagHead').onclick = async (e) => {
  const b = e.target.closest('[data-diag]'); if (!b) return;
  const a = b.dataset.diag;
  if (a === 'faq') { const f = alarmFaq(status()); closeDiag(); if (f) openFaq(f); return; }
  if (a === 'clock') await $('syncClock').onclick();
  if (a === 'reset') {
    if (!canWrite() || !(await confirmBox('🚨', 'Réinitialiser l\'alarme ? Le poêle restera éteint, vous pourrez le rallumer ensuite.'))) return;
    if (!(await cmd('CMD OFF', 'Alarme réinitialisée', { confirmed: true }).catch(() => null))) return;
    await sleep(2500);
  }
  if (!$('diagSheet').classList.contains('hidden')) openDiag();
};

/* =========================================================================
 * Écran de chargement : l'application ne s'ouvre qu'une fois les infos du poêle lues
 * ========================================================================= */
const SPLASH_STEPS = [
  [0, 'Chargement en cours…'],
  [6000, 'Le chargement met un peu plus de temps que prévu…'],
  [15000, 'Le chargement est anormalement long…'],
  [30000, 'Le chargement n\'a pas réussi.'],
];
const SPLASH_FAIL = SPLASH_STEPS[SPLASH_STEPS.length - 1][0];
const SPLASH_MIN = 1500; // durée minimale, pour ne pas « clignoter »
const SPLASH = { on: false, t0: 0, timer: null };
function splashStart() {
  SPLASH.on = true; SPLASH.t0 = Date.now();
  $('splash').classList.remove('hidden', 'failed');
  SPLASH_STOVE.update();
  $('splashActions').classList.add('hidden');
  $('splashFill').style.width = '0';
  clearInterval(SPLASH.timer);
  SPLASH.timer = setInterval(splashCheck, 400);
  splashCheck();
}
const dataReady = () => num(S.d.STATUS) !== null && num(S.d.SETP) !== null;
function splashCheck() {
  if (!SPLASH.on) return;
  const el = Date.now() - SPLASH.t0;
  if (dataReady() && el >= SPLASH_MIN) {
    SPLASH.on = false; clearInterval(SPLASH.timer);
    $('splashFill').style.width = '100%';
    setTimeout(() => $('splash').classList.add('hidden'), 250);
    return;
  }
  const failed = el >= SPLASH_FAIL || ((S.authErr || S.topicErr) && CFG.mode !== 'demo');
  let msg = SPLASH_STEPS[0][1];
  for (const [t, m] of SPLASH_STEPS) if (el >= t) msg = m;
  if (failed) msg = SPLASH_STEPS[SPLASH_STEPS.length - 1][1];
  const c = connState();
  let help = '';
  if (failed) help = (S.authErr || S.topicErr) ? c.help : (c.cls === 'bad' ? c.help + ' ' : 'Le poêle n\'a pas répondu. ') + 'L\'application continue d\'essayer toute seule.';
  else if (el >= SPLASH_STEPS[1][0] && c.cls === 'bad') help = c.title + '.';
  if ($('splashMsg').textContent !== msg) $('splashMsg').textContent = msg;
  $('splashHelp').textContent = help;
  $('splash').classList.toggle('failed', failed);
  $('splashActions').classList.toggle('hidden', !failed);
  $('splashFill').style.width = (failed ? 100 : Math.min(92, (el / SPLASH_FAIL) * 100)) + '%';
}
$('splashRetry').onclick = () => { startLink(); splashStart(); };
$('splashConn').onclick = () => showSetup();

/* =========================================================================
 * Bilan complet : une fois après la première connexion (ou si elle échoue), puis à la demande dans les réglages avancés.
 * Il ne fait que lire. Le texte est nettoyé (ni jeton, ni nom, ni numéro, ni adresse) et ne part que si la personne l'envoie elle-même.
 * ========================================================================= */
const BILAN = { busy: false, sms: '', full: '', seen: false };
const BILAN_CMDS = ['GET STDT', 'GET STAT', 'GET ALLS', 'GET CNTR', 'GET DPRS', 'GET TIME', 'GET CHRD', 'WPC ALLS'];
// Réponses du poêle et du module : seules ces valeurs sont reprises
const BILAN_STDT = ['MOD', 'VER', 'CORE', 'FWDATE', 'STOVETYPE', 'FLUID', 'UICONFIG', 'MAINTPROBE', 'FAN2TYPE', 'FAN2MODE', 'FANLMINMAX', 'SPLMIN', 'SPLMAX', 'CHRSTATUS', 'PSENSTYPE', 'PELLETTYPE', 'BLEMBMODE', 'AUTONOMYTYPE', 'NOMINALPWR'];
const BILAN_D = [['STATUS', 'LSTATUS', 'FSTATUS', 'EFLAGS', 'IN', 'OUT'], ['SETP', 'PWR', 'F2L', 'F1V', 'F1RPM', 'F2V', 'FDR', 'DP', 'DPT'], ['T1', 'T2', 'T3', 'T4', 'T5'], ['BECO', 'SECO', 'CHRSTATUS', 'CHRON', 'CHRSRC', 'CLOCKSRC', 'SLNT'], ['IGN', 'IGNERRORS', 'OVERTMPERRORS', 'PQT', 'POWERTIME', 'HEATTIME', 'SERVICETIME', 'ONTIME']];

/* Dernier filtre avant l'affichage : tout ce qui pourrait identifier quelqu'un est remplacé */
function bilanClean(t) {
  const st = stdt(), w = S.sys.WiFi || {};
  const secrets = [CFG.pass, CFG.user, HELPER.name, HELPER.phone, st.SN, st.WSSID, st.LABEL, w.ssid, w.SSID].map((x) => String(x || '').trim()).filter((x) => x.length > 2);
  for (const x of secrets.sort((a, b) => b.length - a.length)) if (x.toLowerCase() !== 'wpalacontrol' && x !== CFG.base) t = t.split(x).join('[masqué]');
  return t.replace(/setup=[\w-]+/g, 'setup=[masqué]').replace(/\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/gi, '[masqué]').replace(/\b(?!127\.0\.0\.1\b)\d{1,3}(?:\.\d{1,3}){3}\b/g, '[masqué]')
    .replace(/\b[A-Za-z0-9]{40,}\b/g, '[masqué]').replace(/\bLT\d{6,}\b/g, '[masqué]').replace(/[\w.+-]+@[\w-]+\.\w+/g, '[masqué]').replace(/(?:\+|\b)\d{10,15}\b/g, '[masqué]');
}
const bilanRow = (o, keys) => keys.filter((k) => o[k] !== undefined && o[k] !== null && o[k] !== '').map((k) => `${k}=${Array.isArray(o[k]) ? o[k].join('/') : o[k]}`).join(' ');

function bilanText(calls, full) {
  const l = [], d = S.d, core = S.sys.Core || {}, ua = navigator.userAgent, m = (re) => (ua.match(re) || [])[1] || '?', demo = CFG.mode === 'demo', up = APK && APK.updateInfo ? updInfo() : {};
  if (demo) l.push('ESSAI : poêle simulé, valeurs inventées');
  l.push('Claude, voici le bilan de l\'appli Mon Poêle après installation. Dis-moi ce qui ne va pas et ce qu\'il faut corriger.', '');
  let apk = ''; try { apk = APK ? APK.version() : ''; } catch { /* rien */ }
  l.push(`BILAN ${dhm(Date.now())}`, `Appli ${up.name || APP_VERSION || '?'} no ${up.build ?? '?'}, APK ${apk || 'aucun'}, mise à jour ${up.state || '?'}${up.error ? ' ' + up.error : ''}`);
  const nc = navigator.connection || {};
  l.push(`Android ${m(/Android ([\d.]+)/)}, Chrome ${m(/Chrome\/(\d+)/)}, ${m(/Android [\d.]+; ([^;)]+?)(?: Build|;|\))/)}, écran ${innerWidth}x${innerHeight}, réseau ${nc.type || nc.effectiveType || '?'}`);
  l.push('', 'ÉTAPES');
  DIAG_STEPS.forEach((n, i) => { const r = DIAG.rows[i] || {}; l.push(`${i + 1} ${{ ok: 'OK', x: 'ERREUR', w: 'ATTENTION' }[r.k] || 'non vérifié'} ${n} : ${r.s || '-'}`); });
  l.push('Conclusion : ' + (DIAG.sum || 'interrompu'));
  l.push('', 'LIAISON');
  let host = '?'; try { host = new URL(CFG.url).host; } catch { /* adresse illisible */ }
  l.push(`Serveur ${host === 'mqtt.flespi.io' ? 'flespi' : 'autre que flespi'}, jeton de ${Math.max(String(CFG.user || '').length, String(CFG.pass || '').length)} caractères, nom ${CFG.base}`);
  l.push(`Etat ${S.broker}${S.authErr ? ' accès refusé' : ''}${S.topicErr ? ' nom refusé' : ''}, module ${S.module ?? 'jamais vu'}${S.brokerErr ? ', ' + S.brokerErr : ''}`);
  if (NETLOG.length) l.push('Suivi ' + NETLOG.slice(full ? -20 : -6).join(', '));
  l.push(`Module ${core.version || '?'}, Wi-Fi ${boxRssi() ?? '?'} dBm, allumé depuis ${J.boot ? ago(Date.now() - J.boot) : '?'}`);
  l.push('Demandes ' + (calls.length ? calls.map((c) => `${c.c} ${c.ok ? c.ms : c.e}`).join(', ') : 'aucune, boîtier non joint'));
  if (full || S.stdt || num(d.STATUS) !== null) {
    l.push('', 'POÊLE', bilanRow(stdt(), BILAN_STDT));
    for (const g of BILAN_D) l.push(bilanRow(d, g));
    const gap = clockGap(); if (gap !== null) l.push(`Heure décalée de ${gap} min`);
    l.push(`Pièce lue sur ${roomProbe()}, minuteur ${d.TIMER ? 'oui' : 'non'}`);
  }
  const er = errorLines().slice(-5);
  l.push('', 'ERREURS 24 H', ...(er.length ? er : ['Aucune']), 'Erreurs de l\'appli : ' + (JSERR.length ? JSERR.join(' ; ') : 'aucune'));
  if (full) {
    const keep = new Set([...BILAN_STDT, ...BILAN_D.flat(), 'STOVE_DATETIME', 'STOVE_WDAY', 'DP_TARGET', 'DP_PRESS', 'TIMER', 'PSENSTSH', 'PSENSLMAX', 'PSENSLMIN', 'PSENSLTSH', 'PSENSLEVEL', 'APLTS', 'APLWDAY', 'FANLMINMAX']);
    l.push('', 'RÉPONSES BRUTES');
    for (const c of calls) l.push(`${c.c} : ${c.r ? JSON.stringify({ ok: !!c.r.SUCCESS, info: { RSP: (c.r.INFO || {}).RSP, MSG: (c.r.INFO || {}).MSG }, data: Object.fromEntries(Object.entries(c.r.DATA || {}).filter(([k]) => keep.has(k) || /^[DP]\d$/.test(k))), autres: Object.keys(c.r.DATA || {}).filter((k) => !keep.has(k) && !/^[DP]\d$/.test(k)) }) : c.e}`);
    l.push('Navigateur : ' + ua);
  }
  const t = bilanClean(l.filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n'));
  return full ? t : smsText(t);
}

async function runBilan() {
  if (BILAN.busy) return;
  BILAN.busy = true; BILAN.sms = BILAN.full = ''; drawBilan();
  const calls = [];
  try {
    await runDiag();
    let lost = 0;
    for (const c of BILAN_CMDS) {
      if (lost > 1 || !LINK || !LINK.connected || (DIAG.rows[2] || {}).k === 'x') break; // le boîtier ne répond pas : inutile d'attendre à chaque demande
      const t = Date.now();
      try { const r = await cmd(c, null, { quiet: true, timeout: 7000 }); calls.push({ c, r, ok: !!(r && r.SUCCESS), ms: (Date.now() - t) + 'ms', e: `ERREUR ${((r || {}).INFO || {}).MSG || ''}`.trim() }); lost = 0; }
      catch (e) { calls.push({ c, ok: false, e: e.message === 'timeout' ? 'SANS RÉPONSE' : 'COUPÉ' }); lost++; }
    }
    BILAN.sms = bilanText(calls, false); BILAN.full = bilanText(calls, true);
  } catch (e) { BILAN.sms = BILAN.full = bilanClean(`Claude, le bilan de l'appli Mon Poêle a échoué : ${e && e.message}`); }
  BILAN.busy = false; drawBilan();
}
const smsParts = (t) => { const n = t.length + (t.match(/[{}[\]|~^\\€]/g) || []).length; return n <= 160 ? 1 : Math.ceil(n / 153); };
function drawBilan() {
  const b = BILAN.busy, bad = DIAG.finds.length;
  $('bilanState').className = 'diagres ' + (b ? 'run' : bad ? 'w' : 'ok');
  $('bilanState').textContent = b ? 'Bilan en cours… Cela peut prendre une minute.' : bad ? DIAG.sum : 'Tout fonctionne.';
  $('bilanDone').classList.toggle('hidden', b);
  $('bilanText').textContent = BILAN.sms;
  $('bilanSize').textContent = b ? '' : `Environ ${smsParts(BILAN.sms)} SMS. Relisez-le si vous voulez : il ne contient ni code de connexion, ni nom, ni numéro.`;
  $('bilanShare').classList.toggle('hidden', !(APK && APK.share));
}
function openBilan() { $('bilanSheet').classList.remove('hidden'); $('bilanSheet').firstElementChild.scrollTop = 0; runBilan(); }
$('bilanBtn').onclick = $('splashBilan').onclick = $('bilanAgain').onclick = openBilan;
$('bilanClose').onclick = () => $('bilanSheet').classList.add('hidden');
$('bilanSms').onclick = (e) => {
  const p = cleanPhone($('bilanPhone').value);
  if (!phoneOk(p)) { e.preventDefault(); toast('Entrez d\'abord votre numéro de téléphone.', true); $('bilanPhone').focus(); return; }
  $('bilanSms').href = `sms:${p}${/iPad|iPhone|iPod/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(BILAN.sms)}`;
};
$('bilanShare').onclick = () => APK.share(BILAN.full);
$('bilanCopy').onclick = async () => {
  try { if (APK && APK.copy) APK.copy(BILAN.full); else await navigator.clipboard.writeText(BILAN.full); toast('✓ Texte copié'); } catch { toast('La copie n\'a pas marché.', true); }
};
/* Une seule fois par téléphone, dès que le poêle est lu. Si la première connexion échoue : une fois par ouverture, jusqu'à ce qu'elle réussisse. */
const bilanTimer = setInterval(() => {
  let done; try { done = localStorage.getItem('monpoele.bilan'); } catch { done = '1'; }
  if (done) return clearInterval(bilanTimer);
  if (CFG.mode !== 'mqtt' || document.hidden || document.querySelector('.overlay:not(.hidden)')) return;
  const open = $('splash').classList.contains('hidden');
  if (open && dataReady() && Date.now() - SPLASH.t0 > 4000) { try { localStorage.setItem('monpoele.bilan', '1'); } catch { /* stockage indisponible */ } clearInterval(bilanTimer); openBilan(); }
  else if (!open && $('splash').classList.contains('failed') && Date.now() - SPLASH.t0 >= SPLASH_FAIL && !BILAN.seen) { BILAN.seen = true; openBilan(); }
}, 1000);

/* =========================================================================
 * Nouveautés : une fenêtre courte, une seule fois après chaque mise à jour. À compléter à chaque version (tests/verifier.sh le contrôle) :
 * numéro de version : 1 à 3 phrases simples, 100 signes au plus chacune, pour quelqu'un qui n'est pas technicien.
 * ========================================================================= */
const NEWS = {
  18: ['L\'aide ne propose plus que des réglages vérifiés et testés sur un vrai poêle.'],
  17: ['Le type de granulés est mieux expliqué, avec ses dosages de granulés et d\'air.'],
  16: ['Les réglages avancés dont l\'effet n\'est pas certain sont maintenant masqués.'],
  15: ['Après chaque mise à jour, cette fenêtre vous dira ce qui a changé.', 'Un bilan complet de l\'installation peut être envoyé par SMS (dans les réglages avancés).'],
};
const NEWS_LAST = Math.max(...Object.keys(NEWS).map(Number));
function newsLines(seen) { return Object.keys(NEWS).map(Number).filter((b) => b > seen).sort((a, b) => b - a).flatMap((b) => NEWS[b]).slice(0, 4); }
$('newsClose').onclick = () => $('newsSheet').classList.add('hidden');
(function setupNews() {
  const get = () => { try { return localStorage.getItem('monpoele.vu'); } catch { return String(NEWS_LAST); } };
  const put = () => { try { localStorage.setItem('monpoele.vu', String(NEWS_LAST)); } catch { /* stockage indisponible */ } };
  const seen = get();
  if (seen === null && CFG.mode !== 'mqtt') return put(); // première installation : rien n'est nouveau
  const lines = newsLines(Number(seen) || 0);
  if (!lines.length) return;
  const t = setInterval(() => {
    // Après le bilan, jamais par-dessus une autre fenêtre, une alarme ou une panne
    if (CFG.mode !== 'mqtt' || document.hidden || document.querySelector('.overlay:not(.hidden)') || !$('splash').classList.contains('hidden') || !dataReady() || isAlarm() || connState().cls !== 'ok' || dialDrag || sendTimer) return;
    try { if (!localStorage.getItem('monpoele.bilan')) return; } catch { /* stockage indisponible */ }
    clearInterval(t); put();
    $('newsList').innerHTML = lines.map((x) => `<li>${esc(x)}</li>`).join('');
    $('newsSheet').classList.remove('hidden');
  }, 1200);
})();

/* =========================================================================
 * Démarrage
 * ========================================================================= */
(function boot() {
  const fromHash = cfgFromHash();
  if (fromHash) {
    const changed = fromHash.url !== CFG.url || fromHash.user !== CFG.user || fromHash.pass !== CFG.pass || fromHash.base !== CFG.base || CFG.mode !== 'mqtt';
    CFG = { ...CFG, ...fromHash, mode: 'mqtt' };
    saveCfg(CFG);
    if (changed) setTimeout(() => toast('✓ Configuration enregistrée'), 300);
  }
  if (window.MONPOELE_DEMO || new URLSearchParams(location.search).has('demo')) { CFG.mode = 'demo'; }
  applyStoveColor();
  drawConnBox();
  if (!CFG.mode) showSetup();
  else { splashStart(); startLink(); }
  render();
  setInterval(() => { if (currentTab === 'prog') renderProg(false); }, 30000);
  if (APK && APK.bootOk) setTimeout(() => { try { APK.bootOk(); } catch { /* rien */ } }, 1500);
  if (!APK && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
