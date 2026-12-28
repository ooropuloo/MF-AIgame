// 對戰：各自為戰，先到分數或時間到就結束。命中由開槍的人判定，傷害表由這裡決定。
import * as THREE from 'three';
import { ruleOf } from '../src/net/proto.js';
export class Duel {
  constructor(room, sim, def) { this.room = room; this.sim = sim; this.def = def; this.R = ruleOf(def); this.t = this.R.sec; this.wait = 4; this.used = []; this.time = 0; }
  join(p) { p.dead = p.out = false; p.guard = this.R.guard + this.wait; p.score ??= { k: 0, h: 0, d: 0, r: 0 }; const at = this.place(p); return { at, wave: this.info() }; }
  info() { return { k: 'board', sec: Math.ceil(this.t), wait: Math.max(0, Math.ceil(this.wait)), of: this.R.score, s: [...this.room.players.values()].map(p => [p.id, p.score?.k || 0, p.score?.d || 0]) }; }
  /** 重生點：離別人越遠越好，看得到人的盡量不用，剛用過的也不用 */
  place(me) {
    const S = this.sim, O = this.room.active().filter(p => p !== me && !p.dead && p.seat.placed).map(p => p.seat), a = new THREE.Vector3(); let b = null, bs = -1e9;
    this.def.spawns.forEach((q, i) => { const y = S.nav.height(q[0], q[1]); a.set(q[0], y + 1.5, q[1]); let s = Math.random() * 3 - (this.used.includes(i) ? 7 : 0), n = 30; for (const p of O) { n = Math.min(n, Math.hypot(p.pos.x - q[0], p.pos.z - q[1])); if (S.world.sees(p.cam, a, .1)) s -= 12; } s += Math.min(n, this.R.far || 18); if (s > bs) { bs = s; b = i; } });
    const q = this.def.spawns[b], y = S.nav.height(q[0], q[1]); me.seat.pos.set(q[0], y, q[1]); me.seat.cam.set(q[0], y + 1.62, q[1]); me.seat.placed = true;   // 先記下來，同一刻進場的下一個人才避得開
    this.used = [b, ...this.used].slice(0, 4); return q;
  }
  step(dt) {
    this.time += dt; if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.sim.emit(this.info()); } else this.t -= dt; this.sim.dir.time += dt; for (const p of this.room.active()) { p.guard = Math.max(0, (p.guard || 0) - dt); if (p.dead && (p.bleed -= dt) <= 0) { p.dead = false; p.guard = this.R.guard; this.room.put(p, this.place(p)); } }
    if (this.t <= 0 || [...this.room.players.values()].some(p => p.score?.k >= this.R.score)) this.done = { time: Math.round(this.time) };
  }
  hit(p, m) { const q = this.room.players.get(m.to); if (this.wait > 0 || !q || q === p || q.dead || p.dead || q.guard > 0 || q.away) return; const d = m.b ? this.R.melee : this.R.dmg[m.part] || this.R.dmg.torso; this.sim.emit({ k: 'ow', to: q.id, by: p.id, d, part: m.part, p: [p.seat.pos.x, p.seat.cam.y, p.seat.pos.z], w: m.b ? 'melee' : 'bullet' }); }
  down(p, m) { if (p.dead) return; p.dead = true; p.bleed = this.R.back; p.score.d++; const q = this.room.players.get(m.by); if (q && q !== p) { q.score.k++; if (m.part === 'head') q.score.h++; } this.sim.emit({ k: 'frag', id: p.id, by: q ? q.id : 0, part: m.part, sec: this.R.back }); this.sim.emit(this.info()); }
  revive() {}
}
