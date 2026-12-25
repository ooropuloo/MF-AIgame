// 合作守點：八波敵兵從外圍入口進來。倒地可以互救，沒救到的下一波回來；全員倒地就結束。
import * as THREE from 'three';
import { COOP } from '../src/net/proto.js';
const WAVES = [
  { rifle: 4 }, { rifle: 4, rusher: 2 }, { rusher: 6, rifle: 1 }, { rifle: 5, rusher: 1, heavy: 1 }, { rifle: 4, rusher: 3, sniper: 1 }, { rusher: 8, heavy: 1 }, { rifle: 6, rusher: 3, sniper: 1, heavy: 1 }, { rifle: 5, rusher: 5, heavy: 2, sniper: 1, boss: 1 },
];
const shuffle = a => { for (let i = a.length; i--;) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }, dist = (a, b) => Math.hypot(a.x - b[0], a.z - b[1]);

export class Coop {
  constructor(room, sim, def) { this.room = room; this.sim = sim; this.def = def; this.wave = 0; this.of = WAVES.length; this.phase = 'rest'; this.t = 5; this.queue = []; this.total = 0; this.time = 0; this.gap = 0; this.lost = 0; }
  /** 進場：開場站位輪流用；打到一半加入的也直接進來 */
  join(p) { const at = this.def.coop[(p.id - 1) % this.def.coop.length]; p.dead = p.away = false; p.out = false; p.spare = 2; p.score ??= { k: 0, h: 0, d: 0, r: 0 }; return { at, wave: this.info() }; }
  info() { return { k: 'wave', n: this.wave, of: this.of, st: this.phase, left: this.left(), all: this.total, sec: Math.max(0, Math.ceil(this.t)) }; }
  left() { return this.queue.length + this.sim.dir.alive(); }
  tell() { this.sim.emit(this.info()); }
  step(dt) {
    const S = this.sim, L = this.room.active(); this.time += dt; S.up = L.filter(p => !p.dead && !p.away).map(p => p.seat); S.difficulty(this.room.diff, L.length); S.dir.update(dt);
    for (const p of L) if (p.dead && !p.out) { p.bleed -= dt; if (p.spare > 0 && !S.up.length && p.bleed < COOP.bleed - 3) { p.spare--; this.up(p, 0); } else if (p.bleed <= 0) { p.out = true; S.emit({ k: 'out', id: p.id }); } }
    if (!S.up.length && !L.some(p => p.dead && !p.out && p.spare > 0)) { if (L.some(p => !p.away) && (this.lost += dt) > 2.5) return this.over(false); } else this.lost = 0;
    if (this.phase === 'rest') { if ((this.t -= dt) <= 0) this.next(); return; }
    const cap = 5 + Math.round((L.length - 1) * 1.6); if ((this.gap -= dt) <= 0 && this.queue.length && S.dir.alive() < cap) { this.gap = .7 + Math.random() * .8; this.drop(this.queue.pop()); }
    const n = this.left(); if (n !== this.told) { this.told = n; this.tell(); } if (n) return;
    if (this.wave >= this.of) return this.over(true); this.phase = 'rest'; this.t = COOP.rest; this.tell(); for (const p of L) if (p.dead) p.out ? this.room.put(p, this.def.coop[(p.id - 1) % this.def.coop.length]) : this.up(p, 0);
  }
  next() {
    const n = this.room.active().length, W = WAVES[this.wave++], q = []; for (const [k, c] of Object.entries(W)) for (let i = 0, m = k === 'boss' ? 1 : Math.round(c * (1 + .5 * (n - 1))); i < m; i++) q.push(k); this.queue = shuffle(q); if (W.boss) this.queue.unshift(...this.queue.splice(this.queue.indexOf('boss'), 1));   // 最重的留到最後才進來
    this.total = q.length; this.phase = 'wave'; this.gap = 0; this.told = -1; const E = shuffle(this.def.entries.map((_, i) => i)); this.open = E.slice(0, this.wave < 3 ? 2 : this.wave < 6 ? 3 : E.length); this.tell();
  }
  /** 從離玩家夠遠的入口放一隻進來 */
  drop(kind) {
    const S = this.sim, D = this.def.entries, near = i => Math.min(...S.up.map(p => dist(p.pos, D[i].at[0])), 99); let O = this.open.filter(i => near(i) > 6); if (!O.length) O = D.map((_, i) => i).sort((a, b) => near(b) - near(a)).slice(0, 2); const at = D[O[Math.random() * O.length | 0]].at, free = at.filter(q => !S.dir.list.some(f => !f.dead && dist(f.pos, q) < .8)), [x, z, yaw] = (free.length ? free : at)[Math.random() * (free.length || at.length) | 0], boss = kind === 'boss';
    const f = S.dir.spawn({ kind: boss ? 'heavy' : kind, x, z, yaw, awake: true, group: 'w', ...(boss && { hp: 900 * (1 + .4 * (this.room.active().length - 1)) }) }); if (boss) { f.boss = true; S.emit({ k: 'boss', f: f.nid, hp: f.max }); }
  }
  hit(p, m) {
    const f = this.sim.dir.list.find(q => q.nid === m.f && !q.dead); if (!f) return; const v = new THREE.Vector3(...m.v).normalize(); if (f.damage(m.d, m.part, v, m.i)) { p.score.k++; if (m.part === 'head') p.score.h++; this.sim.emit({ k: 'die', f: f.nid, by: p.id, part: m.part, v: m.v, i: m.i, b: m.b }); } else this.room.cast({ t: 'e', e: { k: 'hurt', f: f.nid, part: m.part, v: m.v, d: m.d } }, p);
  }
  down(p) { if (p.dead) return; p.dead = true; p.bleed = COOP.bleed; p.score.d++; this.sim.emit({ k: 'down', id: p.id, sec: COOP.bleed }); }
  up(p, by) { p.dead = p.out = false; this.sim.emit({ k: 'up', id: p.id, by, hp: COOP.back, spare: p.spare }); }
  revive(p, id) { const q = this.room.players.get(id); if (!q?.dead || q.out || p.dead || Math.hypot(q.seat.pos.x - p.seat.pos.x, q.seat.pos.z - p.seat.pos.z) > COOP.reach + 1.2) return; p.score.r++; this.up(q, p.id); }
  over(win) { this.done = { win, wave: this.wave, of: this.of, time: Math.round(this.time) }; }
}
