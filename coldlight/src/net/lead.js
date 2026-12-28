// 任務合作的房主這一邊：敵兵的腦袋在這裡，跟單人模式同一份，只是同時看得到每一位玩家；發生的事經 m.emit 告訴隊友。
import * as THREE from 'three';
import { Foe, DIFF } from '../game/ai.js';
import { Seat, SquadDirector } from './squad.js';
import { Company, volley } from './bodies.js';
import { F, P } from './proto.js';
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, a2 = v => [r2(v.x), r2(v.y), r2(v.z)], a3 = v => [r3(v.x), r3(v.y), r3(v.z)], ACTS = new Set(['reload', 'melee', 'throw', 'stagger']);

class LeadFoe extends Foe {
  embody(v) { super.embody(v); const t = this.t, play = t.play; t.play = (n, ...a) => { if (ACTS.has(n)) this.dir.m.emit({ k: 'act', f: this.nid, a: n }); return play.call(t, n, ...a); }; }
  /** by：誰打的。隊友打的由 m.hit 帶進來；自己打的照單人模式的路走 */
  damage(n, part, dir, impulse, mine, blast, by = mine ? this.dir.m.me : 0) {
    if (this.dead) return false; this.blow = { by, b: r2(blast || 0) }; const dead = super.damage(n, part, dir, impulse); if (!dead && by === this.dir.m.me) this.dir.m.emit({ k: 'hurt', f: this.nid, part, v: a3(dir), d: r2(n) }); return dead;
  }
  die(dir, part, impulse) { super.die(dir, part, impulse); this.dir.m.emit({ k: 'die', f: this.nid, part, v: a3(dir), i: r2(impulse), ...(this.blow ?? { by: 0, b: 0 }) }); }
  releaseNade() { const N = this.g.combat.nades, k = N.length; super.releaseNade(); const n = N[k]; if (n) this.dir.m.emit({ k: 'fnade', o: a3(n.p), v: a3(n.v), t: n.t }); }
}

export class LeadDir extends Company(SquadDirector) {
  constructor(g, m) { super(g, g.solo.kit); this.m = m; this.sight = g.solo.sight; this.me = new Seat(m.me); this.seats = new Map(); this.up = [this.me]; this.debt = 0; this.runT = 0; if (g.input.device === 'touch') this.maxBodies = 4; }
  get bodies() { return this.solo ? this.list : [...this.list, ...this.mates]; }
  /** 任務腳本問「有沒有人走到」時看的人 */
  get party() { return this.m.aides.size ? this.up.filter(s => !this.m.aides.has(s.id)) : this.up; }
  snap(n, ps) { this.company(n, ps); const now = performance.now(); for (const [id, ...s] of ps) { if (id === this.m.me) continue; const q = this.seats.get(id) || this.seats.set(id, new Seat(id)).get(id); q.put(s, now); q.dead = !!(s[P.flags] & F.DOWN); q.away = !!(s[P.flags] & F.AWAY); } }
  lose(id) { super.lose(id); this.seats.delete(id); }
  /** 怪要多派幾成：真人隊友五成，電腦一位兩成五。電腦不算兩個人（pair）：腳本不等它，也不因為它提早觸發 */
  get load() { return .5 * (this.men - 1) + .25 * this.m.aides.size; }
  get men() { return Math.max(1, this.m.net.room.list.filter(p => !p.bot).length); }
  /** 不只一位真人：腳本會等人到齊、門關上前把落後的人帶過來 */
  get pair() { return this.men > 1; }
  spawn(o) { const f = new LeadFoe(this, o); f.nid = ++this.m.nid; if (f.kind === 'heavy') f.hp = f.max *= 1 + this.load; this.list.push(f); this.pick(f); return f; }
  /** 照 load 多派，最多加倍（手機畫得動），站在原本那隻旁邊；巡邏的、王、狙擊手和寫了 only 的不加 */
  bolster(L) {
    const k = Math.min(1, this.load); if (!k) return; for (const o of L) { if (o.kind === 'heavy' || o.kind === 'sniper' || o.patrol || o.only || o.y !== undefined) continue; this.debt += k; if (this.debt < 1) continue; const at = this.near(o.x, o.z); if (!at) continue; this.debt--; this.spawn({ ...o, x: at[0], z: at[1], ...(o.post && { post: this.near(...o.post) || o.post }) }); }
  }
  near(x, z, r = 1.25) { const N = this.g.nav; for (let i = 0; i < 8; i++) { const a = i * 2.356, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (N.walkable(X, Z) && N.clear(x, z, X, Z)) return [X, Z]; } return null; }
  alert(group, by) { const on = this.list.some(f => !f.dead && !f.awake && f.group === group); super.alert(group, by); if (on) for (const p of this.up) p.last.copy(p.pos); }
  harm(p, n, from, kind) { if (p === this.me) this.g.hurt(n, from, kind); else this.m.emit({ k: 'ow', to: p.id, d: r2(n), p: [r2(from.x), r2(from.y + 1.2), r2(from.z)], w: kind }); }
  round(m, { foe, at, snd, dmg, acc, losT = 1, hi = false }) {
    const p = foe ? foe.tp : at, { hit, to, dist } = this.roll(m, p, acc, losT, hi), d = to.clone().sub(m).normalize(), w = this.g.world.bullet(m, d, 80).hit, ok = hit && (!w || w.dist > dist - .5), k = dmg * this.diff.dmg; if (ok) p.took += k;
    const e = { k: 'fire', f: foe?.nid ?? 0, s: snd, p: a2(to), ...(ok && { to: p.id, d: r2(k * (.85 + Math.random() * .3)) }) }; this.m.emit(e); volley(this, m, e); this.lastShot = this.time;
  }
  laser(f, k) { f.aimK = k; super.laser(f, k); }
  /** 隊友開了一槍：槍聲會驚動敵兵，擦過身邊會壓制牠 */
  heard(o, d, max) { this.noise(o, 30); for (const f of this.list) if (!f.dead) f.nearMiss(o, d, max); }
  update(dt) {
    const p = this.g.player, q = this.me, D = DIFF[this.m.net.room.diff] || DIFF.normal; q.pos.copy(p.pos); q.cam.copy(p.cam); q.h = p.h; q.crouch = p.crouch; q.speed = p.speed; q.running = p.running; q.dead = p.dead;
    this.up = [q, ...(this.time < this.hush ? [] : this.seats.values())].filter(s => !s.dead && !s.away); this.diff = { ...D, tokens: D.tokens + (this.up.length - !this.pair >> 1) };   // 可以同時開火的：兩三位多一隻，四位多兩隻
    this.tend(dt); if ((this.runT -= dt) <= 0) { this.runT = .4; for (const s of this.up) if (s !== q && s.running) this.noise(s.pos, 8); }
    for (const f of this.list) { f.aimK = 0; f.sweep = null; } for (const f of this.mates) f.update(dt); super.update(dt);
  }
  clear() { super.clear(); this.debt = 0; this.seats.clear(); this.up = [this.me]; }
  /** 進場或回檢查點之後：自己的位置馬上更新；隊友回報的還是舊位置，等一下再算，才不會一開始就觸發後面的事 */
  settle() { const p = this.g.player; this.me.pos.copy(p.pos); this.me.cam.set(p.pos.x, p.pos.y + 1.62, p.pos.z); this.me.last.copy(p.pos); this.me.dead = false; this.hush = this.time + 1.2; }
  /** sweep：狙擊手看不到人時紅外線掃到的點。第四章的戰車多佔一列 */
  rows() { const L = super.rows(); for (const f of this.list) if (f.sweep && !f.dead) { const r = L.find(r => r[0] === f.nid), q = f.sweep; r[6] = r2(q.x); r[7] = r2(q.y + .16); r[8] = r2(q.z); } const B = this.g.boss; if (B?.on) L.unshift(B.row()); return L; }
}
