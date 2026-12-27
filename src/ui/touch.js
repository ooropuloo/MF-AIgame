// 觸控：左半邊浮動搖桿，右半邊滑動視角。每顆按鈕的位置與大小可以在「設定 → 按鈕位置」自己排。
import { h } from './hud.js'; import { icon } from './icons.js';
/** x、y：按鈕中心佔按鈕區的百分比；d：直徑（以 402 px 高的手機為準）。左右緣的正中間留給瀏海，預設不放東西。
 *  still：按著拖曳不轉視角（左邊那顆是給左手食指用的，瞄準交給右手）。 */
const PAD = {
  fire: { t: '開火', a: 'fire', x: 90, y: 67.7, d: 88 },
  fireL: { t: '開火', name: '左側開火', a: 'fire', x: 9.2, y: 47.5, d: 70, still: true },
  ads: { t: '開鏡', a: 'ads', x: 77.8, y: 79.1, d: 68, toggle: true },
  reload: { t: '換彈', a: 'reload', x: 79.2, y: 58.2, d: 56 },
  crouch: { t: '蹲', a: 'crouch', x: 89.1, y: 90, d: 54 },
  jump: { t: '跳', a: 'jump', x: 92.4, y: 44.5, d: 54 },
  nade: { t: '手榴彈', a: 'nade', x: 83.6, y: 42.3, d: 54 },
  meteor: { t: '隕石', name: '隕石法陣', a: 'meteor', x: 79, y: 27.5, d: 54 },
  hydra: { t: '多頭蛇', a: 'hydra', x: 71.2, y: 27.5, d: 54 },
  melee: { t: '近戰', a: 'melee', x: 74.9, y: 41.8, d: 50 },
  use: { t: '互動', a: 'use', x: 71.2, y: 65, d: 62 },
  swap: { t: '換武器', a: 'swap', x: 86.8, y: 24.4, d: 50 },
  light: { t: '燈', a: 'light', x: 97.1, y: 24, d: 44 },
  mic: { t: '麥', name: '麥克風', a: 'mic', x: 60, y: 6.9, d: 42 },
  pause: { t: '暫停', a: 'pause', x: 50, y: 6.4, d: 52 },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Touch {
  constructor(root, I, g) {
    const e = this.el = h(`<div class="touch"><div class="z zr"></div><div class="z zl"><div class="st"><i></i></div></div><div class="pads"></div></div>`); root.append(e); this.I = I; this.g = g; this.b = {}; this.n = {}; this.live = []; this.pads = e.querySelector('.pads');
    const st = e.querySelector('.st'), nub = st.firstChild, L = e.querySelector('.zl'); let id = null, ox = 0, oy = 0;
    L.addEventListener('pointerdown', q => { id = q.pointerId; L.setPointerCapture(id); ox = q.clientX; oy = q.clientY; st.style.cssText = `left:${ox}px;top:${oy}px;opacity:1`; I.setDevice('touch'); });
    L.addEventListener('pointermove', q => { if (q.pointerId !== id) return; let x = (q.clientX - ox) / 50, y = (q.clientY - oy) / 50; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } nub.style.transform = `translate(${x * 34}px,${y * 34}px)`; I.stick.x = Math.abs(x) < .16 ? 0 : x; I.stick.y = Math.abs(y) < .16 ? 0 : -y; if (n > 1.5 && -y > .8) I.down.add('sprint'); else I.down.delete('sprint'); });
    const end = this.drop = q => { if (q && q.pointerId !== id) return; id = null; st.style.opacity = 0; nub.style.transform = ''; I.stick.x = I.stick.y = 0; I.down.delete('sprint'); }; for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) L.addEventListener(k, end);
    this.grab(e.querySelector('.zr'), {}); this.tap = h('<div class="pt" hidden></div>'); e.append(this.tap); this.grab(this.tap, { down: () => this.press('use'), up: () => this.free('use') }); for (const k in PAD) this.button(k, PAD[k]); this.use = this.b.use; this.swap = this.b.swap; this.swap.style.visibility = this.b.mic.style.visibility = 'hidden'; this.place();
    const s = this.ui = g.hud.scr.pad; this.size = s.querySelector('input'); this.size.oninput = () => { this.put(this.sel, { k: this.size.value / 100 }); this.save(); };
  }
  /** 手指按住、拖曳、放開。拖曳預設轉視角；down、up 是額外的動作。 */
  grab(el, { still, down, up }) {
    const P = new Map(), I = this.I; this.live.push(P);
    el.addEventListener('pointerdown', q => { el.setPointerCapture(q.pointerId); P.set(q.pointerId, [q.clientX, q.clientY]); q.preventDefault(); if (this.ed) return this.lift(el.dataset.id); I.setDevice('touch'); down?.(); });
    el.addEventListener('pointermove', q => { const p = P.get(q.pointerId); if (!p) return; const dx = q.clientX - p[0], dy = q.clientY - p[1]; p[0] = q.clientX; p[1] = q.clientY; if (this.ed) return this.shift(dx, dy); if (still) return; const k = .19 * I.sens; I.dx += dx * k; I.dy += dy * k * .85; });
    const off = q => { if (!P.delete(q.pointerId)) return; if (this.ed) this.save(); else up?.(); }; for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(k, off);
  }
  /** 同一個動作可能有兩顆按鈕（左右開火、互動鈕和畫面中央的提示），都放開才算放開 */
  press(a) { this.n[a] = (this.n[a] || 0) + 1; this.I.tap(a); }
  free(a) { if ((this.n[a] = Math.max(0, (this.n[a] || 0) - 1)) === 0) this.I.up(a); }
  button(id, o) {
    const b = this.b[id] = h(`<div class="b ${id}" data-id="${id}" aria-label="${o.name || o.t}">${icon(id)}</div>`), I = this.I; this.pads.append(b);
    this.grab(b, { still: o.still, down: () => { b.classList.add('dn'); if (o.toggle) I.down.has(o.a) ? I.down.delete(o.a) : I.down.add(o.a); else this.press(o.a); }, up: () => { if (o.toggle) return b.classList.toggle('dn', I.down.has(o.a)); b.classList.remove('dn'); this.free(o.a); } });
  }
  show(on) { this.vis = on; this.el.classList.toggle('on', on); this.n && Object.keys(this.n).forEach(k => { this.n[k] = 0; }); for (const P of this.live) P.clear(); this.drop(); for (const k in this.b) this.b[k].classList.remove('dn'); }
  // ------------------------------------------------------------ 自訂位置
  spot(id) { const o = PAD[id], [x, y, k] = this.g.settings.pad?.[id] || [o.x, o.y, 1]; return { x, y, k }; }
  place() { for (const id in PAD) { const { x, y, k } = this.spot(id), s = this.b[id].style; s.setProperty('--x', x); s.setProperty('--y', y); s.setProperty('--d', PAD[id].d * k); } this.rev = (this.rev || 0) + 1; if (this.ed) this.clash(); }
  /** 畫面外的目標標記貼在邊緣，可能剛好在按鈕或小地圖上：回傳最近、沒被蓋住的高度（自訂過位置也適用）。 */
  dodge(x, y) {
    const W = innerWidth, H = innerHeight, k = `${W},${H},${this.rev},${this.g.settings.map}`; if (this.dk !== k) { this.dk = k; this.rects = [...Object.values(this.b), this.g.hud.map.cv].map(b => { const r = b.getBoundingClientRect(); return [b, r.left + r.width / 2, r.top + r.height / 2, r.width / 2 + 24, r.height / 2 + 16]; }); }
    const hit = v => this.rects.some(([b, cx, cy, rx, ry]) => Math.abs(x - cx) < rx && Math.abs(v - cy) < ry && b.offsetWidth && b.style.visibility !== 'hidden');
    for (let d = 0; d < H; d += 6) { if (y - d > H * .08 && !hit(y - d)) return y - d; if (y + d < H * .92 && !hit(y + d)) return y + d; } return y;
  }
  /** 重疊的按鈕標紅：疊在下面那顆會按不到。 */
  clash() { const R = Object.values(this.b).map(b => [b, b.offsetLeft, b.offsetTop, b.offsetWidth / 2, b.offsetHeight / 2]), bad = new Set(); for (const a of R) for (const b of R) if (a !== b && Math.hypot((a[1] - b[1]) / (a[3] + b[3]), (a[2] - b[2]) / (a[4] + b[4])) < .88) bad.add(a[0]); for (const [b] of R) b.classList.toggle('bad', bad.has(b)); }
  put(id, o) {
    const p = { ...this.spot(id), ...o }, u = this.b[id].offsetWidth / (PAD[id].d * this.spot(id).k) || 1, W = this.pads.clientWidth, H = this.pads.clientHeight, r = PAD[id].d * p.k * u / 2, rx = r / W * 100, ry = r * (id === 'pause' ? .65 : 1) / H * 100;
    this.g.settings.pad = { ...this.g.settings.pad, [id]: [clamp(p.x, rx, 100 - rx), clamp(p.y, ry, 100 - ry), p.k].map(v => +v.toFixed(3)) }; this.place();
  }
  lift(id) { if (!id) return; this.sel = id; for (const k in this.b) this.b[k].classList.toggle('pick', k === id); const { k } = this.at = this.spot(id); this.size.value = Math.round(k * 100); this.label(); }
  shift(dx, dy) { if (!this.at) return; this.at.x += dx / this.pads.clientWidth * 100; this.at.y += dy / this.pads.clientHeight * 100; this.put(this.sel, { x: this.at.x, y: this.at.y }); }
  label() { const o = PAD[this.sel], v = this.size.value; this.ui.querySelector('.row span').textContent = `${o.name || o.t}大小`; this.ui.querySelector('output').textContent = v; this.size.style.setProperty('--p', (v - this.size.min) / (this.size.max - this.size.min)); }
  save() { this.at = this.spot(this.sel); this.label(); this.g.applySettings(); }
  reset() { this.g.settings.pad = {}; this.place(); this.lift(this.sel); this.save(); }
  edit(on) { this.show(on); this.ed = on; this.el.classList.toggle('ed', on); if (on) { this.lift('fire'); this.clash(); } }
}
