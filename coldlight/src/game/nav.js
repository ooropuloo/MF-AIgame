// 導航格：由碰撞盒直接產生，不另外維護一份導航網格。0.25 公尺一格，A* 找路後用視線拉直。
// 每格只有一個地板高度：樓梯、坡道、地形都行，上下重疊的樓層不行。
const CELL = .25, R = .30, SQ2 = Math.SQRT2, STEP = .42, SLOPE = .95;   // SLOPE：戶外地形能走的最大坡度（高差／水平距離）

export class Nav {
  /** rooms 決定哪裡是室內；開著的門扇也算障礙，敵兵才不會穿門而過。 */
  constructor(meta, terrain) {
    this.terrain = terrain;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const r of Object.values(meta.rooms)) { x0 = Math.min(x0, r.x0); z0 = Math.min(z0, r.z0); x1 = Math.max(x1, r.x1); z1 = Math.max(z1, r.z1); }
    this.x0 = x0 - .5; this.z0 = z0 - .5; this.w = Math.ceil((x1 - x0 + 1) / CELL); this.h = Math.ceil((z1 - z0 + 1) / CELL); const N = this.w * this.h;
    this.free = new Uint8Array(N); this.near = new Uint8Array(N); this.g = new Float32Array(N); this.from = new Int32Array(N); this.stamp = new Int32Array(N); this.closed = new Int32Array(N); this.Y = new Float32Array(N); this.gen = 0; this.heap = []; this.meta = meta; this.rooms = Object.values(meta.rooms).filter(r => !r.deco);
    this.steps = meta.colliders.filter(c => c.t === 'step');   // 射擊踏台：站得上去的矮平台，不是障礙
    const boxes = meta.colliders.filter(c => c.t !== 'glass' && c.t !== 'ramp' && c.t !== 'step' && (!c.t?.startsWith('gate:') || /^gate:(feed|bell)/.test(c.t))).map(c => {
      const [qx, qy, qz, qw] = c.q || [0, 0, 0, 1], m = [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw), 2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw), 2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)];
      const e = [0, 1, 2].map(i => Math.abs(m[i * 3]) * c.h[0] + Math.abs(m[i * 3 + 1]) * c.h[1] + Math.abs(m[i * 3 + 2]) * c.h[2]); return { c: c.c, h: c.h, m, e };
    });
    const hf = new Uint8Array(N); for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) { const y = this.floor(this.cx(i), this.cz(j)), k = j * this.w + i; if (y !== null) { this.free[k] = 1; this.Y[k] = y; hf[k] = this.isOut; } }
    for (const b of boxes) {
      const a = Math.max(0, this.ix(b.c[0] - b.e[0] - R)), c = Math.min(this.w - 1, this.ix(b.c[0] + b.e[0] + R)), d = Math.max(0, this.iz(b.c[2] - b.e[2] - R)), f = Math.min(this.h - 1, this.iz(b.c[2] + b.e[2] + R));
      for (let j = d; j <= f; j++) for (let i = a; i <= c; i++) { // 轉到盒子自己的座標量水平距離；只算 y 軸旋轉的盒子，翻倒的用包圍盒
        const y = this.Y[j * this.w + i]; if (b.c[1] + b.e[1] < y + .3 || b.c[1] - b.e[1] > y + 1.5) continue;
        const px = this.cx(i) - b.c[0], pz = this.cz(j) - b.c[2]; let dx, dz; if (Math.abs(b.m[4]) > .99) { dx = Math.abs(b.m[0] * px + b.m[6] * pz) - b.h[0]; dz = Math.abs(b.m[2] * px + b.m[8] * pz) - b.h[2]; } else { dx = Math.abs(px) - b.e[0]; dz = Math.abs(pz) - b.e[2]; }
        if (Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) < R) this.free[j * this.w + i] = 0; }
    }
    // 平台邊緣、樓梯側面：跟旁邊落差超過一階的格子不能走；戶外地形改看坡度，壕溝的土坡才不會被當成路
    const cut = []; for (let j = 1; j < this.h - 1; j++) for (let i = 1; i < this.w - 1; i++) { const k = j * this.w + i; if (!this.free[k]) continue; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const n = k + b * this.w + a; if (this.free[n] && Math.abs(this.Y[n] - this.Y[k]) > (hf[k] && hf[n] ? SLOPE * CELL * (a && b ? SQ2 : 1) : STEP)) { cut.push(k); a = b = 2; } } } for (const k of cut) this.free[k] = 0;
    // 靠牆的格子加成本，走路才不會貼著牆角磨
    for (let j = 1; j < this.h - 1; j++) for (let i = 1; i < this.w - 1; i++) { const k = j * this.w + i; if (!this.free[k]) continue; let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) n += !this.free[k + b * this.w + a]; this.near[k] = Math.min(3, n); }
    this.drums = new Map(meta.colliders.filter(c => c.t?.startsWith('gate:fuel')).map(c => [c.t.slice(5), { c, cells: null }])); this.cost = null; this.label(); for (const n of this.drums.keys()) this.drum(n, true);
  }
  /** 把一個圓圈起來不給走，回傳圈掉的格子 */
  shut(x, z, r) { const out = []; for (let j = Math.max(0, this.iz(z - r)); j <= Math.min(this.h - 1, this.iz(z + r)); j++) for (let i = Math.max(0, this.ix(x - r)); i <= Math.min(this.w - 1, this.ix(x + r)); i++) { const k = j * this.w + i; if (this.free[k] && Math.hypot(this.cx(i) - x, this.cz(j) - z) < r) { this.free[k] = 0; out.push(k); } } return out; }
  /** 油桶會被炸掉，所以不在障礙盒裡：還立著的圈起來，炸掉就放行 */
  drum(n, up) { const d = this.drums.get(n); if (!d || !!d.cells === up) return; if (up) d.cells = this.shut(d.c.c[0], d.c.c[2], .66); else { for (const k of d.cells) this.free[k] = 1; d.cells = null; } this.label(); }
  ix(x) { return Math.floor((x - this.x0) / CELL); } iz(z) { return Math.floor((z - this.z0) / CELL); }
  cx(i) { return this.x0 + (i + .5) * CELL; } cz(j) { return this.z0 + (j + .5) * CELL; }
  id(x, z) { const i = this.ix(x), j = this.iz(z); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i; }
  pos(k, out) { out.x = this.cx(k % this.w); out.y = 0; out.z = this.cz(Math.floor(k / this.w)); return out; }
  /** 地板高度；不在任何房間裡回傳 null。 */
  floor(x, z) {
    const m = this.meta; for (const r of m.ramps || []) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r.y0 + (r.y1 - r.y0) * (r.ax === 'x' ? (x - r.x0) / (r.x1 - r.x0) : (z - r.z0) / (r.z1 - r.z0));
    for (const s of this.steps || []) if (Math.abs(x - s.c[0]) < s.h[0] && Math.abs(z - s.c[2]) < s.h[2]) { this.isOut = 0; return s.c[1] + s.h[1]; }
    for (const r of this.rooms) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) { this.isOut = r.hf ? 1 : 0; return r.hf ? this.terrain?.(x, z) ?? 0 : r.y || 0; } this.isOut = 0;
    for (const d of m.doors) if (d.kind !== 'window' && Math.abs(x - d.c[0]) < (d.ax === 'x' ? d.w / 2 : .25) && Math.abs(z - d.c[2]) < (d.ax === 'x' ? .25 : d.w / 2)) return d.y0; return null;
  }
  height(x, z) { const y = this.floor(x, z); if (y !== null) return y; const k = this.nearest(x, z); return k < 0 ? 0 : this.Y[k]; }
  walkable(x, z) { const k = this.id(x, z); return k >= 0 && !!this.free[k]; }
  /** 連通區編號：被家具圍死的小區塊不能當目的地。 */
  label() {
    const L = this.area = new Int32Array(this.w * this.h).fill(-1), size = []; let n = 0; const st = [];
    for (let s = 0; s < L.length; s++) { if (!this.free[s] || L[s] >= 0) continue; let c = 0; L[s] = n; st.push(s); while (st.length) { const k = st.pop(); c++; for (const d of [1, -1, this.w, -this.w]) if (this.free[k + d] && L[k + d] < 0 && Math.abs(this.Y[k + d] - this.Y[k]) < STEP) { L[k + d] = n; st.push(k + d); } } size.push(c); n++; }
    const N = this.meta.nav, q = N && (Array.isArray(N[0]) ? N : [N]).map(p => L[this.id(...p)]).filter(k => k >= 0); this.main = q?.length ? q[0] : size.indexOf(Math.max(...size)); this.mains = new Set(q?.length ? q : [this.main]); this.areaSize = size;   // meta.nav：指定哪一塊是主區（戶外關卡的外圍高地比場內大）；給一串點就有好幾塊，例如第五章用電梯分開的街道和屋頂
  }
  nearest(x, z, max = 12) {
    const i0 = this.ix(x), j0 = this.iz(z); let best = -1, bd = 1e9;
    for (let r = 0; r <= max; r++) { for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) { if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r || i < 0 || j < 0 || i >= this.w || j >= this.h) continue; const k = j * this.w + i; if (this.free[k] && this.mains.has(this.area[k])) { const d = (this.cx(i) - x) ** 2 + (this.cz(j) - z) ** 2; if (d < bd) { bd = d; best = k; } } } if (best >= 0) return best; }
    return -1;
  }
  /** 兩點間走直線會不會撞到東西 */
  clear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (CELL * .5)) || 1; let y = null; for (let i = 0; i <= n; i++) { const k = this.id(ax + (bx - ax) * i / n, az + (bz - az) * i / n); if (k < 0 || !this.free[k] || (y !== null && Math.abs(this.Y[k] - y) > STEP)) return false; y = this.Y[k]; } return true;
  }
  /** 沿路走的第一個路點：離格子中心有點偏時，直線可能被桌角擋住，要先回到中心。 */
  first(P, x, z) { return P.length > 1 && this.clear(x, z, P[1][0], P[1][1]) ? 1 : 0; }
  push(k, f) { const h = this.heap; let i = h.length; h.push([f, k]); while (i) { const p = (i - 1) >> 1; if (h[p][0] <= f) break; h[i] = h[p]; i = p; } h[i] = [f, k]; }
  pop() { const h = this.heap, top = h[0], e = h.pop(); if (h.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[c][0] >= e[0]) break; h[i] = h[c]; i = c; } h[i] = e; } return top[1]; }
  /** 回傳拉直後的路點陣列；extra(k) 可加額外成本，例如避開玩家視線。 */
  path(ax, az, bx, bz, extra) {
    const s = this.nearest(ax, az), t = this.nearest(bx, bz); if (s < 0 || t < 0 || this.area[s] !== this.area[t]) return null; const { w, g, from, stamp, closed, free, near } = this, gen = ++this.gen; this.heap.length = 0;
    const tx = t % w, tz = Math.floor(t / w), H = k => { const dx = Math.abs(k % w - tx), dz = Math.abs(Math.floor(k / w) - tz); return Math.max(dx, dz) + (SQ2 - 1) * Math.min(dx, dz); };
    g[s] = 0; from[s] = -1; stamp[s] = gen; this.push(s, H(s)); let it = 0;
    while (this.heap.length && it++ < (free.length > 45000 ? 48000 : 12000)) {   // 戶外地圖大，找路上限放寬
      const k = this.pop(); if (closed[k] === gen) continue; closed[k] = gen; if (k === t) break;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const n = k + b * w + a; if (n < 0 || n >= free.length || !free[n] || closed[n] === gen) continue; if (Math.abs(this.Y[n] - this.Y[k]) > STEP || (a && b && (!free[k + a] || !free[k + b * w]))) continue;
        const c = g[k] + (a && b ? SQ2 : 1) * (1 + near[n] * .35) + (extra ? extra(n) : 0); if (stamp[n] !== gen || c < g[n]) { stamp[n] = gen; g[n] = c; from[n] = k; this.push(n, c + H(n)); } }
    }
    if (closed[t] !== gen) return null; const c = []; for (let k = t; k >= 0; k = from[k]) c.push(k); c.reverse();
    const P = c.map(k => [this.cx(k % w), this.cz(Math.floor(k / w))]), out = [P[0]]; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 40); while (j > i + 1 && !this.clear(P[i][0], P[i][1], P[j][0], P[j][1])) j--; out.push(P[j]); i = j; }
    let len = 0; for (let q = 1; q < out.length; q++) len += Math.hypot(out[q][0] - out[q - 1][0], out[q][1] - out[q - 1][1]); out.length_ = len; return out;
  }
}
