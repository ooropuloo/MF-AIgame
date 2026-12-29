// 小地圖：玩家固定在中間、面向朝上，外圈標東西南北。平面圖在進關時從碰撞盒畫一次，之後每格只是轉它。
import { F } from '../net/proto.js';
const TAU = Math.PI * 2, LIME = '#c9ff2f', RED = '#ff4a2e', txt = a => `rgba(238, 243, 242, ${a})`, ink = a => `rgba(5, 7, 8, ${a})`;
const REVEAL = 2.6;   // 敵兵開火後在圖上留幾秒

/** 碰撞盒的三個半軸，投影到地面。 */
function axes({ h: [a, b, c], q: [x, y, z, w] = [0, 0, 0, 1] }) {
  return { u: [(1 - 2 * (y * y + z * z)) * a, 2 * (x * z - y * w) * a], v: [2 * (x * y - z * w) * b, 2 * (y * z + x * w) * b], w: [2 * (x * z + y * w) * c, (1 - 2 * (x * x + y * y)) * c], up: Math.abs(2 * (x * y + z * w)) * a + Math.abs(1 - 2 * (x * x + z * z)) * b + Math.abs(2 * (y * z - x * w)) * c };
}

export class MiniMap {
  constructor(g, cv) { this.g = g; this.cv = cv; this.x = cv.getContext('2d'); addEventListener('resize', () => { this.W = 0; }); }

  /** 平面圖：地板淡、掩體中、牆亮。x 往東、z 往南，跟世界座標同向。 */
  plan(level) {
    const N = this.g.nav, M = level.meta, R = Object.values(M.rooms), wild = R.some(r => r.hf), K = this.K = wild ? 9 : 16, P = this.pl ??= document.createElement('canvas'), x = P.getContext('2d');
    this.level = level; this.range = wild ? 24 : 13; this.x0 = N.x0 - 1; this.z0 = N.z0 - 1; P.width = Math.ceil((N.w * .25 + 2) * K); P.height = Math.ceil((N.h * .25 + 2) * K); x.setTransform(K, 0, 0, K, -this.x0 * K, -this.z0 * K);
    const box = c => { const { u, v, w } = axes(c), [px, , pz] = c.c; for (const [s, t] of [[u, w], [u, v], [v, w]]) { x.beginPath(); for (const [i, j] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) x.lineTo(px + s[0] * i + t[0] * j, pz + s[1] * i + t[1] * j); x.fill(); } };
    if (wild) {   // 戶外沒有房間：走得到的地方就是地板
      const m = document.createElement('canvas'); m.width = N.w; m.height = N.h; const d = new ImageData(N.w, N.h); for (let k = 0; k < N.free.length; k++) if (N.free[k] && N.mains.has(N.area[k])) d.data.set([238, 243, 242, 46], k * 4); m.getContext('2d').putImageData(d, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(m, N.x0, N.z0, N.w * .25, N.h * .25);
      if (M.pond) { x.fillStyle = 'rgba(150, 178, 186, .34)'; x.beginPath(); x.arc(M.pond[0], M.pond[1], M.pond[2], 0, TAU); x.fill(); }
      x.fillStyle = txt(.22); for (const c of M.colliders) if (c.t?.startsWith('tree:')) { x.beginPath(); x.arc(c.c[0], c.c[2], .3, 0, TAU); x.fill(); }
    } else {
      x.fillStyle = txt(.17); for (const r of R) x.fillRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0); for (const d of M.doors) if (d.kind !== 'window') { const a = d.ax === 'x' ? [d.w, .2] : [.2, d.w]; x.fillRect(d.c[0] - a[0] / 2, d.c[2] - a[1] / 2, ...a); }
    }
    x.fillStyle = txt(.26); for (const r of M.ramps || []) { const n = Math.round((r.ax === 'x' ? r.x1 - r.x0 : r.z1 - r.z0) / .5); for (let i = 0; i < n; i++) r.ax === 'x' ? x.fillRect(r.x0 + i * .5, r.z0, .16, r.z1 - r.z0) : x.fillRect(r.x0, r.z0 + i * .5, r.x1 - r.x0, .16); }
    // 站在旁邊的人，胸口高度會不會被這一塊擋到：門楣、窗台下的矮牆都不算牆
    const hits = (c, lo, hi) => { const e = axes(c).up, [px, py, pz] = c.c, rx = c.h[0] + .5, rz = c.h[2] + .5; return R.some(r => { if (r.hf || r.x0 > px + rx || r.x1 < px - rx || r.z0 > pz + rz || r.z1 < pz - rz) return false; const y = r.y || 0; return py - e < y + hi && py + e > y + lo; }); };
    const kind = { cover: [], glass: [], wall: [] }; this.gates = [];
    for (const c of M.colliders) {
      const t = c.t || 'wall'; if (t.startsWith('gate:')) this.gates.push([t.slice(5), c]); else if (t === 'glass' || t === 'rail') kind.glass.push(c); else if (t === 'prop' || t === 'bags' || t === 'step') { if (wild || (c.h[0] * c.h[2] > .05 && hits(c, .5, 1.1))) kind.cover.push(c); } else if (t === 'trench' || (['wall', 'pillar', 'shell', 'exit'].includes(t) && (wild ? Math.min(c.h[0], c.h[2]) < .6 && c.h[1] > .5 : hits(c, 1.1, 1.5)))) kind.wall.push(c);   // 戶外的屋頂板、地基板不是牆
    }
    for (const [k, a] of [['cover', .30], ['glass', .42], ['wall', .88]]) { x.fillStyle = txt(a); kind[k].forEach(box); }
  }

  draw() {
    const g = this.g, p = g.player, x = this.x; if (!g.nav || !p) return; if (this.level !== g.level) this.plan(g.level);
    if (!this.W) { this.W = Math.round(this.cv.clientWidth * Math.min(devicePixelRatio, 3)); if (!this.W) return; this.cv.width = this.cv.height = this.W; }
    const W = this.W, u = W / 104, c = W / 2, r = c - 7 * u, k = r / this.range, px = p.pos.x, pz = p.pos.z, yaw = p.yaw, C = Math.cos(yaw), S = Math.sin(yaw), at = (wx, wz) => { const a = (wx - px) * k, b = (wz - pz) * k; return [a * C - b * S, a * S + b * C]; };   // 轉到「面向朝上」
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, W); x.translate(c, c); x.save(); x.beginPath(); x.arc(0, 0, r, 0, TAU); x.clip(); x.fillStyle = ink(.56); x.fill();
    // 視野
    const cam = g.e.cam, f = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect), q = x.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, txt(.30)); q.addColorStop(1, txt(0)); x.fillStyle = q; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, r, -Math.PI / 2 - f, -Math.PI / 2 + f); x.fill();
    x.save(); x.rotate(yaw); x.scale(k / this.K, k / this.K); x.translate((this.x0 - px) * this.K, (this.z0 - pz) * this.K); x.drawImage(this.pl, 0, 0);
    x.scale(this.K, this.K); x.translate(-this.x0, -this.z0); x.fillStyle = txt(.88); for (const [n, b] of this.gates) if (!g.level.gates.get(n)?.open) { const { u: a, w: d } = axes(b); x.beginPath(); for (const [i, j] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) x.lineTo(b.c[0] + a[0] * i + d[0] * j, b.c[2] + a[1] * i + d[1] * j); x.fill(); }
    x.restore(); x.restore();
    // 外圈：每 15 度一格，四個方位用字
    x.lineWidth = Math.max(1, u); x.strokeStyle = txt(.34); x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); x.strokeStyle = txt(.55); x.beginPath(); for (let i = 0; i < 24; i++) { if (i % 6 === 0) continue; const a = i * TAU / 24 + yaw, s = Math.sin(a), o = -Math.cos(a), l = i % 3 ? 2.6 : 4.4; x.moveTo(s * r, o * r); x.lineTo(s * (r - l * u), o * (r - l * u)); } x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${11.5 * u}px "Cold TC", "Noto Sans TC", "PingFang TC", sans-serif`; x.lineJoin = 'round'; x.lineWidth = 3.4 * u; x.strokeStyle = ink(.86);
    const pull = (w, R) => { const [a, b] = at(w.x, w.z), d = Math.hypot(a, b), s = d > R ? R / d : 1; return [a * s, b * s]; }, aim = g.goal && pull(g.goal, r - u);   // 圖外的記號貼在外圈上，只表示方向
    ['北', '東', '南', '西'].forEach((t, i) => { const a = i * TAU / 4 + yaw, s = Math.sin(a) * r, o = -Math.cos(a) * r + .6 * u; if (aim && Math.hypot(aim[0] - s, aim[1] - o) < 10 * u) return; x.strokeText(t, s, o); x.fillStyle = i ? txt(.8) : '#fff'; x.fillText(t, s, o); });
    // 記號：開過火的敵兵、戰車、目標
    const pin = ([a, b], draw) => { x.save(); x.translate(a, b); draw(); x.restore(); }, dot = (s, a) => () => { x.globalAlpha = a; x.fillStyle = RED; x.strokeStyle = ink(.8); x.lineWidth = 1.4 * u; x.beginPath(); x.arc(0, 0, s * u, 0, TAU); x.fill(); x.stroke(); };
    for (const e of g.dir?.list || []) { const a = e.dead ? 0 : 1 - (g.dir.time - (e.shotAt ?? -9)) / REVEAL; if (a > 0) pin(pull(e.pos, r), dot(2.9, Math.min(1, a * 2.4))); } const B = g.boss; if (B?.on && !B.dead) pin(pull(B.pos, r), dot(4.6, 1));
    for (const q of g.match?.pins || []) { if (q.flags & F.OUT) continue; const w = q.dead ? q.t.joint('hips', this.jv ??= q.pos.clone()) : q.pos; pin(pull(w, r), () => { x.fillStyle = x.strokeStyle = q.css; x.lineWidth = 1.6 * u; if (q.dead) { x.globalAlpha = .55 + .45 * Math.sin(performance.now() / 130); x.beginPath(); x.arc(0, 0, 4.4 * u, 0, TAU); x.stroke(); return; } x.rotate(yaw - q.yaw + Math.PI); x.strokeStyle = ink(.85); x.beginPath(); x.moveTo(0, -4.8 * u); x.lineTo(3.7 * u, 3.8 * u); x.lineTo(-3.7 * u, 3.8 * u); x.closePath(); x.stroke(); x.fill(); }); }   // 隊友：各自的顏色，倒地變成閃爍的圈
    if (aim) pin(aim, () => { const s = 4.4 * u; x.rotate(Math.PI / 4); x.fillStyle = ink(.7); x.strokeStyle = ink(.8); x.lineWidth = 4 * u; x.strokeRect(-s / 1.3, -s / 1.3, s * 1.54, s * 1.54); x.strokeStyle = LIME; x.lineWidth = 2 * u; x.fillRect(-s / 1.3, -s / 1.3, s * 1.54, s * 1.54); x.strokeRect(-s / 1.3, -s / 1.3, s * 1.54, s * 1.54); });
    x.fillStyle = '#fff'; x.strokeStyle = ink(.85); x.lineWidth = 1.6 * u; x.beginPath(); x.moveTo(0, -6.4 * u); x.lineTo(4.8 * u, 5 * u); x.lineTo(0, 2.4 * u); x.lineTo(-4.8 * u, 5 * u); x.closePath(); x.stroke(); x.fill();
  }
}
