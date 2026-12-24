'use strict';
/* Poêle Delphine 2 dessiné et animé. Aucune image à télécharger : tout est dessiné par le téléphone.
 * new StoveView(élément, () => scène) ; scène = { fire: 0..1, ember: 0..1, pellets, smoke, lcd } */
const STOVE_COLORS = { anthracite: ['#454a50', '#2c3034', '#727980'], ivoire: ['#ddd3b4', '#b9ae8c', '#fbf6e4'], bordeaux: ['#a3202c', '#74131d', '#d0525c'] };
const FLAME_SVG = '<svg class="ico-flame" viewBox="0 0 26 30" aria-hidden="true"><path d="M13 1c2 6 10 9 10 18a10 10 0 0 1-20 1c0-5 3-7 4-11 2 2 3 3 3 5 3-3 4-8 3-13z" fill="#ff7a1a"/><path d="M13 14c1 3 5 5 5 9a5 5 0 0 1-10 0c0-3 4-5 5-9z" fill="#ffd257"/></svg>';

/* Ce que l'on voit derrière la vitre selon l'état lu sur le poêle */
function stoveScene(s, pwr) {
  const none = { fire: 0, ember: 0, pellets: false, smoke: false };
  if (s === null || s === undefined) return none;
  const heat = 0.36 + Math.min(5, Math.max(1, pwr || 3)) * 0.128;
  if (s === 2 || s === 3 || s === 5) return { fire: 0, ember: 0.35, pellets: false, smoke: true };
  if (s === 4) return { fire: 0.22, ember: 0.8, pellets: true, smoke: true };
  if (s === 6 || s === 7 || s === 8) return { fire: heat, ember: 1, pellets: true, smoke: false };
  if (s === 9) return { fire: 0, ember: 0.5, pellets: false, smoke: false };
  if (s === 10) return { fire: 0.12, ember: 0.5, pellets: false, smoke: true };
  if (s === 12) return { fire: 0, ember: 0.18, pellets: false, smoke: true };
  if (s === 11) return { fire: 0.4, ember: 1, pellets: false, smoke: false };
  if (s === 17) return { fire: 0.3, ember: 0.8, pellets: false, smoke: false };
  return none;
}

const STOVE_STILL = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)').matches : false;
let stoveSprites = null;
function makeSprites() {
  const one = (c) => {
    const k = document.createElement('canvas'); k.width = k.height = 64;
    const g = k.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, `rgba(${c},1)`); r.addColorStop(0.4, `rgba(${c},.45)`); r.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return k;
  };
  return { fire: ['255,214,120', '255,150,40', '240,80,14', '150,24,6'].map(one), smoke: one('170,160,155') };
}

let stoveCount = 0;
class StoveView {
  constructor(el, scene) {
    const id = 'stv' + (++stoveCount);
    this.el = el; this.scene = scene; this.parts = []; this.pellets = [];
    this.h = 0; this.e = 0; this.acc = 0; this.wait = 0; this.last = 0; this.raf = 0;
    el.classList.add('stove');
    // Dessin d'après les photos Tresco : façade de verre noir entre deux montants de couleur, hublot arrondi en diagonale, écran posé dessus
    const post = (x, dir) => `<g transform="translate(${x} 0) scale(${dir} 1)"><rect class="sv1" y="42" width="25" height="532"/><rect class="sv2" x="0" y="42" width="6" height="532"/><rect class="sv3" x="13" y="42" width="6" height="532" opacity=".75"/></g>`;
    const hole = 'M64 253h84q28 0 28 28v128H92q-28 0-28-28z';
    el.innerHTML = `<svg viewBox="0 0 240 590" aria-hidden="true"><defs><linearGradient id="${id}" x2="1" y2="1"><stop stop-color="#2b2b2d"/><stop offset=".45" stop-color="#151516"/><stop offset="1" stop-color="#1e1e20"/></linearGradient></defs>
<ellipse cx="120" cy="577" rx="119" ry="10" opacity=".28"/>
<path d="M74 36l8-31q1-4 5-4h66q4 0 5 4l8 31z" fill="#232427"/><rect x="88" y="6" width="64" height="24" rx="4" fill="#050505" stroke="#4a4c50" stroke-width="1.5"/><text class="lcd" x="120" y="26" text-anchor="middle" font-size="22" font-weight="700" fill="#ff9a3d"></text>
${post(4, 1)}${post(236, -1)}
<rect x="28" y="42" width="184" height="532" fill="url(#${id})"/><rect x="2" y="34" width="236" height="10" rx="3" fill="#1a1b1d"/><path d="M4 36h232" stroke="#55575b" stroke-width="1.5"/>
<g fill="#6b6d70"><circle cx="42" cy="72" r="3.5"/><circle cx="198" cy="72" r="3.5"/><circle cx="42" cy="540" r="3.5"/><circle cx="198" cy="540" r="3.5"/></g>
<path d="${hole}" fill="#080505" stroke="#3a3a3c" stroke-width="2.5"/></svg><canvas></canvas><svg class="glass" viewBox="0 0 240 590" aria-hidden="true"><path d="M28 44h92L28 330z" fill="#fff" opacity=".07"/></svg>`;
    this.c = el.querySelector('canvas'); this.g = this.c.getContext('2d'); this.lcd = el.querySelector('.lcd');
    document.addEventListener('visibilitychange', () => this.wake());
    this.wake();
  }
  setColor(name) {
    const c = STOVE_COLORS[name] || STOVE_COLORS.anthracite;
    c.forEach((k, i) => this.el.style.setProperty('--sv' + (i + 1), k));
  }
  update() {
    const s = this.scene();
    if (this.lcd.textContent !== (s.lcd || '')) this.lcd.textContent = s.lcd || '';
    this.wake();
  }
  visible() { return !document.hidden && this.c.clientWidth > 0; }
  /* L'animation s'arrête toute seule quand l'écran est caché ou quand il n'y a plus rien à bouger : la batterie est épargnée. */
  wake() {
    if (this.raf || !this.visible()) return;
    if (STOVE_STILL) { this.parts = []; this.pellets = []; for (let i = 0; i < 90; i++) this.draw(0.05, i * 0.05); return; }
    this.last = performance.now();
    const loop = (t) => {
      this.raf = 0;
      const dt = Math.max(0, Math.min(0.05, (t - this.last) / 1000)); this.last = t;
      const busy = this.draw(dt, t / 1000);
      if (busy && this.visible()) this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  draw(dt, t) {
    const { c, g } = this, s = this.scene(), rnd = (a, b) => a + Math.random() * (b - a);
    const d = Math.min(2, window.devicePixelRatio || 1), W = Math.round(c.clientWidth * d), H = Math.round(c.clientHeight * d);
    if (!W || !H) return false;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const { fire: F, smoke } = stoveSprites || (stoveSprites = makeSprites());
    this.h += (s.fire - this.h) * Math.min(1, dt * 1.3);
    this.e += (s.ember - this.e) * Math.min(1, dt * 0.8);
    this.acc += dt * (this.h > 0.03 ? 95 : 0);
    while (this.acc > 1) {
      this.acc--;
      const o = (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
      this.parts.push({ x: o, l: 0, m: rnd(0.55, 1.05) * (1 - Math.abs(o) * 0.45), v: rnd(0.7, 1.05), w: rnd(0, 6.3), z: rnd(0.75, 1.2) });
    }
    if (s.pellets && (this.wait -= dt) < 0) { this.wait = rnd(0.25, 0.9) / (0.5 + s.fire); this.pellets.push({ x: rnd(-0.05, 0.05), y: 0, v: 0, r: rnd(0, 3) }); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
    for (const k of this.pellets) {
      k.v += dt * 2.2; k.y += k.v * dt; k.r += dt * 5;
      g.save(); g.translate(W / 2 + k.x * W, k.y * H); g.rotate(k.r); g.fillStyle = '#c18a52';
      g.fillRect(-W * 0.024, -W * 0.01, W * 0.048, W * 0.02); g.restore();
    }
    this.pellets = this.pellets.filter((k) => k.y < 0.95);
    if (s.smoke) for (let i = 0; i < 5; i++) {
      const u = (t * 0.16 + i / 5) % 1, z = W * (0.25 + u * 0.5);
      g.globalAlpha = 0.15 * Math.sin(u * Math.PI);
      g.drawImage(smoke, W / 2 - z / 2 + Math.sin(t + i * 2) * W * 0.1, H * (0.95 - u * 0.8) - z / 2, z, z);
    }
    g.globalCompositeOperation = 'lighter';
    if (this.h > 0.03) { const z = W * 1.5; g.globalAlpha = 0.22 * this.h; g.drawImage(F[2], W / 2 - z / 2, H * 0.62 - z / 2, z, z); }
    const sway = Math.sin(t * 1.7) * 0.05 + Math.sin(t * 3.1) * 0.03;
    for (const p of this.parts) {
      p.l += dt / p.m; const u = p.l; if (u > 1) continue;
      const y = H * (0.97 - u * p.v * this.h * 1.05), z = W * (0.2 + 0.19 * this.h) * p.z * (1 - u * 0.72);
      const x = W / 2 + p.x * W * 0.52 * (1 - u * 0.7) + (sway + Math.sin(t * 5 + p.w + u * 4) * 0.035) * u * W;
      g.globalAlpha = Math.min(1, u * 8) * (1 - u) * 0.36;
      g.drawImage(F[u < 0.2 ? 0 : u < 0.52 ? 1 : u < 0.8 ? 2 : 3], x - z / 2, y - z * 0.85, z, z * 1.7);
    }
    this.parts = this.parts.filter((p) => p.l < 1);
    for (let i = 0; i < 15; i++) {
      const b = this.e * (0.55 + 0.45 * Math.sin(t * (1.1 + (i % 4) * 0.4) + i * 1.9)); if (b < 0.02) continue;
      const z = W * (0.1 + (i % 3) * 0.025); g.globalAlpha = b * 0.8;
      g.drawImage(F[i % 3 ? 2 : 1], W / 2 + (i / 14 - 0.5) * W * 0.56 - z / 2, H * (0.965 - (i % 3) * 0.012) - z / 2, z, z * 0.8);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    return s.fire > 0 || s.ember > 0 || s.smoke || this.h > 0.01 || this.e > 0.01 || this.parts.length > 0 || this.pellets.length > 0;
  }
}
