// Clockwork Content home page hero. Glowing particles gather into a watch, the
// watch turns solid and opens to show the parts of a video as you scroll, then it
// breaks back into particles that form a playing vertical video.
// If WebGL is missing, there is no graphics chip, the page opens part way down, or data
// saver is on, the hero stays a normal one-screen hero with a still picture instead, and
// the 3D code (three.js) is not downloaded at all.

(async () => {

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { ptr.tx = e.clientX / innerWidth * 2 - 1; ptr.ty = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (p, a, b) => clamp((p - a) / (b - a));
const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const TAU = Math.PI * 2;
const backOut = t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;

const hero = document.getElementById('hero'), canvas = document.getElementById('hero-gl');
const stillHero = () => {
  hero.classList.add('no-gl'); hero.classList.remove('is-3d', 'gl-on');
  const img = hero.querySelector('.hero-still'); // load the still picture straight away
  if (img) { img.loading = 'eager'; img.fetchPriority = 'high'; }
};
// ?gl=force (and ?snap, used for test shots) runs the 3D even on software rendering
const TESTGL = /[?&](snap|gl=force)\b/.test(location.search);
// the still hero for: a page opened part way down, data saver, and phones with 2 GB of memory or less
const wantsStill = () => scrollY > 40 || !!location.hash || !!(navigator.connection && navigator.connection.saveData) || (!TESTGL && !!navigator.deviceMemory && navigator.deviceMemory <= 2);
if (wantsStill()) { stillHero(); return; }
// let the page paint its words first: the graphics check below takes a moment
await new Promise(r => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 300); });
// Check for a graphics chip before loading the 3D code. With no WebGL, or with software
// rendering (no graphics chip, as in page speed tests and some virtual machines), the 3D
// would be slow, so show the still picture and skip the download.
{
  const probe = document.createElement('canvas'); probe.width = probe.height = 1;
  const attrs = { failIfMajorPerformanceCaveat: !TESTGL, powerPreference: 'high-performance' };
  let gl = null;
  try { gl = probe.getContext('webgl2', attrs) || probe.getContext('webgl', attrs); } catch (e) { gl = null; }
  if (!gl) { stillHero(); return; }
  let gpu = String(gl.getParameter(gl.RENDERER));
  if (/^webkit webgl$/i.test(gpu)) { const dbg = gl.getExtension('WEBGL_debug_renderer_info'); if (dbg) gpu = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)); }
  if (!TESTGL && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) { stillHero(); return; }
}
// start loading the 3D code now, while the rest of the page loads
const libs = Promise.all([
  import('three'),
  import('three/addons/environments/RoomEnvironment.js'),
  import('three/addons/math/MeshSurfaceSampler.js'),
  import('three/addons/postprocessing/EffectComposer.js'),
  import('three/addons/postprocessing/RenderPass.js'),
  import('three/addons/postprocessing/UnrealBloomPass.js'),
  import('three/addons/postprocessing/OutputPass.js')
]);
libs.catch(() => {}); // a failed download is handled below, where the code is first needed
try { await Promise.race([document.fonts.load('850 40px "Mona Sans"'), new Promise(r => setTimeout(r, 2500))]); } catch (e) { /* the fallback font is fine */ }
// build the watch after the page has loaded, when the browser is idle, so the words and buttons come first
if (document.readyState !== 'complete') await new Promise(r => addEventListener('load', r, { once: true }));
await new Promise(r => ('requestIdleCallback' in window ? requestIdleCallback(r, { timeout: 1200 }) : setTimeout(r, 150)));
if (wantsStill()) { stillHero(); return; }

const grain = document.createElement('canvas'); grain.width = grain.height = 128;
{ const g = grain.getContext('2d'), d = g.createImageData(128, 128); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255 | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 22; } g.putImageData(d, 0, 0); }

// ---------- the short videos that play on the watch and on the final screen ----------
// Hooks are taken from Clockwork Content's own July posting plan.
// Twelve kinds of short video, one for each hour on the dial. The first six come
// from Clockwork's own work page; the hooks read the way Shorts captions do.
const FEED = [
  ['Watch it print.', 'printer', '#FF9F43', '#E8505B'],
  ['Lo-fi drone views.', 'drone', '#2F6B3A', '#2F6B3A'],
  ['Why envy hits hard.', 'brain', '#9B59F5', '#3F2AAE'],
  ['EV battery check.', 'battery', '#22C55E', '#0B7A4B'],
  ['One brief in. 30 videos out.', 'neon', '#0A0B24', '#0A0B24'],
  ['Made by hand.', 'wood', '#D98A3A', '#7A3F14'],
  ['5 money tips.', 'chart', '#1FA2FF', '#1E3799'],
  ['3 ingredients.', 'bowl', '#FF6B81', '#B83B5E'],
  ['Day 1 of 30.', 'dumbbell', '#FFC23C', '#F0592A'],
  ['POV: golden hour.', 'sunset', '', ''],
  ['Episode 12 is out.', 'mic', '#6C4DF5', '#2A1B8F'],
  ['We made 30 videos in a week.', 'city', '', '']
];
const VW = 180, VH = 320, SCREEN_VID = 4;
const sky = (x, W, H, c1, c2) => { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fillRect(0, 0, W, H); };
const SCENE = {
  printer(x, W, H, T, v) {
    sky(x, W, H, v.c1, v.c2);
    const layers = 4 + Math.floor((T * 2.2) % 16), base = H * 0.5;
    x.fillStyle = 'rgba(10,12,30,0.55)'; x.fillRect(W * 0.12, base + 8, W * 0.76, 14);
    for (let i = 0; i < layers; i++) { const w = W * (0.48 - 0.012 * i); x.fillStyle = i % 2 ? '#FFFFFF' : '#FFE9D6'; x.fillRect((W - w) / 2, base - i * 9, w, 8); }
    const nx = W / 2 + Math.sin(T * 5) * W * 0.2, ny = base - layers * 9 - 10;
    x.fillStyle = '#1B1E3A'; x.fillRect(W * 0.08, ny - 72, W * 0.84, 16);
    x.beginPath(); x.moveTo(nx - 24, ny - 56); x.lineTo(nx + 24, ny - 56); x.lineTo(nx + 7, ny - 6); x.lineTo(nx - 7, ny - 6); x.closePath(); x.fill();
    x.fillStyle = '#FFE24A'; x.beginPath(); x.arc(nx, ny + 2, 6, 0, TAU); x.fill();
  },
  drone(x, W, H, T) {
    x.fillStyle = '#2F6B3A'; x.fillRect(0, 0, W, H);
    const off = (T * 40) % 120, cols = ['#4C9A4A', '#7FB24D', '#C9B458', '#3E7F45', '#9CC25A'];
    x.save(); x.translate(W / 2, H / 2); x.rotate(-0.35); x.translate(-W, -H - 120 + off);
    for (let r = 0; r < 18; r++) for (let c = 0; c < 9; c++) { x.fillStyle = cols[(r * 3 + c * 7) % 5]; x.fillRect(c * 90 + 4, r * 120 + 4, 82, 112); }
    x.restore();
    x.strokeStyle = '#4FC3F7'; x.lineWidth = 34; x.lineCap = 'round'; x.beginPath();
    for (let y = -20; y <= H + 20; y += 20) x.lineTo(W * 0.5 + Math.sin((y - T * 40) * 0.012) * W * 0.28, y);
    x.stroke();
  },
  brain(x, W, H, T, v) {
    sky(x, W, H, v.c1, v.c2);
    const cx = W / 2, cy = H * 0.33, s = 1 + 0.04 * Math.sin(T * 3);
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + T * 0.8, r = 125 + Math.sin(T * 2 + i) * 10; x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); x.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, 6, 0, TAU); x.fill(); }
    x.save(); x.translate(cx, cy); x.scale(s, s); x.fillStyle = '#FFB3E6';
    [[-40, -20, 52], [10, -38, 54], [52, -6, 48], [-52, 22, 44], [0, 18, 56], [46, 34, 40]].forEach(([a, b, r]) => { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); });
    x.strokeStyle = '#B4389A'; x.lineWidth = 7; x.lineCap = 'round';
    [[-62, -10, -20, 10], [-10, -52, 22, -20], [30, 0, 72, 10], [-42, 42, 0, 30], [10, 52, 52, 40]].forEach(([a, b, c, d]) => { x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo((a + c) / 2, b - 22, c, d); x.stroke(); });
    x.restore();
  },
  battery(x, W, H, T, v) {
    sky(x, W, H, v.c1, v.c2);
    const bw = 150, bh = 250, bx = (W - bw) / 2, by = H * 0.12, cx = W / 2, cy = by + bh / 2, bars = 1 + Math.floor((T * 2) % 5);
    x.fillStyle = 'rgba(5,20,15,0.35)'; x.beginPath(); x.roundRect(bx, by, bw, bh, 22); x.fill();
    x.lineWidth = 10; x.strokeStyle = '#FFFFFF'; x.beginPath(); x.roundRect(bx, by, bw, bh, 22); x.stroke();
    x.fillStyle = '#FFFFFF'; x.beginPath(); x.roundRect(cx - 30, by - 22, 60, 22, 6); x.fill();
    for (let i = 0; i < 5; i++) { x.fillStyle = i < bars ? '#EFFFF4' : 'rgba(255,255,255,0.15)'; x.beginPath(); x.roundRect(bx + 18, by + bh - 18 - (i + 1) * 44 + 10, bw - 36, 34, 8); x.fill(); }
    x.fillStyle = '#FFE24A'; x.strokeStyle = '#0B7A4B'; x.lineWidth = 6; x.beginPath();
    x.moveTo(cx + 12, cy - 72); x.lineTo(cx - 36, cy + 8); x.lineTo(cx - 2, cy + 8); x.lineTo(cx - 14, cy + 72); x.lineTo(cx + 36, cy - 10); x.lineTo(cx + 2, cy - 10); x.closePath(); x.stroke(); x.fill();
  },
  wood(x, W, H, T, v) {
    sky(x, W, H, v.c1, v.c2);
    for (let i = 0; i < 28; i++) { x.strokeStyle = `rgba(90,40,10,${0.18 + (i % 3) * 0.08})`; x.lineWidth = 3 + (i % 4); x.beginPath(); for (let y = 0; y <= H; y += 16) x.lineTo(i * 14 + Math.sin(y * 0.02 + i) * 6, y); x.stroke(); }
    const k = 0.5 + 0.5 * Math.sin(T * 1.6), cy = H * 0.33, gap = 44 * (1 - k), m = W / 2;
    const half = (side, col) => {
      const e = side * gap, ox = side < 0 ? 36 : W - 36;
      x.fillStyle = col; x.beginPath(); x.moveTo(ox, cy - 84); x.lineTo(m - 22 + e, cy - 84); x.lineTo(m + 22 + e, cy - 30); x.lineTo(m - 22 + e, cy + 22); x.lineTo(m + 22 + e, cy + 76); x.lineTo(ox, cy + 76); x.closePath(); x.fill();
    };
    half(-1, '#F6D7A7'); half(1, '#E8B97A');
  },
  chart(x, W, H, T, v) {
    sky(x, W, H, v.c1, v.c2);
    x.strokeStyle = 'rgba(255,255,255,0.2)'; x.lineWidth = 2;
    for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(30, H * 0.08 + i * 52); x.lineTo(W - 30, H * 0.08 + i * 52); x.stroke(); }
    const pts = [0.86, 0.72, 0.76, 0.58, 0.62, 0.42, 0.3, 0.1], n = Math.min(pts.length, 2 + Math.floor((T * 3) % (pts.length + 3)));
    const px = i => 40 + i * (W - 80) / 7, py = i => H * 0.07 + pts[i] * 270;
    x.strokeStyle = '#7CFFB2'; x.lineWidth = 10; x.lineJoin = 'round'; x.lineCap = 'round'; x.beginPath();
    for (let i = 0; i < n; i++) x.lineTo(px(i), py(i));
    x.stroke(); x.fillStyle = '#FFFFFF'; x.beginPath(); x.arc(px(n - 1), py(n - 1), 13, 0, TAU); x.fill();
  },
  bowl(x, W, H, T, v) {
    sky(x, W, H, v.c1, v.c2);
    const cx = W / 2, cy = H * 0.38;
    x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineWidth = 7; x.lineCap = 'round';
    for (let i = -1; i <= 1; i++) { x.beginPath(); for (let k = 0; k <= 12; k++) x.lineTo(cx + i * 46 + Math.sin(k * 0.7 - T * 4 + i) * 10, cy - 70 - k * 9); x.stroke(); }
    [['#FFD166', -50, -8, 26], ['#06D6A0', -10, -18, 24], ['#EF476F', 34, -10, 26], ['#FFF3B0', 68, -2, 20], ['#118AB2', -78, 2, 18]].forEach(([c, a, b, r]) => { x.fillStyle = c; x.beginPath(); x.arc(cx + a, cy + b, r, 0, TAU); x.fill(); });
    x.fillStyle = '#FFFFFF'; x.beginPath(); x.moveTo(cx - 122, cy); x.quadraticCurveTo(cx, cy + 190, cx + 122, cy); x.closePath(); x.fill();
  },
  dumbbell(x, W, H, T, v) {
    sky(x, W, H, v.c1, v.c2);
    const cx = W / 2, cy = H * 0.33 + Math.sin(T * 3) * 18;
    x.save(); x.translate(cx, cy); x.rotate(-0.35 + Math.sin(T * 3) * 0.08);
    x.fillStyle = '#1B1E3A'; x.fillRect(-112, -11, 224, 22);
    x.fillStyle = '#FFFFFF'; [[-112, 36, 116], [-82, 26, 86], [82, 26, 86], [112, 36, 116]].forEach(([p, w, h]) => { x.beginPath(); x.roundRect(p - w / 2, -h / 2, w, h, 8); x.fill(); });
    x.restore();
  },
  mic(x, W, H, T, v) {
    sky(x, W, H, v.c1, v.c2);
    const cx = W / 2, cy = H * 0.3;
    for (let i = 1; i <= 3; i++) { const r = 64 + i * 34 + ((T * 40) % 34); x.strokeStyle = `rgba(255,255,255,${0.55 - i * 0.13})`; x.lineWidth = 7; x.beginPath(); x.arc(cx, cy, r, -0.7, 0.7); x.stroke(); x.beginPath(); x.arc(cx, cy, r, Math.PI - 0.7, Math.PI + 0.7); x.stroke(); }
    x.fillStyle = '#FFFFFF'; x.beginPath(); x.roundRect(cx - 44, cy - 92, 88, 152, 44); x.fill();
    x.strokeStyle = v.c1; x.lineWidth = 6; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(cx - 30, cy - 62 + i * 18); x.lineTo(cx + 30, cy - 62 + i * 18); x.stroke(); }
    x.strokeStyle = '#FFFFFF'; x.lineWidth = 11; x.lineCap = 'round'; x.beginPath(); x.arc(cx, cy + 6, 66, 0.12 * Math.PI, 0.88 * Math.PI); x.stroke();
    x.beginPath(); x.moveTo(cx, cy + 72); x.lineTo(cx, cy + 122); x.stroke(); x.beginPath(); x.moveTo(cx - 42, cy + 124); x.lineTo(cx + 42, cy + 124); x.stroke();
  },
  city(x, W, H, T, v) {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#081133'); g.addColorStop(0.6, '#26205A'); g.addColorStop(1, '#4A2752');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,240,220,0.95)'; x.beginPath(); x.arc(W * 0.72, H * 0.14, 30, 0, TAU); x.fill();
    const off = (T * 9) % 60;
    v.towers.forEach((b, i) => {
      const bx = b.x * (W + 60) - off - 30, bw = b.w, bh = b.h * H, by = H - bh;
      x.fillStyle = i % 2 ? '#0B0F2B' : '#11163A'; x.fillRect(bx, by, bw, bh);
      for (let yy = by + 12; yy < H - 8; yy += 16) for (let xx = bx + 8; xx < bx + bw - 8; xx += 13) {
        const k = ((xx * 7 + yy * 13 + i * 31) | 0) % 9; if (k < 3) { x.fillStyle = k === 0 ? '#FFD58A' : 'rgba(255,214,140,0.55)'; x.fillRect(xx, yy, 6, 8); }
      }
    });
  },
  sunset(x, W, H, T) {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1C2A7A'); g.addColorStop(0.45, '#C9567A'); g.addColorStop(0.68, '#FFB27A'); g.addColorStop(1, '#2A1C4A');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const sy = H * 0.42 - Math.sin(T * 0.15) * 14;
    const sg = x.createRadialGradient(W / 2, sy, 10, W / 2, sy, 170); sg.addColorStop(0, 'rgba(255,240,200,1)'); sg.addColorStop(0.25, 'rgba(255,210,150,0.85)'); sg.addColorStop(1, 'rgba(255,190,140,0)');
    x.fillStyle = sg; x.fillRect(0, 0, W, H);
    [['#3A2456', 0.5, 0.06], ['#2A1A44', 0.58, 0.1], ['#160F2E', 0.68, 0.16]].forEach(([c, y0, s2], i) => {
      x.fillStyle = c; x.beginPath(); x.moveTo(0, H);
      for (let xx = 0; xx <= W; xx += 12) x.lineTo(xx, H * y0 + Math.sin(xx * 0.012 + i * 2 + T * s2) * 18 + Math.sin(xx * 0.03 + i) * 8);
      x.lineTo(W, H); x.fill();
    });
  },
  neon(x, W, H, T) {
    x.fillStyle = '#0A0B24'; x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const k = (T * 0.25 + i / 9) % 1, y = -H * 0.3 + k * H * 1.6, col = i % 2 ? '255,110,200' : '90,120,255';
      const lg = x.createLinearGradient(0, y - 60, W, y + 60); lg.addColorStop(0, `rgba(${col},0)`); lg.addColorStop(0.5, `rgba(${col},0.55)`); lg.addColorStop(1, `rgba(${col},0)`);
      x.strokeStyle = lg; x.lineWidth = 10 + (i % 3) * 8; x.beginPath(); x.moveTo(-40, y + 120); x.lineTo(W + 40, y - 120); x.stroke();
    }
    x.globalCompositeOperation = 'source-over';
  }
};
function heart(x, cx, cy, s) { x.beginPath(); x.moveTo(cx, cy + s * 0.38); x.bezierCurveTo(cx - s, cy - s * 0.2, cx - s * 0.45, cy - s * 0.95, cx, cy - s * 0.38); x.bezierCurveTo(cx + s * 0.45, cy - s * 0.95, cx + s, cy - s * 0.2, cx, cy + s * 0.38); x.fill(); }
function bubble(x, cx, cy, s) { x.beginPath(); x.roundRect(cx - s * 0.55, cy - s * 0.45, s * 1.1, s * 0.8, s * 0.25); x.moveTo(cx - s * 0.2, cy + s * 0.32); x.lineTo(cx - s * 0.42, cy + s * 0.62); x.lineTo(cx + s * 0.05, cy + s * 0.34); x.fill(); }
function arrow(x, cx, cy, s) { x.beginPath(); x.moveTo(cx + s * 0.6, cy - s * 0.05); x.lineTo(cx - s * 0.05, cy - s * 0.6); x.lineTo(cx - s * 0.05, cy - s * 0.25); x.quadraticCurveTo(cx - s * 0.65, cy - s * 0.2, cx - s * 0.6, cy + s * 0.55); x.quadraticCurveTo(cx - s * 0.35, cy + s * 0.1, cx - s * 0.05, cy + s * 0.12); x.lineTo(cx - s * 0.05, cy + s * 0.5); x.closePath(); x.fill(); }

// One short video. Before the seconds hand reaches it, it shows its thumbnail:
// the hook and a play button. When the hand passes, it plays: the words pop in
// one at a time, the progress bar runs and the heart fills.
class ShortVideo {
  constructor(i) {
    const [text, scene, c1, c2] = FEED[i];
    this.i = i; this.words = text.split(' '); this.scene = scene; this.c1 = c1; this.c2 = c2;
    const c = this.c = document.createElement('canvas'); c.width = VW; c.height = VH;
    this.x = c.getContext('2d'); this.gp = this.x.createPattern(grain, 'repeat');
    const r = rng(97 + i * 131);
    this.towers = Array.from({ length: 9 }, (_, k) => ({ x: k / 8, w: 46 + r() * 40, h: 0.28 + r() * 0.42 }));
    this.draw(0.5 + i, 0, 0);
  }
  lines(x, fs, maxW) {
    x.font = `850 ${fs}px "Mona Sans", sans-serif`;
    const out = []; let cur = '';
    for (const w of this.words) { const t = cur ? cur + ' ' + w : w; if (cur && x.measureText(t).width > maxW) { out.push(cur); cur = w; } else cur = t; }
    if (cur) out.push(cur);
    return out;
  }
  draw(t, play = 1, local = t) {
    const x = this.x, W = 360, H = 640, T = t + this.i * 1.9;
    x.setTransform(VW / W, 0, 0, VH / H, 0, 0);
    SCENE[this.scene](x, W, H, T, this);
    const v = x.createLinearGradient(0, H * 0.42, 0, H); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)'); x.fillStyle = v; x.fillRect(0, 0, W, H);
    x.save(); x.translate(-((T * 57) % 128), -((T * 29) % 128)); x.fillStyle = this.gp; x.fillRect(0, 0, W + 128, H + 128); x.restore();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const per = 0.36, n = this.words.length, cycle = n * per + 1.4;
    if (play < 0.5) {
      // the thumbnail: the whole hook, and a play button
      const fs = 58, ls = this.lines(x, fs, W - 56), y0 = H * 0.66 - (ls.length - 1) * fs * 0.52;
      ls.forEach((l, j) => { x.lineWidth = fs * 0.2; x.strokeStyle = '#05060C'; x.strokeText(l, W / 2, y0 + j * fs * 1.04); x.fillStyle = '#FFFFFF'; x.fillText(l, W / 2, y0 + j * fs * 1.04); });
      x.fillStyle = 'rgba(255,255,255,0.92)'; x.beginPath(); x.arc(W / 2, H * 0.33, 58, 0, TAU); x.fill();
      x.fillStyle = '#0B0D17'; x.beginPath(); x.moveTo(W / 2 - 18, H * 0.33 - 28); x.lineTo(W / 2 + 30, H * 0.33); x.lineTo(W / 2 - 18, H * 0.33 + 28); x.closePath(); x.fill();
    } else {
      // playing: two words at a time, the newest one in yellow
      const lt = local % cycle, k = Math.min(n - 1, Math.floor(lt / per)), st = Math.floor(k / 2) * 2, chunk = this.words.slice(st, st + 2), gap = 14;
      let fs = 66; x.font = `850 ${fs}px "Mona Sans", sans-serif`;
      let ws = chunk.map(w => x.measureText(w).width), tw = ws.reduce((a, b) => a + b, 0) + gap * (chunk.length - 1);
      if (tw > W - 40) { fs *= (W - 40) / tw; x.font = `850 ${fs}px "Mona Sans", sans-serif`; ws = chunk.map(w => x.measureText(w).width); tw = ws.reduce((a, b) => a + b, 0) + gap * (chunk.length - 1); }
      let cx = (W - tw) / 2; const cy = H * 0.64;
      x.globalAlpha = lt > n * per + 0.9 ? clamp(1 - (lt - n * per - 0.9) / 0.4) : 1;
      chunk.forEach((w, j) => {
        const wi = st + j;
        if (wi <= k) {
          const on = wi === k && lt < n * per, age = lt - wi * per, pop = on ? 1 + 0.22 * Math.max(0, 1 - age / 0.13) : 1;
          x.save(); x.translate(cx + ws[j] / 2, cy); x.scale(pop, pop);
          x.lineWidth = fs * 0.22; x.strokeStyle = '#05060C'; x.strokeText(w, 0, 0);
          x.fillStyle = on ? '#FFE24A' : '#FFFFFF'; x.fillText(w, 0, 0); x.restore();
        }
        cx += ws[j] + gap;
      });
      x.globalAlpha = 1;
    }
    // the feed's buttons, the account name and the progress bar
    const liked = play >= 0.5;
    x.fillStyle = liked ? '#FF4FA8' : 'rgba(255,255,255,0.95)'; heart(x, W - 38, H * 0.6, 32);
    x.fillStyle = 'rgba(255,255,255,0.95)'; bubble(x, W - 38, H * 0.6 + 72, 30); arrow(x, W - 38, H * 0.6 + 140, 30);
    x.font = '650 20px "Mona Sans", sans-serif'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = '#FFFFFF';
    x.fillText('@clockworkcontentco', 20, H - 34);
    x.fillStyle = 'rgba(255,255,255,0.3)'; x.fillRect(0, H - 9, W, 9);
    x.fillStyle = '#FF8AD1'; x.fillRect(0, H - 9, W * (liked ? clamp((local % cycle) / cycle) : 0), 9);
    x.setTransform(1, 0, 0, 1, 0, 0);
  }
}
const VID = FEED.map((_, i) => new ShortVideo(i));

// ---------- renderer, bloom and the room ----------
let THREE, RoomEnvironment, MeshSurfaceSampler, EffectComposer, RenderPass, UnrealBloomPass, OutputPass;
try {
  const m = await libs;
  THREE = m[0];
  ({ RoomEnvironment } = m[1]); ({ MeshSurfaceSampler } = m[2]); ({ EffectComposer } = m[3]);
  ({ RenderPass } = m[4]); ({ UnrealBloomPass } = m[5]); ({ OutputPass } = m[6]);
} catch (e) { stillHero(); return; } // the 3D code did not download: keep the still picture
if (wantsStill()) { stillHero(); return; }
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !TESTGL }); } catch (e) { stillHero(); return; }
if (wantsStill()) { stillHero(); renderer.dispose(); return; }
let PR = Math.min(devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(PR);
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.04).texture;
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 200);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * PR, innerHeight * PR, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.4, 1.2);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// the backdrop: a deep blue glow behind the watch
const bgC = document.createElement('canvas'); bgC.width = 640; bgC.height = 400;
const bgTex = new THREE.CanvasTexture(bgC); bgTex.colorSpace = THREE.SRGBColorSpace; scene.background = bgTex;
// the canvas keeps one size (a texture's size cannot change once it is on the GPU), so the
// glow is drawn as an ellipse that the stretch to the screen turns back into a circle
function paintBg(fx, fy, w, h) {
  const x = bgC.getContext('2d'), W = bgC.width, H = bgC.height;
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#03061A'; x.fillRect(0, 0, W, H);
  const R = Math.max(w * (w > h ? 0.62 : 0.8), h * 0.42), rx = R * W / w, ry = R * H / h, cx = W * fx, cy = H * fy;
  x.setTransform(rx, 0, 0, ry, cx, cy);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, '#1A2AA0'); g.addColorStop(0.35, '#0D1660'); g.addColorStop(1, 'rgba(3,6,26,0)');
  x.fillStyle = g; x.fillRect(-cx / rx, -cy / ry, W / rx, H / ry);
  x.setTransform(1, 0, 0, 1, 0, 0); bgTex.needsUpdate = true;
}
const softC = document.createElement('canvas'); softC.width = softC.height = 128;
{ const x = softC.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
const softTex = new THREE.CanvasTexture(softC); softTex.colorSpace = THREE.SRGBColorSpace;
{ // far stars for depth
  const r = rng(7), n = 1400, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([(r() - 0.5) * 90, (r() - 0.5) * 54, -24 - r() * 50], i * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 0.16, map: softTex, color: 0x8C9DFF, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })));
}
const key = new THREE.DirectionalLight(0xFFFFFF, 2.6); key.position.set(-3, 5, 6); scene.add(key);
const pinkL = new THREE.PointLight(0xFF8AD1, 18, 0, 2); pinkL.position.set(4.2, -1.2, 3); scene.add(pinkL);
const blueL = new THREE.PointLight(0x6E83FF, 18, 0, 2); blueL.position.set(-3.5, -2.5, 2.5); scene.add(blueL);

// all six videos share one atlas texture: three across, two down
const ALL = FEED.map((_, i) => i), VS = FEED.map(() => ({ play: 0, local: 0 }));
const atlas = document.createElement('canvas'); atlas.width = VW * 4; atlas.height = VH * 3;
const actx = atlas.getContext('2d');
const atlasTex = new THREE.CanvasTexture(atlas); atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.generateMipmaps = false; atlasTex.minFilter = THREE.LinearFilter;
function paintVideos(t, list) { list.forEach(i => { VID[i].draw(t, VS[i].play, VS[i].local); actx.drawImage(VID[i].c, (i % 4) * VW, Math.floor(i / 4) * VH); }); atlasTex.needsUpdate = true; }
// each tick repaints the videos that are playing (or have just stopped) and one other in turn,
// so the thumbnails still move a little but most of the drawing is skipped
let nextThumb = 0; const wasPlaying = FEED.map(() => false);
function paintTick(t) {
  const list = [];
  for (let i = 0; i < VID.length; i++) { const p = VS[i].play > 0.5; if (p || wasPlaying[i]) list.push(i); wasPlaying[i] = p; }
  for (let n = 0; n < VID.length; n++) { const i = (nextThumb + n) % VID.length; if (!list.includes(i)) { list.push(i); nextThumb = i + 1; break; } }
  paintVideos(t, list);
}
paintVideos(0.5, ALL);

// ---------- the dissolve: one front sweeps across the watch ----------
// Where the front has passed, the steel is solid. Ahead of it, the watch is particles.
const NOISE = `
float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float dNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dHash(i), dHash(i + vec3(1, 0, 0)), f.x), mix(dHash(i + vec3(0, 1, 0)), dHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(dHash(i + vec3(0, 0, 1)), dHash(i + vec3(1, 0, 1)), f.x), mix(dHash(i + vec3(0, 1, 1)), dHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float dSweep(vec3 p) { return dot(p, vec3(0.62, 0.62, 0.12)) * 0.19 + 0.5 + (dNoise(p * 2.6) + 0.5 * dNoise(p * 5.3) - 0.75) * 0.3; }
`;
const DIS = { uFront: { value: -0.15 }, uWatchInv: { value: new THREE.Matrix4() } };
// the video screens on the dial have their own front: they stay in view from the start
const DIS_M = { uFront: { value: 1.15 }, uWatchInv: DIS.uWatchInv };
function dissolve(mat, U = DIS) {
  if (mat.userData.dis) return mat; mat.userData.dis = true;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uFront = U.uFront; sh.uniforms.uWatchInv = U.uWatchInv;
    sh.vertexShader = 'uniform mat4 uWatchInv;\nvarying vec3 vDw;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tvDw = (uWatchInv * modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform float uFront;\nvarying vec3 vDw;\n' + NOISE + sh.fragmentShader
      .replace('void main() {', 'void main() {\n\tfloat dd = dSweep(vDw);\n\tif (dd > uFront) discard;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n\tgl_FragColor.rgb = min(gl_FragColor.rgb, vec3(1.55));\n\tfloat de = 1.0 - smoothstep(0.0, 0.018, uFront - dd);\n\tgl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.66, 0.92) * 3.2, de);\n\tgl_FragColor.a = max(gl_FragColor.a, de);');
  };
  mat.customProgramCacheKey = () => 'dissolve';
  return mat;
}

// ---------- the watch ----------
function rrShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
function flatRR(w, h, r, cell = -1) {
  const g = new THREE.ShapeGeometry(rrShape(w, h, r), 10), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) + w / 2) / w, v = (p.getY(i) + h / 2) / h;
    if (cell < 0) uv.setXY(i, u, v); else uv.setXY(i, ((cell % 4) + u) / 4, (2 - Math.floor(cell / 4) + v) / 3);
  }
  return g;
}
function gearShape(n, R, depth = 0.05, hole = 0.05, spokes = 0, saw = false) {
  const s = new THREE.Shape(), ro = R + depth * 0.5, ri = R - depth * 0.6, st = TAU / n;
  for (let k = 0; k < n; k++) {
    const a = k * st;
    const pts = saw ? [[ri, a], [ro, a + st * 0.12], [ri * 0.97, a + st * 0.62]] : [[ri, a], [ri, a + st * 0.18], [ro, a + st * 0.32], [ro, a + st * 0.58], [ri, a + st * 0.72]];
    pts.forEach(([r, q], j) => (k === 0 && j === 0 ? s.moveTo(Math.cos(q) * r, Math.sin(q) * r) : s.lineTo(Math.cos(q) * r, Math.sin(q) * r)));
  }
  s.closePath();
  const h = new THREE.Path(); h.absarc(0, 0, hole, 0, TAU, true); s.holes.push(h);
  if (spokes) {
    const r0 = hole + 0.06, r1 = ri - 0.07;
    for (let k = 0; k < spokes; k++) {
      const a0 = k / spokes * TAU + 0.18, a1 = (k + 1) / spokes * TAU - 0.18, w = new THREE.Path();
      w.absarc(0, 0, r1, a0, a1, false); w.lineTo(Math.cos(a1) * r0, Math.sin(a1) * r0); w.absarc(0, 0, r0, a1, a0, true); w.closePath(); s.holes.push(w);
    }
  }
  return s;
}
const extrude = (shape, d, b = 0.006) => new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 28 });

const W = new THREE.Group(); scene.add(W);
const SRC = []; // the surfaces the particle watch is sampled from
const steel = new THREE.MeshStandardMaterial({ color: 0xE9ECF3, metalness: 1, roughness: 0.2 });
const steel2 = new THREE.MeshStandardMaterial({ color: 0xC5CBD9, metalness: 1, roughness: 0.34 });
const caseMat = new THREE.MeshStandardMaterial({ color: 0xF2F4F8, metalness: 1, roughness: 0.12 });
const plate = new THREE.MeshPhysicalMaterial({ color: 0x1D30C6, metalness: 0.85, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.35 });
const jewel = new THREE.MeshPhysicalMaterial({ color: 0xFF4FA8, metalness: 0, roughness: 0.06, clearcoat: 1, emissive: 0x6A0034, emissiveIntensity: 0.7 });
const screwMat = new THREE.MeshStandardMaterial({ color: 0x2A47FF, metalness: 1, roughness: 0.25 });
const STEEL_C = [0.72, 0.82, 1.15];

const ring = new THREE.Shape(); ring.absarc(0, 0, 1.9, 0, TAU, false); { const h = new THREE.Path(); h.absarc(0, 0, 1.62, 0, TAU, true); ring.holes.push(h); }
const caseM = new THREE.Mesh(extrude(ring, 0.24, 0.035), caseMat); caseM.position.z = -0.05; W.add(caseM); SRC.push({ mesh: caseM, w: 1, col: STEEL_C });
const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 32), steel); crown.rotation.z = Math.PI / 2; crown.position.set(2.02, 0, 0.07); W.add(crown); SRC.push({ mesh: crown, w: 1.4, col: STEEL_C });
const base = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.06, 96), plate); base.rotation.x = Math.PI / 2; base.position.z = -0.02; W.add(base);

// the gear train, solved so the teeth mesh
const m = 0.028, spec = [
  { n: 44, at: null, dir: 0, z: 0.05, ex: 0.45, sp: 5, mat: steel },
  { n: 32, at: 0, dir: 150, z: 0.03, ex: 0.22, sp: 6, mat: steel2 },
  { n: 28, at: 0, dir: 35, z: 0.11, ex: 0.72, sp: 4, mat: steel },
  { n: 22, at: 2, dir: -72, z: 0.08, ex: 0.6, sp: 4, mat: steel2 }
];
const gears = [];
spec.forEach(g => {
  g.R = g.n * m / 2; g.pitch = TAU / g.n;
  if (g.at === null) { g.pos = new THREE.Vector2(0, 0); g.a0 = 0; g.ratio = 1; }
  else {
    const P = spec[g.at], d = g.dir * Math.PI / 180;
    g.pos = new THREE.Vector2(P.pos.x + Math.cos(d) * (P.R + g.R), P.pos.y + Math.sin(d) * (P.R + g.R));
    const fP = ((((d - P.a0) / P.pitch - 0.45) % 1) + 1) % 1, fK = 0.5 - fP;
    g.a0 = d + Math.PI - (fK + 0.45) * g.pitch; g.ratio = -P.ratio * P.n / g.n;
  }
  const holder = new THREE.Group(); holder.position.set(g.pos.x, g.pos.y, g.z); W.add(holder);
  holder.add(new THREE.Mesh(extrude(gearShape(g.n, g.R, 0.05, 0.045, g.sp), 0.04), g.mat));
  const j = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 24), jewel); j.rotation.x = Math.PI / 2; j.position.z = 0.06; holder.add(j);
  gears.push({ ...g, holder });
});
const G3 = gears[3];
const esc = new THREE.Group(); esc.position.set(G3.pos.x - 0.3, G3.pos.y - 0.6, 0.07); W.add(esc);
esc.add(new THREE.Mesh(extrude(gearShape(15, 0.22, 0.06, 0.035, 3, true), 0.035), steel));
{ const ej = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 24), jewel); ej.rotation.x = Math.PI / 2; ej.position.z = 0.05; esc.add(ej); }
const bal = new THREE.Group(); bal.position.set(-0.6, -0.95, 0.1); W.add(bal);
{
  const bs = new THREE.Shape(); bs.absarc(0, 0, 0.44, 0, TAU, false); const bh = new THREE.Path(); bh.absarc(0, 0, 0.39, 0, TAU, true); bs.holes.push(bh);
  bal.add(new THREE.Mesh(extrude(bs, 0.05), steel));
  for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.03), steel); s.position.set(Math.cos(k * TAU / 3) * 0.2, Math.sin(k * TAU / 3) * 0.2, 0.025); s.rotation.z = k * TAU / 3; bal.add(s); }
  const hs = []; for (let k = 0; k < 220; k++) { const q = k * 0.16, r = 0.05 + k * 0.0012; hs.push(new THREE.Vector3(Math.cos(q) * r, Math.sin(q) * r, 0.07)); }
  bal.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(hs), new THREE.LineBasicMaterial({ color: 0xDDE3F2 })));
  const bj = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 24), jewel); bj.rotation.x = Math.PI / 2; bj.position.z = 0.09; bal.add(bj);
}
[[1.3, 0.55], [-1.25, -0.4], [0.15, -1.38], [-0.3, 1.32]].forEach(([a, b]) => { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 24), screwMat); s.rotation.x = Math.PI / 2; s.position.set(a, b, 0.03); W.add(s); });

// the dial: twelve playing videos stand in for the hour markers
const D = new THREE.Group(); D.position.z = 0.32; W.add(D);
const dialMat = new THREE.MeshPhysicalMaterial({ color: 0x0F1E8C, metalness: 0.25, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1, transparent: true });
const dialM = new THREE.Mesh(new THREE.CircleGeometry(1.6, 128), dialMat); D.add(dialM); SRC.push({ mesh: dialM, w: 0.2, col: [0.05, 0.1, 0.75] });
const tickGeo = new THREE.BoxGeometry(0.012, 0.06, 0.01), tickMat = new THREE.MeshBasicMaterial({ color: 0xDFE4F5 });
for (let k = 0; k < 60; k++) {
  if (k % 5 === 0) continue;
  const t = new THREE.Mesh(tickGeo, tickMat), a = k / 60 * TAU; t.position.set(Math.sin(a) * 1.5, Math.cos(a) * 1.5, 0.01); t.rotation.z = -a; D.add(t);
  SRC.push({ mesh: t, w: 40, col: [1.3, 1.35, 1.55] });
}
const frameGeo = flatRR(0.404, 0.7, 0.052), frameMat = dissolve(new THREE.MeshBasicMaterial({ color: 0xF4F6FC }), DIS_M);
const markers = [];
for (let k = 0; k < 12; k++) {
  const a = k / 12 * TAU, g = new THREE.Group(); g.position.set(Math.sin(a) * 1.45, Math.cos(a) * 1.45, 0.012); D.add(g);
  const mat = dissolve(new THREE.MeshBasicMaterial({ map: atlasTex }), DIS_M);
  const fr = new THREE.Mesh(frameGeo, frameMat); g.add(fr);
  const sc = new THREE.Mesh(flatRR(0.38, 0.676, 0.04, k), mat); sc.position.z = 0.002; g.add(sc);
  SRC.push({ mesh: fr, w: 1.3, col: [1.1, 1.15, 1.3], keep: v => Math.abs(v.x) > 0.19 || Math.abs(v.y) > 0.338 });
  SRC.push({ mesh: sc, w: 14, col: [1, 1, 1], vid: true });
  markers.push({ g, mat, since: -1 });
}
const handShape = (len, w, tail) => { const h = new THREE.Shape(); h.moveTo(-w / 2, -tail); h.lineTo(w / 2, -tail); h.lineTo(w * 0.28, len); h.lineTo(0, len + w * 0.6); h.lineTo(-w * 0.28, len); h.closePath(); return h; };
const hHour = new THREE.Mesh(extrude(handShape(0.68, 0.085, 0.12), 0.012, 0.004), steel); hHour.position.z = 0.05; D.add(hHour);
const hMin = new THREE.Mesh(extrude(handShape(1.08, 0.06, 0.14), 0.012, 0.004), steel); hMin.position.z = 0.07; D.add(hMin);
const hSec = new THREE.Mesh(extrude(handShape(1.26, 0.018, 0.28), 0.008, 0.002), new THREE.MeshStandardMaterial({ color: 0xFF8AD1, metalness: 0.4, roughness: 0.3, emissive: 0x6A2450 })); hSec.position.z = 0.09; D.add(hSec);
SRC.push({ mesh: hHour, w: 8, col: [1.5, 1.55, 1.75], part: 1 }, { mesh: hMin, w: 8, col: [1.5, 1.55, 1.75], part: 2 }, { mesh: hSec, w: 14, col: [2.0, 0.62, 1.35], part: 3 });
const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 32), steel); cap.rotation.x = Math.PI / 2; cap.position.z = 0.1; D.add(cap); SRC.push({ mesh: cap, w: 3, col: STEEL_C });
const glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: softTex, color: 0x2D47FF, transparent: true, opacity: 0.5, depthWrite: false }));
glow.position.z = -0.6; W.add(glow);
W.traverse(o => { if (o.material && o !== glow) dissolve(o.material); });
// hearts that float up from each video as it plays
const heartC = document.createElement('canvas'); heartC.width = heartC.height = 128;
{ const x = heartC.getContext('2d'); x.fillStyle = '#FFFFFF'; heart(x, 64, 72, 56); }
const heartTex = new THREE.CanvasTexture(heartC); heartTex.colorSpace = THREE.SRGBColorSpace;
const hearts = Array.from({ length: 10 }, () => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, color: new THREE.Color(2.6, 0.75, 1.7), transparent: true, opacity: 0, depthWrite: false }));
  s.visible = false; D.add(s); return { s, k: 0, t0: -9 };
});
let heartNext = 0;

await new Promise(r => setTimeout(r, 0)); // let the page breathe between build steps
// ---------- the particle watch ----------
// Sampled from the watch's own surfaces, so the grains sit exactly where the steel appears.
const COLS = 144, ROWS = 256, N = COLS * ROWS;
scene.updateMatrixWorld(true);
function meshArea(mesh) {
  const g = mesh.geometry, pos = g.attributes.position, idx = g.index, M = mesh.matrixWorld, n = idx ? idx.count : pos.count;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let s = 0;
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(M); b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(M); c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(M);
    s += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return s;
}
const A = { pos: new Float32Array(N * 3), nrm: new Float32Array(N * 3), col: new Float32Array(N * 3), vid: new Float32Array(N * 3), part: new Float32Array(N), rand: new Float32Array(N * 4), grid: new Float32Array(N * 2), dust: new Float32Array(N * 3) };
{
  const tot = SRC.reduce((s, e) => s + (e.area = meshArea(e.mesh) * e.w), 0);
  let given = 0; SRC.forEach(e => { e.n = Math.floor(N * e.area / tot); given += e.n; }); SRC[0].n += N - given;
  const v = new THREE.Vector3(), nn = new THREE.Vector3(), uv = new THREE.Vector2(), nm = new THREE.Matrix3(); let o = 0;
  for (const e of SRC) {
    const s = new MeshSurfaceSampler(e.mesh).build(); nm.getNormalMatrix(e.mesh.matrixWorld);
    for (let k = 0, guard = 0; k < e.n && guard < e.n * 40; guard++) {
      s.sample(v, nn, undefined, uv);
      if (e.keep && !e.keep(v)) continue;
      v.applyMatrix4(e.mesh.matrixWorld); nn.applyMatrix3(nm).normalize();
      A.pos.set([v.x, v.y, v.z], o * 3); A.nrm.set([nn.x, nn.y, nn.z], o * 3); A.col.set(e.col, o * 3);
      A.vid.set(e.vid ? [1, uv.x, uv.y] : [0, 0, 0], o * 3); A.part[o] = e.part || 0; o++; k++;
    }
  }
  for (const r = rng(3); o < N; o++) { const j = Math.floor(r() * o); ['pos', 'nrm', 'col', 'vid'].forEach(key => A[key].copyWithin(o * 3, j * 3, j * 3 + 3)); A.part[o] = A.part[j]; }
  const r = rng(11), cells = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  for (let i = 0; i < N; i++) {
    A.rand.set([r(), r(), r(), r()], i * 4);
    const c = cells[i]; A.grid.set([((c % COLS) + 0.5) / COLS - 0.5, (Math.floor(c / COLS) + 0.5) / ROWS - 0.5], i * 2);
    const rad = 2.4 + 6.8 * Math.sqrt(r()), th = rad * 0.42 + Math.floor(r() * 3) * TAU / 3 + (r() - 0.5) * 0.9;
    A.dust.set([Math.cos(th) * rad, Math.sin(th) * rad * 0.62, (r() - 0.5) * 1.6 - 0.8], i * 3);
  }
}
const PU = {
  uTime: { value: 0 }, uIdle: { value: 1 }, uProj: { value: 1000 }, uGather: { value: 0 }, uFront: DIS.uFront, uWind: { value: 0 }, uMorph: { value: 0 },
  uScreenH: { value: 4.3 }, uScreenC: { value: new THREE.Vector3() }, uTilt: { value: new THREE.Vector2() }, uVidScreen: { value: SCREEN_VID }, uHands: { value: new THREE.Vector3() },
  uWatchM: { value: new THREE.Matrix4() }, uAtlas: { value: atlasTex }, uDust: { value: 0 }
};
const pg = new THREE.BufferGeometry();
pg.setAttribute('position', new THREE.BufferAttribute(A.pos, 3)); pg.setAttribute('aNorm', new THREE.BufferAttribute(A.nrm, 3));
pg.setAttribute('aCol', new THREE.BufferAttribute(A.col, 3)); pg.setAttribute('aVid', new THREE.BufferAttribute(A.vid, 3));
pg.setAttribute('aPart', new THREE.BufferAttribute(A.part, 1)); pg.setAttribute('aRand', new THREE.BufferAttribute(A.rand, 4));
pg.setAttribute('aGrid', new THREE.BufferAttribute(A.grid, 2)); pg.setAttribute('aDust', new THREE.BufferAttribute(A.dust, 3));
const grains = new THREE.Points(pg, new THREE.ShaderMaterial({
  uniforms: PU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `
uniform float uTime, uIdle, uProj, uGather, uFront, uWind, uMorph, uScreenH, uVidScreen, uDust;
uniform vec3 uScreenC, uHands;
uniform vec2 uTilt;
uniform mat4 uWatchM;
uniform sampler2D uAtlas;
attribute vec3 aNorm, aCol, aVid, aDust;
attribute vec4 aRand;
attribute vec2 aGrid;
attribute float aPart;
varying vec3 vCol; varying float vA, vSq;
${NOISE}
vec2 cellUV(float i, vec2 uv) { float c = mod(i, 4.0), r = floor(i / 4.0 + 0.001); return vec2((c + uv.x) / 4.0, (2.0 - r + uv.y) / 3.0); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main() {
  vec3 w = position, n = aNorm;
  if (aPart > 0.5) { mat2 R = rot(aPart < 1.5 ? uHands.x : (aPart < 2.5 ? uHands.y : uHands.z)); w.xy = R * w.xy; n.xy = R * n.xy; }
  float dd = dSweep(w);
  vec3 ww = (uWatchM * vec4(w, 1.0)).xyz, nw = normalize(mat3(uWatchM) * n), c0 = (uWatchM * vec4(0.0, 0.0, 0.0, 1.0)).xyz;

  // the intro: a slow galaxy of dust spirals in and becomes the watch
  float g = clamp(uGather * 1.45 - aRand.x * 0.45, 0.0, 1.0); g = g * g * (3.0 - 2.0 * g);
  vec3 d = aDust; d.xy = rot(uTime * (0.05 + 0.05 * aRand.y) * uIdle) * d.xy;
  vec3 dw = (uWatchM * vec4(d, 1.0)).xyz, path = ww - dw;
  vec3 pos = mix(dw, ww, g) + vec3(-path.y, path.x, 0.0) * 0.38 * sin(g * 3.14159);
  pos += nw * (dNoise(w * 3.0 + uTime * 0.6) - 0.5) * 0.035 * uIdle * g;

  // the front: grains vanish where the steel is solid and spark right at the edge
  float ah = dd - uFront, vis = smoothstep(-0.004, 0.02, ah), sp = exp(-ah * ah / 0.0007) * step(0.0, ah);
  pos += nw * sp * (0.05 + 0.3 * aRand.z);

  // the wind: once the steel breaks up, the grains spin away around the watch
  float rel = clamp(ah * 2.2, 0.0, 1.0) * uWind;
  vec3 r0 = pos - c0; r0.xy = rot(rel * rel * (2.2 + 2.4 * aRand.w)) * r0.xy;
  pos = c0 + r0 * (1.0 + rel * (0.1 + 0.45 * aRand.y)) + vec3(0.0, 0.0, rel * (0.1 + 0.6 * aRand.z));
  pos += (vec3(dNoise(pos * 0.6 + uTime * 0.15), dNoise(pos * 0.6 + 7.1), dNoise(pos * 0.6 + 3.7 - uTime * 0.15)) - 0.5) * rel * 1.1;

  // the screen: every grain finds its own pixel of the video
  float mo = clamp(uMorph * 1.9 - (1.0 - dd) * 0.55 - aRand.x * 0.25, 0.0, 1.0); mo = mo * mo * (3.0 - 2.0 * mo);
  vec3 off = vec3(aGrid.x * uScreenH * 0.5625, aGrid.y * uScreenH, 0.0);
  off.xz = rot(uTilt.x) * off.xz; off.yz = rot(uTilt.y) * off.yz;
  vec3 cell = uScreenC + off;
  pos = mix(pos, cell, mo) + vec3(0.0, 0.0, sin(mo * 3.14159) * (0.8 + 1.6 * aRand.z));

  vec3 base = aVid.x > 0.5 ? texture2D(uAtlas, aVid.yz).rgb * 2.4 + 0.02 : aCol;
  vec3 hot = mix(vec3(1.0, 0.42, 0.78), vec3(0.45, 0.6, 1.0), aRand.y) * 1.5;
  vec3 col = mix(hot, base, g);
  col = mix(col, vec3(1.0, 0.8, 0.96) * 3.0, sp);
  col = mix(col, hot, rel * 0.6);
  col = mix(col, texture2D(uAtlas, cellUV(uVidScreen, aGrid + 0.5)).rgb * 1.6 + 0.006, mo);

  // round the screen's corners
  vec2 q = abs(aGrid) * vec2(0.5625, 1.0) - vec2(0.5625 * 0.5 - 0.05, 0.5 - 0.05);
  float corner = step(length(max(q, 0.0)), 0.05);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float ws = mix(0.034 + 0.03 * aRand.y, 0.011 + 0.012 * aRand.y, g) * (1.0 + sp * 1.2 + rel * 0.3);
  ws = mix(ws, uScreenH / 256.0 * 1.22, mo);
  gl_PointSize = max(1.5, ws * uProj / -mv.z);
  vA = vis * mix(0.85, 1.0, mo) * mix(1.0, corner, mo) * uDust;
  vCol = col; vSq = mo;
}`,
  fragmentShader: `
varying vec3 vCol; varying float vA, vSq;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = mix(length(q), max(abs(q.x), abs(q.y)), vSq * 0.65), a = smoothstep(0.5, 0.12, d) * vA;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol, a);
}`
}));
grains.frustumCulled = false; grains.renderOrder = 10; scene.add(grains);

await new Promise(r => setTimeout(r, 0));
// ---------- the crisp watch: clean lines of light for the opening ----------
// Every point sits on an exact ring, tick, marker or hand, so the watch reads sharp.
// Parts: 0 fixed, 1 hour hand, 2 minute hand, 3 seconds hand, 4 bezel, 5 seconds trail, 6 rim, 7 minute ticks.
const CR = { pos: [], col: [], vid: [], part: [], ang: [], size: [], trail: [] };
const crPush = (x, y, z, c, part = 0, size = 1, vid = null, trail = 0) => {
  CR.pos.push(x, y, z); CR.col.push(c[0], c[1], c[2]); CR.vid.push(...(vid || [0, 0, 0])); CR.part.push(part);
  CR.ang.push(Math.atan2(y, x)); CR.size.push(size); CR.trail.push(trail);
};
const crRing = (r, z, c, part, step = 0.012, size = 1) => { const n = Math.round(TAU * r / step); for (let i = 0; i < n; i++) { const a = i / n * TAU; crPush(Math.cos(a) * r, Math.sin(a) * r, z, c, part, size); } };
const C_WHITE = [1.6, 1.65, 2.0], C_PALE = [1.0, 1.08, 1.5], C_SIDE = [0.5, 0.58, 1.05], C_BACK = [0.34, 0.4, 0.86], C_PINK = [2.4, 0.64, 1.6];
crRing(1.935, 0.225, C_PALE, 6, 0.012, 1.2);  // the case's outer edge, front
crRing(1.95, 0.13, C_SIDE, 6, 0.016);        // the case's side
crRing(1.95, 0.04, C_SIDE, 6, 0.016);
crRing(1.935, -0.05, C_BACK, 6, 0.014);      // the case's outer edge, back
crRing(1.62, 0.225, C_WHITE, 8, 0.012, 1.15); // the bezel's inner edge
crRing(1.6, 0.322, [0.2, 0.28, 0.85], 0, 0.016); // the dial's edge
for (let k = 0; k < 60; k++) {               // the bezel: 60 dashes that turn slowly
  const a = k / 60 * TAU, major = k % 5 === 0, r0 = major ? 1.67 : 1.715, r1 = major ? 1.865 : 1.81;
  for (let r = r0; r <= r1 + 1e-6; r += 0.0125) crPush(Math.cos(a) * r, Math.sin(a) * r, 0.232, major ? C_WHITE : C_PALE, 4, major ? 1.25 : 1);
}
for (let k = 0; k < 60; k++) {               // minute ticks, lit up as the seconds hand passes
  if (k % 5 === 0) continue;
  const a = k / 60 * TAU;
  for (let r = 1.47; r <= 1.531; r += 0.015) crPush(Math.sin(a) * r, Math.cos(a) * r, 0.33, C_PALE, 7, 1.15);
}
const handDots = (len, w, tail, part, z) => {
  const poly = [[-w / 2, -tail], [w / 2, -tail], [w * 0.28, len], [0, len + w * 0.6], [-w * 0.28, len]];
  const inside = (x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  for (let y = -tail; y <= len + w * 0.6; y += 0.012) for (let x = -w / 2; x <= w / 2 + 1e-6; x += 0.012) if (inside(x, y)) crPush(x, y, z, [1.55, 1.6, 1.85], part, 1.1);
};
handDots(0.68, 0.085, 0.12, 1, 0.37);
handDots(1.08, 0.06, 0.14, 2, 0.39);
for (let y = -0.28; y <= 1.26; y += 0.01) crPush(0, y, 0.41, C_PINK, 3, 1.05);
for (let s = 0; s < 40; s++) for (let r = 0.98; r <= 1.245; r += 0.022) crPush(0, r, 0.4, [1.6, 0.48, 1.2], 5, 0.95, null, s / 40);
crRing(0.07, 0.42, C_PINK, 0, 0.011, 1.15); crPush(0, 0, 0.43, C_PINK, 0, 2.4);
for (let x = 1.93; x <= 2.115; x += 0.046) for (let i = 0; i < 56; i++) { const a = i / 56 * TAU; crPush(x, Math.cos(a) * 0.13, 0.07 + Math.sin(a) * 0.13, C_PALE, 0, 0.9); }
const CN = CR.part.length;
const crRand = new Float32Array(CN * 4), crDust = new Float32Array(CN * 3);
{
  const r = rng(29);
  for (let i = 0; i < CN; i++) {
    crRand.set([r(), r(), r(), r()], i * 4);
    const rad = 2.4 + 6.8 * Math.sqrt(r()), th = rad * 0.42 + Math.floor(r() * 3) * TAU / 3 + (r() - 0.5) * 0.9;
    crDust.set([Math.cos(th) * rad, Math.sin(th) * rad * 0.62, (r() - 0.5) * 1.6 - 0.8], i * 3);
  }
}
const CU = {
  uTime: PU.uTime, uIdle: PU.uIdle, uProj: PU.uProj, uGather: PU.uGather, uFront: DIS.uFront, uHands: PU.uHands, uWatchM: PU.uWatchM, uAtlas: PU.uAtlas,
  uBezel: { value: 0 }, uChase: { value: 0 }, uChase2: { value: 0 }, uShow: { value: 1 }
};
const cg = new THREE.BufferGeometry();
cg.setAttribute('position', new THREE.Float32BufferAttribute(CR.pos, 3)); cg.setAttribute('aCol', new THREE.Float32BufferAttribute(CR.col, 3));
cg.setAttribute('aVid', new THREE.Float32BufferAttribute(CR.vid, 3)); cg.setAttribute('aPart', new THREE.Float32BufferAttribute(CR.part, 1));
cg.setAttribute('aAng', new THREE.Float32BufferAttribute(CR.ang, 1)); cg.setAttribute('aSize', new THREE.Float32BufferAttribute(CR.size, 1));
cg.setAttribute('aTrail', new THREE.Float32BufferAttribute(CR.trail, 1)); cg.setAttribute('aRand', new THREE.BufferAttribute(crRand, 4)); cg.setAttribute('aDust', new THREE.BufferAttribute(crDust, 3));
const crisp = new THREE.Points(cg, new THREE.ShaderMaterial({
  uniforms: CU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `
uniform float uTime, uIdle, uProj, uGather, uFront, uBezel, uChase, uShow, uChase2;
uniform vec3 uHands;
uniform mat4 uWatchM;
uniform sampler2D uAtlas;
attribute vec3 aCol, aVid, aDust;
attribute vec4 aRand;
attribute float aPart, aAng, aSize, aTrail;
varying vec3 vCol; varying float vA;
${NOISE}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main() {
  vec3 w = position; float ang = aAng, turn = 0.0;
  if (aPart > 0.5 && aPart < 3.5) turn = aPart < 1.5 ? uHands.x : (aPart < 2.5 ? uHands.y : uHands.z);
  else if (aPart > 3.5 && aPart < 4.5) turn = uBezel;
  else if (aPart > 4.5 && aPart < 5.5) turn = uHands.z + aTrail * 0.75;
  w.xy = rot(turn) * w.xy; ang += turn;
  float dd = dSweep(w);
  vec3 ww = (uWatchM * vec4(w, 1.0)).xyz;

  // the opening: a slow galaxy of dust spirals in and becomes the watch
  float g = clamp(uGather * 1.45 - aRand.x * 0.45, 0.0, 1.0); g = g * g * (3.0 - 2.0 * g);
  vec3 d = aDust; d.xy = rot(uTime * (0.05 + 0.05 * aRand.y) * uIdle) * d.xy;
  vec3 dw = (uWatchM * vec4(d, 1.0)).xyz, path = ww - dw;
  vec3 pos = mix(dw, ww, g) + vec3(-path.y, path.x, 0.0) * 0.38 * sin(g * 3.14159);

  // the front: points vanish where the steel is solid and flare right at the edge
  float ah = dd - uFront, vis = smoothstep(-0.004, 0.02, ah), sp = exp(-ah * ah / 0.0007) * step(0.0, ah);

  vec3 base = aVid.x > 0.5 ? texture2D(uAtlas, aVid.yz).rgb * 2.2 + 0.04 : aCol;
  // a light runs round the rim; ticks glow just after the seconds hand passes them
  float behindChase = mod(ang - uChase, 6.28318), behindHand = mod(ang - (1.5708 + uHands.z), 6.28318);
  float chase = step(5.5, aPart) * step(aPart, 6.5) * exp(-behindChase * 2.6) * uIdle * 3.2
             + step(7.5, aPart) * exp(-mod(uChase2 - ang, 6.28318) * 2.6) * uIdle * 2.4;
  float tick = step(6.5, aPart) * step(aPart, 7.5) * exp(-behindHand * 2.4);
  base *= 1.0 + chase + tick * 1.8;
  vec3 hot = mix(vec3(1.0, 0.42, 0.78), vec3(0.45, 0.6, 1.0), aRand.y) * 2.2;
  vec3 col = mix(hot, base, g);
  col = mix(col, vec3(1.0, 0.8, 0.96) * 3.0, sp);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float ws = mix(0.03 + 0.026 * aRand.y, 0.0125 * aSize, g) * (1.0 + sp * 1.2);
  gl_PointSize = max(1.2, ws * uProj / -mv.z);
  float trail = aPart > 4.5 && aPart < 5.5 ? pow(1.0 - aTrail, 1.8) * 0.6 : 1.0;
  vA = vis * trail * uShow; vCol = col;
}`,
  fragmentShader: `
varying vec3 vCol; varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5), a = smoothstep(0.5, 0.3, d) * vA;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol, a);
}`
}));
crisp.frustumCulled = false; crisp.renderOrder = 9; scene.add(crisp);
// a thin glowing edge round the finished screen
const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(rrShape(4.3 * 0.5625 + 0.1, 4.3 + 0.1, 0.27).getPoints(16).map(q => new THREE.Vector3(q.x, q.y, 0))),
  new THREE.LineBasicMaterial({ color: new THREE.Color(1.7, 1.8, 2.4), transparent: true, opacity: 0, depthWrite: false }));
outline.renderOrder = 11; scene.add(outline);

// ---------- labels for the parts ----------
const $ = id => document.getElementById(id);
const tags = {}; document.querySelectorAll('.tag').forEach(el => { tags[el.dataset.part] = el; });
const anchors = [
  ['script', gears[0].holder, 0.48, 0.42], ['broll', gears[1].holder, -0.36, 0.34], ['brand', gears[2].holder, 0.3, 0.3],
  ['render', esc, 0.2, -0.1], ['voice', bal, -0.3, -0.36], ['captions', D, -1.05, 1.2]
];
const tmpV = new THREE.Vector3();

// ---------- the page ----------
const fx = [[$('c-intro'), -1, 0.21], [$('b1'), 0.25, 0.34], [$('b2'), 0.38, 0.6], [$('b3'), 0.71, 0.86], [$('c-end'), 0.885, 9]];
const hint = $('hint');
const SNAP = location.search.includes('snap'), COARSE = matchMedia('(pointer: coarse)').matches;
// quality steps down if frames are slow: first no edge smoothing and at most 1.25 pixels per
// screen pixel, then 1 pixel per screen pixel
let frameNo = 0, quality = 2, lastFrame = 0; const frameGaps = [];
function lowerQuality(level) {
  if (level === 2) {
    composer.renderTarget1.samples = composer.renderTarget2.samples = 0;
    composer.renderTarget1.dispose(); composer.renderTarget2.dispose();
    PR = Math.min(PR, 1.25);
  } else PR = 1;
  renderer.setPixelRatio(PR); composer.setPixelRatio(PR);
  sw = 0; // resize() rebuilds the render targets at the new size
}
let sw = 0, sh = 0, sp = 0, intro0 = -1, lastVid = -1, wide = true, D0 = 12.6, WX = 0, WY = 0.15, WYend = 0.15;
const hw = d => Math.tan(camera.fov * Math.PI / 360) * d * camera.aspect;
// the canvas and the layout follow the stage, which is the screen you can really see: on
// phones its height leaves out the browser bars, and on Windows its width leaves out the
// scroll bar, so the words and the watch line up with the nav
const stage = hero.querySelector('.hero-stage'), cIntro = $('c-intro'), cEnd = $('c-end'), navEl = document.querySelector('.nav');
const relayout = () => { sw = 0; };
if ('ResizeObserver' in window) { const ro = new ResizeObserver(relayout); ro.observe(cIntro); ro.observe(cEnd); }
document.fonts && document.fonts.ready.then(relayout);
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h || (w === sw && h === sh)) return; sw = w; sh = h; wide = w / h > 1;
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.zoom = 1; camera.clearViewOffset(); camera.updateProjectionMatrix();
  const t15 = Math.tan(camera.fov * Math.PI / 360);
  PU.uProj.value = h * PR / (2 * t15);
  const navH = navEl ? navEl.offsetHeight : 72, edge = innerWidth <= 640 ? 20 : Math.max(32, (w - 1200) / 2 + 32), cw = w - 2 * edge;
  let size, cx, cy, cyEnd;
  if (wide) {
    // words on the left, the watch's right edge on the column's right edge (the Order button's)
    size = Math.min(h * 0.55, cw * 0.38); cx = edge + cw - size * 0.54; cy = h / 2 + navH / 2; cyEnd = cy;
  } else {
    // the watch fills the space between the nav and the words; at the end it moves down
    // into the room the shorter closing words leave
    const ct = cIntro.offsetTop, ce = cEnd.offsetTop;
    size = Math.max(96, Math.min(cw, (ct - navH - 20) / 1.1)); cx = w / 2; cy = (navH + ct) / 2 + size * 0.04;
    cyEnd = Math.max(cy, (navH + ce) / 2);
  }
  D0 = 3.9 * h / (2 * t15 * size);
  const unit = 2 * t15 * D0 / h; // world units per pixel at the watch
  WX = (cx - w / 2) * unit; WY = (h / 2 - cy) * unit; WYend = (h / 2 - cyEnd) * unit;
  paintBg(cx / w, cy / h, w, h);
}
function window01(p, a, b, f = 0.035) { return clamp(Math.min((p - a) / f, (b - p) / f)); }
function frame(now) {
  requestAnimationFrame(frame);
  const H = innerHeight, r = hero.getBoundingClientRect(), p = clamp(-r.top / (r.height - H));
  sp = reduce.matches || SNAP ? p : sp + (p - sp) * 0.14;
  if (r.bottom <= 0 || (COARSE && ++frameNo % 2)) return;
  resize();
  const idle = reduce.matches ? 0 : 1, t = now / 1000;
  if (intro0 < 0) intro0 = now;

  // the story, read from the scroll
  const gather = reduce.matches ? 1 : Math.max(ease(clamp((now - intro0 - 200) / 2800)), seg(sp, 0, 0.04));
  const made = ease(seg(sp, 0.05, 0.25));
  const ex = ease(seg(sp, 0.33, 0.48)) * (1 - ease(seg(sp, 0.58, 0.66)));
  const gone = ease(seg(sp, 0.68, 0.8));
  DIS.uFront.value = sp < 0.67 ? lerp(-0.15, 1.15, made) : lerp(1.15, -0.15, gone);
  DIS_M.uFront.value = sp < 0.67 ? 1.15 : DIS.uFront.value;
  PU.uWind.value = sp < 0.67 ? 0 : 1; PU.uDust.value = PU.uWind.value; CU.uShow.value = 1 - PU.uWind.value;
  CU.uBezel.value = (t * 0.05 * idle + sp * 0.8) % TAU; CU.uChase.value = -t * 1.3 * idle; CU.uChase2.value = t * 0.9 * idle + 2.0;
  PU.uMorph.value = seg(sp, 0.74, 0.93);
  PU.uGather.value = gather; PU.uTime.value = idle ? t : 0; PU.uIdle.value = idle;

  // the watch: it opens up, the gears turn, the hands keep time
  W.position.set(WX, lerp(WY, WYend, ease(seg(sp, 0.7, 0.93))), 0);
  W.rotation.set(lerp(0.05, -0.3, ex) + Math.sin(t * 0.4) * 0.02 * idle, lerp(-0.12, wide ? 0.5 : 0.32, ex) + Math.sin(t * 0.3) * 0.04 * idle * (1 - ex), lerp(0, 0.06, ex));
  const turn = sp * TAU * 2.2 + t * 0.12 * idle;
  gears.forEach(g => { g.holder.rotation.z = g.a0 + turn * g.ratio; g.holder.position.z = g.z + g.ex * ex; });
  esc.rotation.z = -Math.floor(turn * 7 + t * 5 * idle) * (TAU / 15) * 0.5; esc.position.z = 0.07 + 0.85 * ex;
  bal.rotation.z = Math.sin(t * TAU * 1.25 * idle + sp * 20) * 1.1; bal.position.z = 0.1 + 0.55 * ex;
  D.position.z = 0.32 + 1.5 * ex; D.scale.setScalar(1 + 0.06 * ex); dialMat.opacity = lerp(1, 0.12, ex);
  const mins = -(sp * TAU + t * 0.03 * idle), hour = mins / 12 - 1.1, secs = -(t * TAU / 60 * 6 * idle + sp * 30);
  hMin.rotation.z = mins; hHour.rotation.z = hour; hSec.rotation.z = secs; PU.uHands.value.set(hour, mins, secs);
  // each video plays as the seconds hand passes it, flashes, and sends up a heart
  const handA = ((-secs) % TAU + TAU) % TAU, hearting = sp < 0.62 && !!idle;
  markers.forEach((mk, k) => {
    const since = ((handA - k * TAU / 12) % TAU + TAU) % TAU;
    VS[k].play = since < 1.5 ? 1 : 0; VS[k].local = since / (TAU / 10);
    mk.mat.color.setScalar(1 + 1.1 * Math.exp(-since / 0.25));
    if (hearting && mk.since >= 0 && since < mk.since - 0.5) { const h = hearts[heartNext++ % hearts.length]; h.k = k; h.t0 = t; }
    mk.since = since;
    const pop = reduce.matches ? 1 : clamp((gather - 0.32 - k * 0.04) / 0.2);
    mk.g.scale.setScalar(pop < 1 ? Math.max(0.001, backOut(pop)) : 1);
  });
  hearts.forEach(h => {
    const age = t - h.t0, q = age / 1.5;
    h.s.visible = hearting && age >= 0 && q < 1;
    if (!h.s.visible) return;
    const g = markers[h.k].g;
    h.s.position.set(g.position.x + Math.sin(age * 5 + h.k) * 0.05, g.position.y + 0.3 + q * 0.55, g.position.z + 0.14);
    h.s.scale.setScalar(0.13 + 0.1 * Math.min(1, q * 3));
    h.s.material.opacity = Math.min(1, q * 8) * (1 - Math.max(0, (q - 0.5) / 0.5));
  });
  glow.material.opacity = 0.26 * (1 - 0.4 * PU.uMorph.value);
  W.updateMatrixWorld(true);
  PU.uWatchM.value.copy(W.matrixWorld); DIS.uWatchInv.value.copy(W.matrixWorld).invert();
  PU.uScreenC.value.set(W.position.x, W.position.y, 0.3); PU.uScreenH.value = 4.3;
  const done = seg(PU.uMorph.value, 0.86, 1), tX = ptr.x * 0.16 * idle * done, tY = -ptr.y * 0.1 * idle * done;
  PU.uTilt.value.set(tX, tY); outline.position.copy(PU.uScreenC.value); outline.rotation.set(tY, -tX, 0); outline.material.opacity = done;

  // the camera: a slow push in, and a small tilt that follows the mouse
  const tx = 0, zIn = ease(seg(sp, 0.74, 1));
  ptr.x += (ptr.tx - ptr.x) * 0.06; ptr.y += (ptr.ty - ptr.y) * 0.06;
  camera.position.set(tx + ptr.x * 0.25 * idle, 0.18 * ex - ptr.y * 0.14 * idle, lerp(D0, D0 * 0.945, zIn) * (wide ? 1 : 1 + 0.24 * ex));
  camera.lookAt(tx, 0.05 * ex, 0); camera.rotateZ(Math.sin(gone * Math.PI) * 0.05);
  camera.updateMatrixWorld();

  // the words
  const leaving = clamp((r.bottom - 120) / (H * 0.25));
  fx.forEach(([el, a, b]) => { const k = window01(sp, a, b) * (el.id === 'c-end' ? leaving : 1); el.style.setProperty('--k', k.toFixed(3)); el.style.visibility = k > 0.002 ? 'visible' : 'hidden'; });
  hint.style.opacity = (1 - seg(sp, 0, 0.03)).toFixed(3);
  const tk = seg(ex, 0.6, 0.9);
  anchors.forEach(([id, obj, ox, oy]) => {
    const el = tags[id]; el.style.opacity = tk.toFixed(3); el.style.visibility = tk > 0.002 ? 'visible' : 'hidden';
    if (tk <= 0.002) return;
    tmpV.set(obj.position.x + ox, obj.position.y + oy, obj.position.z + 0.06); W.localToWorld(tmpV); tmpV.project(camera);
    el.style.transform = `translate(${((tmpV.x + 1) / 2 * sw - 5).toFixed(1)}px, ${((1 - tmpV.y) / 2 * sh - 12).toFixed(1)}px)`;
  });

  // the videos play at 24 frames a second
  if (sp >= 0.84) { VS[SCREEN_VID].play = 1; VS[SCREEN_VID].local = t; }
  if (now - lastVid > 1000 / 24 && !(reduce.matches && lastVid > 0)) { lastVid = now; if (reduce.matches) paintVideos(2, ALL); else if (sp < 0.84) paintTick(t); else paintVideos(t, [SCREEN_VID]); }
  composer.render();
  // once the watch has built, check the frame rate over 60 frames; pauses (hidden tab, hero out of view) do not count
  if (quality && !SNAP && now - intro0 > 3500) {
    if (lastFrame > 0 && now - lastFrame < 1000) frameGaps.push(now - lastFrame);
    if (frameGaps.length >= 60) {
      frameGaps.sort((a, b) => a - b);
      if (frameGaps[30] > (COARSE ? 45 : 22)) { lowerQuality(quality); quality--; } else quality = 0;
      frameGaps.length = 0;
    }
  }
  lastFrame = now;
  if (!hero.classList.contains('gl-on')) hero.classList.add('gl-on');
}
try { await renderer.compileAsync(scene, camera); } catch (e) { /* compiles on first use instead */ }
if (wantsStill() || hero.classList.contains('no-gl')) { stillHero(); renderer.dispose(); return; }
hero.classList.remove('no-gl'); hero.classList.add('is-3d');
requestAnimationFrame(frame);
})();
