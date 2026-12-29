// 合作守點：八波敵兵從外圍入口進來。倒地可以互救，沒救到的下一波回來；全員倒地就結束。
import * as THREE from 'three';
import { COOP } from '../src/net/proto.js'; import { Squad } from './squad.mjs'; import { Bot } from '../src/net/bot.js';
const WAVES = [
  { rifle: 4 }, { rifle: 4, rusher: 2 }, { rusher: 6, rifle: 1 }, { rifle: 5, rusher: 1, heavy: 1 }, { rifle: 4, rusher: 3, sniper: 1 }, { rusher: 8, heavy: 1 }, { rifle: 6, rusher: 3, sniper: 1, heavy: 1 }, { rifle: 5, rusher: 5, heavy: 2, sniper: 1, boss: 1 },
];
const shuffle = a => { for (let i = a.length; i--;) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }, dist = (a, b) => Math.hypot(a.x - b[0], a.z - b[1]);

export class Coop extends Squad {
  constructor(room, sim, def) { super(room, sim); this.def = def; this.wave = 0; this.of = WAVES.length; this.phase = 'rest'; this.t = 5; this.queue = []; this.total = 0; this.gap = 0; }
  /** 進場：開場站位輪流用；打到一半加入的也直接進來 */
  join(p) { const at = this.def.coop[(p.id - 1) % this.def.coop.length]; p.dead = p.away = false; p.out = false; p.spare = 2; p.score ??= { k: 0, h: 0, d: 0, r: 0 }; if (p.bot) this.brain(p, at); return { at, wave: this.info() }; }
  /** 電腦隊友：腦袋共用 src/net/bot.js，打中、倒地、救人走跟真人一樣的規則 */
  brain(p, at) {
    const S = this.sim; p.ai = new Bot(p.seat, S, { hit: (f, d, part, v) => this.hit(p, { f: f.nid, d, part, v: v.toArray().map(x => Math.round(x * 1000) / 1000), i: 78, b: 0 }), down: () => { this.down(p); p.seat.dead = true; }, revive: id => this.revive(p, id), play: a => S.emit({ k: 'pact', id: p.id, a }) }); p.ai.reset(at); this.show(p);
  }
  show(p) { p.s = p.ai.row(); p.seat.put(p.s, performance.now()); }
  /** 敵兵這一格打中電腦的，在這裡算；真人的由他自己的裝置算 */
  bots(dt, L) {
    const B = L.filter(p => p.bot && p.ai); if (!B.length) return; const S = this.sim, all = L.filter(p => !p.away).map(p => ({ id: p.id, pos: p.seat.pos, yaw: p.s?.[3], dead: p.dead, out: p.out, bot: !!p.bot, helps: p.ai?.helps }));
    for (let i = this.seen ?? 0; i < S.out.length; i++) { const e = S.out[i], p = (e.k === 'ow' || e.k === 'fire') && e.d && B.find(p => p.id === e.to); if (p && !p.dead) p.ai.hurt(e.d); }
    for (const p of B) if (!p.dead) { p.ai.step(dt, S.dir.list, all.filter(q => q.id !== p.id)); this.show(p); } else p.s = p.ai.row(); this.seen = 0;
  }
  /** 幾個人的份量：電腦算六成，怪才不會多到真人扛不住 */
  weight() { return this.room.active().reduce((n, p) => n + (p.bot ? .6 : 1), 0); }
  up(p, by) { super.up(p, by); p.ai?.back(COOP.back); }
  info() { return { k: 'wave', n: this.wave, of: this.of, st: this.phase, left: this.left(), all: this.total, sec: Math.max(0, Math.ceil(this.t)) }; }
  left() { return this.queue.length + this.sim.dir.alive(); }
  tell() { this.sim.emit(this.info()); }
  step(dt) {
    const S = this.sim, L = this.room.active(); this.time += dt; S.up = L.filter(p => !p.dead && !p.away).map(p => p.seat); S.difficulty(this.room.diff, this.weight()); this.seen = S.out.length; S.dir.update(dt); this.bots(dt, L);
    for (const p of L) if (p.dead && !p.out) { p.bleed -= dt; if (p.spare > 0 && !S.up.length && p.bleed < COOP.bleed - 3) { p.spare--; this.up(p, 0); } else if (p.bleed <= 0) this.bleed(p); }
    if (!S.up.length && !L.some(p => p.dead && !p.out && p.spare > 0)) { if (L.some(p => !p.away && !p.bot) && (this.lost += dt) > 2.5) return this.over(false); } else this.lost = 0;
    if (this.phase === 'rest') { if ((this.t -= dt) <= 0) this.next(); return; }
    const cap = 5 + Math.round((this.weight() - 1) * 1.6); if ((this.gap -= dt) <= 0 && this.queue.length && S.dir.alive() < cap) { this.gap = .7 + Math.random() * .8; this.drop(this.queue.pop()); }
    const n = this.left(); if (n !== this.told) { this.told = n; this.tell(); } if (n) return;
    if (this.wave >= this.of) return this.over(true); this.phase = 'rest'; this.t = COOP.rest; this.tell(); for (const p of L) if (p.dead) p.out ? this.room.put(p, this.def.coop[(p.id - 1) % this.def.coop.length]) : this.up(p, 0);
  }
  next() {
    const n = this.weight(), W = WAVES[this.wave++], q = []; for (const [k, c] of Object.entries(W)) for (let i = 0, m = k === 'boss' ? 1 : Math.round(c * (1 + .5 * (n - 1))); i < m; i++) q.push(k); this.queue = shuffle(q); if (W.boss) this.queue.unshift(...this.queue.splice(this.queue.indexOf('boss'), 1));   // 最重的留到最後才進來
    this.total = q.length; this.phase = 'wave'; this.gap = 0; this.told = -1; const E = shuffle(this.def.entries.map((_, i) => i)); this.open = E.slice(0, this.wave < 3 ? 2 : this.wave < 6 ? 3 : E.length); this.tell();
  }
  /** 從離玩家夠遠的入口放一隻進來 */
  drop(kind) {
    const S = this.sim, D = this.def.entries, near = i => Math.min(...S.up.map(p => dist(p.pos, D[i].at[0])), 99); let O = this.open.filter(i => near(i) > 6); if (!O.length) O = D.map((_, i) => i).sort((a, b) => near(b) - near(a)).slice(0, 2); const at = D[O[Math.random() * O.length | 0]].at, free = at.filter(q => !S.dir.list.some(f => !f.dead && dist(f.pos, q) < .8)), [x, z, yaw] = (free.length ? free : at)[Math.random() * (free.length || at.length) | 0], boss = kind === 'boss';
    const f = S.dir.spawn({ kind: boss ? 'heavy' : kind, x, z, yaw, awake: true, group: 'w', ...(boss && { hp: 900 * (1 + .4 * (this.weight() - 1)) }) }); if (boss) { f.boss = true; S.emit({ k: 'boss', f: f.nid, hp: f.max }); }
  }
  hit(p, m) {
    const f = this.sim.dir.list.find(q => q.nid === m.f && !q.dead); if (!f) return; const v = new THREE.Vector3(...m.v).normalize(); if (f.damage(m.d, m.part, v, m.i)) { p.score.k++; if (m.part === 'head') p.score.h++; this.sim.emit({ k: 'die', f: f.nid, by: p.id, part: m.part, v: m.v, i: m.i, b: m.b }); } else this.room.cast({ t: 'e', e: { k: 'hurt', f: f.nid, part: m.part, v: m.v, d: m.d } }, p);
  }
  over(win) { this.done = { win, wave: this.wave, of: this.of, time: Math.round(this.time) }; }
}
