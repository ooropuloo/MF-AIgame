// 對戰：各自為戰或分兩隊（room.split），先到分數或時間到就結束。命中由開槍的人判定，傷害表由這裡決定。
import * as THREE from 'three';
import { ruleOf, DUEL, SIDEARM } from '../src/net/proto.js'; import { Rival } from '../src/net/rival.js'; import { METEOR } from '../src/game/meteor.js'; import { HYDRA, KIND } from '../src/game/hydra.js';
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export class Duel {
  constructor(room, sim, def) { this.room = room; this.sim = sim; this.def = def; this.split = !!room.split; this.pts = [0, 0]; this.R = ruleOf(def); this.goal = this.split ? this.R.team : this.R.score; this.t = this.R.sec; this.wait = 4; this.used = []; this.time = 0; this.spells = []; this.watch = def.spawns.map(q => [q[0], q[1]]); }
  /** 這兩個人打不打得到對方 */
  foe(a, b) { return a !== b && !(this.split && a.side === b.side); }
  join(p) { p.dead = p.out = false; p.guard = this.R.guard + this.wait; p.score ??= { k: 0, h: 0, d: 0, r: 0 }; p.heardN = null; p.mark ??= { id: p.id, pos: p.seat.pos, eye: o => o.copy(p.seat.cam), get speed() { return p.seat.speed; }, get dead() { return p.dead || !p.loaded; }, get dormant() { return p.guard > 0 || p.away; } }; const at = this.place(p); if (p.bot) this.brain(p, at); return { at, wave: this.info() }; }
  // ------------------------------------------------------------ 電腦對手（腦袋在 src/net/rival.js）
  brain(p, at) {
    const S = this.sim; p.ai = new Rival(p.seat, { nav: S.nav, world: S.world, watch: this.watch }, { hit: (f, part, v, b) => this.hit(p, { to: f.id, part, b }), down: (by, part) => { this.down(p, { by, part }); p.seat.dead = true; }, play: a => S.emit({ k: 'pact', id: p.id, a }) }, this.def.rule === 'snipe'); p.ai.level = this.room.diff; p.ai.reset(at); this.show(p);
  }
  show(p) { p.s = p.ai.row(); p.seat.put(p.s, performance.now()); }
  /** 電腦看到的對手：重生保護中的、切出去的不打 */
  bots(dt, L) {
    const B = L.filter(p => p.bot && p.ai); if (!B.length) return; const all = L.map(p => p.mark);
    for (const p of L) { const n = p.s?.[7] ?? 0; if (n > (p.heardN ?? n)) for (const b of B) if (this.foe(b, p) && !b.dead) b.ai.hear(p.mark); p.heardN = n; }
    for (const p of B) if (!p.dead) { p.ai.step(dt, L.filter(q => this.foe(p, q)).map(q => q.mark), all.filter(q => q !== p.mark)); this.show(p); } else p.s = p.ai.row(); this.cast(dt, B);
  }
  /** 炸藥和法術打到真人由他自己的裝置算；電腦沒有裝置，在這裡照同一套數字算 */
  wound(q, by, d, at) { if (this.wait > 0 || q.dead || q.guard > 0 || by && !this.foe(q, by)) return; q.ai.hurt(d, by?.mark, 'torso', at); }
  blast(by, [x, y, z], r = 6.2, hurt = 1, B = this.room.active().filter(p => p.bot && p.ai)) {
    const S = this.sim, o = new THREE.Vector3(x, Math.max(y, S.nav.height(x, z) + .1) + .3, z), c = new THREE.Vector3(); for (const q of B) { const s = q.seat; c.set(s.pos.x, s.pos.y + s.h * .6, s.pos.z); const d = c.distanceTo(o); if (d < r * .9 && (S.world.sees(o, c, .1) || S.world.sees(o, s.cam, .1))) this.wound(q, by, 85 * hurt * DUEL.blast * (1 - d / (r * .9)) ** .8, o); }
  }
  spell(by, e) { const [x, y, z] = e.p; if (e.k === 'hyd') { for (const s of this.spells) if (s.by === by && s.k === 'hyd') s.t = 99; } this.spells.push({ k: e.k, by, p: new THREE.Vector3(x, y, z), el: e.el, t: 0, n: 0, tick: 0, cd: [.5, .9, 1.3] }); }
  cast(dt, B) {
    const S = this.sim, c = new THREE.Vector3(); for (const q of B) if (q.sick?.left > 0 && !q.dead && (q.sick.t -= dt) <= 0) { q.sick.t = .5; q.sick.left--; this.wound(q, q.sick.by, 8 * HYDRA.foe * DUEL.blast); } else if (q.dead) q.sick = null;
    for (const s of this.spells) { s.t += dt; const p = s.p;
      if (s.k === 'met') { const h = s.t - METEOR.tell; if (h < 0) continue; if (!s.n) { s.n = 1; this.blast(s.by, p.toArray(), METEOR.blast, .85, B); } while (s.n <= METEOR.rain && h > s.n / METEOR.rain * METEOR.span) { s.n++; const a = Math.random() * 6.283, r = METEOR.R * Math.sqrt(Math.random()); this.blast(s.by, [p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r], METEOR.bit[1], .2, B); } if ((s.tick -= dt) <= 0) { s.tick = METEOR.tick; for (const q of B) if (flat(q.seat.pos, p) < METEOR.R && Math.abs(q.seat.pos.y - p.y) < 1.2) this.wound(q, s.by, METEOR.foe * METEOR.tick * DUEL.blast, p); } }
      else { const o = c.set(p.x, p.y + 1.6, p.z), L = B.filter(q => this.foe(q, s.by) && !q.dead && flat(q.seat.pos, p) < HYDRA.see && S.world.sees(o, q.seat.cam, .1)).sort((a, b) => flat(a.seat.pos, p) - flat(b.seat.pos, p)).slice(0, 3); for (let i = 0; i < 3; i++) if ((s.cd[i] -= dt) <= 0 && L.length) { s.cd[i] = HYDRA.every; const q = L[i % L.length]; if (Math.random() < .8) { this.wound(q, s.by, KIND[s.el].dmg * HYDRA.foe * DUEL.blast); if (s.el === 1) q.sick = { left: 6, t: .5, by: s.by }; } } }
    }
    this.spells = this.spells.filter(s => s.t < (s.k === 'met' ? METEOR.tell + METEOR.burn : HYDRA.life));
  }
  info() { return { k: 'board', sec: Math.ceil(this.t), wait: Math.max(0, Math.ceil(this.wait)), of: this.goal, ...(this.split && { pts: this.pts }), s: [...this.room.players.values()].map(p => [p.id, p.score?.k || 0, p.score?.d || 0]) }; }
  /** 重生點：分隊時地圖有分邊（def.half）就只用自己那邊的，沒分邊就靠近隊友。離對手越遠越好，看得到人的盡量不用（隔著中庭那麼遠就沒關係），剛用過的也不用 */
  place(me) {
    const S = this.sim, N = this.room.active().filter(p => p !== me && !p.dead && p.seat.placed), O = N.filter(p => this.foe(p, me)).map(p => p.seat), M = N.filter(p => !this.foe(p, me)).map(p => p.seat), half = this.split && this.def.half, a = new THREE.Vector3(); let b = null, bs = -1e9;
    this.def.spawns.forEach((q, i) => { if (half && half(q) !== me.side) return; const y = S.nav.height(q[0], q[1]); a.set(q[0], y + 1.5, q[1]); let s = Math.random() * 3 - (this.used.includes(i) ? 7 : 0), n = 30; for (const p of O) { const d = Math.hypot(p.pos.x - q[0], p.pos.z - q[1]); n = Math.min(n, d); if (S.world.sees(p.cam, a, .1)) s -= d > 30 ? 4 : 12; } s += Math.min(n, this.R.far || 18); if (M.length) { const d = Math.min(...M.map(p => Math.hypot(p.pos.x - q[0], p.pos.z - q[1]))); s -= d < 1.5 ? 20 : half ? 0 : Math.min(d, 20) * .5; } if (s > bs) { bs = s; b = i; } });
    const q = this.def.spawns[b], y = S.nav.height(q[0], q[1]); me.seat.pos.set(q[0], y, q[1]); me.seat.cam.set(q[0], y + 1.62, q[1]); me.seat.placed = true;   // 先記下來，同一刻進場的下一個人才避得開
    this.used = [b, ...this.used].slice(0, 4); return q;
  }
  step(dt) {
    this.time += dt; if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.sim.emit(this.info()); } else this.t -= dt; this.sim.dir.time += dt; for (const p of this.room.active()) { p.guard = Math.max(0, (p.guard || 0) - dt); if (p.dead && (p.bleed -= dt) <= 0) { p.dead = false; p.guard = this.R.guard; this.room.put(p, this.place(p)); if (p.ai) this.show(p); } } this.bots(dt, this.room.active());
    if (this.t <= 0 || (this.split ? Math.max(...this.pts) >= this.goal : [...this.room.players.values()].some(p => p.score?.k >= this.goal))) this.done = { time: Math.round(this.time), ...(this.split && { pts: this.pts }) };
  }
  hit(p, m) { const q = this.room.players.get(m.to); if (this.wait > 0 || !q || !this.foe(p, q) || q.dead || p.dead || q.guard > 0 || q.away) return; const T = (this.def.rule !== 'snipe' && SIDEARM[m.w]) || this.R.dmg, d = m.b ? this.R.melee : T[m.part] || T.torso; this.sim.emit({ k: 'ow', to: q.id, by: p.id, d, part: m.part, p: [p.seat.pos.x, p.seat.cam.y, p.seat.pos.z], w: m.b ? 'melee' : m.w === 2 && T !== this.R.dmg ? 'fire' : 'bullet' }); if (q.ai) { q.ai.hurt(d, p.mark, m.part || 'torso'); } }
  down(p, m) { if (p.dead) return; p.dead = true; p.bleed = this.R.back; p.score.d++; let q = this.room.players.get(m.by); if (q && q !== p && !this.foe(q, p)) q = null; if (q && q !== p) { q.score.k++; if (this.split) this.pts[q.side]++; if (m.part === 'head') q.score.h++; } this.sim.emit({ k: 'frag', id: p.id, by: q ? q.id : 0, part: m.part, sec: this.R.back }); this.sim.emit(this.info()); }
  revive() {}
}
