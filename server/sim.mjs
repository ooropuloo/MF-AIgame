// 伺服器端的戰場：沒有畫面，只有碰撞、導航和敵兵的腦袋。敵兵程式就是單人模式那一份（src/game/ai.js）。
import * as THREE from 'three';
import { readFileSync, existsSync } from 'node:fs'; import { resolve } from 'node:path';
import { initPhysics } from '../src/core/physics.js';
import { Nav } from '../src/game/nav.js';
import { World } from '../src/game/world.js';
import { Director, DIFF } from '../src/game/ai.js';
import { KINDS } from '../src/net/proto.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), nop = () => {}, r2 = v => Math.round(v * 100) / 100, ROOT = resolve(import.meta.dirname, '..');

/** 替身：敵兵程式會叫模型擺姿勢、開火、換彈，這裡只把動作記下來轉告玩家。 */
class Body {
  constructor(kind) { this.kind = kind; this.root = { position: V(), rotation: { y: 0 }, traverse: nop, visible: true }; this.eyes = { visible: true }; this.asleep = true; this.acts = []; this.low = 0; }
  update(dt, o) { this.low = o.crouch; } setLod() {} hit() {} dispose() {} fire() {} die() {}
  play(n) { this.acts.push(n); }
  at(o, f, r, h) { const y = this.root.rotation.y, s = Math.sin(y), c = Math.cos(y), p = this.root.position; return o.set(p.x + s * f - c * r, p.y + h, p.z + c * f + s * r); }
  muzzle(o) { return this.at(o, .78, .10, this.low > .5 ? .98 : 1.42); }
  joint(n, o) { return this.at(o, .25, .22, this.low > .5 ? 1.0 : 1.5); }
}
/** 給敵兵程式看的玩家：位置與姿勢由手機回報 */
export class Seat {
  constructor(id) { this.id = id; this.pos = V(); this.cam = V(); this.last = V(); this.anchor = V(); this.h = 1.74; this.crouch = 0; this.speed = 0; this.running = false; this.dead = false; this.took = 0; this.still = 0; this.seenAt = -99; this.at = 0; }
  put(s, now) {
    const [x, y, z, , , c, fl] = s, dt = (now - this.at) / 1000; if (this.at && dt > .01 && dt < 1) this.speed += (Math.min(8, Math.hypot(x - this.pos.x, z - this.pos.z) / dt) - this.speed) * .5; this.at = now;
    this.pos.set(x, y, z); this.crouch = c; this.h = 1.74 - .62 * c; this.cam.set(x, y + 1.62 - .64 * c, z); this.running = !!(fl & 2);
  }
}

export class NetDirector extends Director {
  constructor(sim) { super(sim, { create: o => new Body(o.variant) }); this.sim = sim; this.sight = 60; this.nid = 0; this.maxBodies = 0; }
  get crowd() { return this.sim.up; }
  render() {}
  spawn(o) { const f = super.spawn(o); f.nid = ++this.nid; f.shown = 0; if (!f.tgt) this.pick(f); return f; }
  /** 找最近的人打，但不要全部擠去同一個人；看得到的目標不輕易換，看不到就改打近的（不然會從別人身邊擠過去）。 */
  pick(f) {
    let b = null, bs = 1e9; for (const p of this.sim.up) { let n = 0; for (const q of this.list) if (q !== f && !q.dead && q.tgt === p) n++; const d = Math.hypot(p.pos.x - f.pos.x, p.pos.z - f.pos.z), s = d - (p === f.tgt && f.los ? Math.min(4, d * .35) : 0) + n * 1.1; if (s < bs) { bs = s; b = p; } }
    if (b) { if (f.tgt !== b) { f.los = false; f.losT = 0; } f.tgt = b; } else f.tgt ||= this.sim.none;
  }
  seen(pos, p) { p.last.copy(pos); p.seenAt = this.time; this.lastSeen = this.time; }
  alert(group) { for (const f of this.list) if (!f.dead && !f.awake) f.wake(.2); }
  noise() {}
  warm(dt) { if ((this.warmT = (this.warmT ?? 0) - dt) > 0) return; this.warmT = 1; for (const p of this.sim.up) if (this.time - p.seenAt > 3) p.last.lerp(p.pos, .7); }
  harm(p, n, from, kind) { this.sim.emit({ k: 'ow', to: p.id, d: r2(n), p: [r2(from.x), r2(from.y + 1.2), r2(from.z)], w: kind }); }
  round(m, { foe, snd, dmg, acc, losT = 1 }) {
    const p = foe.tp, { hit, to, dist } = this.roll(m, p, acc, losT, false), d = V().subVectors(to, m).normalize(), h = this.g.world.cast(m, d, 80), ok = hit && (!h || h.dist > dist - .5); let n = 0; if (ok) { n = dmg * this.diff.dmg * (.85 + Math.random() * .3); p.took += dmg * this.diff.dmg; }
    this.sim.emit({ k: 'fire', f: foe.nid, s: snd, p: [r2(to.x), r2(to.y), r2(to.z)], ...(ok && { to: p.id, d: r2(n) }) });
  }
  wantNade(f) { return this.nades && this.nadeCd <= 0 && (f.tgt?.still ?? 0) > 4 && f.kind === 'rifle' && f.d > 5 && f.d < 15 && f.lostT > .8; }
  laser(f, k) { f.aimK = k; }
  onDeath(f) { this.sim.onDown?.(f); f.gone = true; }
  update(dt) {
    this.time += dt; this.grace -= dt; this.nadeCd -= dt; this.warm(dt); for (const p of this.sim.up) { p.took = Math.max(0, p.took - this.diff.cap * dt); if (p.pos.distanceTo(p.anchor) > 1.8) { p.anchor.copy(p.pos); p.still = 0; } else p.still += dt; }
    for (const f of this.list) { f.aimK = 0; f.update(dt); if (f.t.acts.length) { for (const a of f.t.acts) this.sim.emit({ k: 'act', f: f.nid, a }); f.t.acts.length = 0; } }
    for (const t of this.tokens) if (t.dead || !t.awake || (!t.los && t.lostT > 1)) this.tokens.delete(t); for (let i = this.list.length; i--;) if (this.list[i].gone) { this.list[i].dispose(); this.list.splice(i, 1); }
  }
  /** 每隻一列，欄位順序見 proto.js 的 E */
  rows() { return this.list.filter(f => !f.dead).map(f => [f.nid, KINDS.indexOf(f.kind), r2(f.pos.x), r2(f.pos.y), r2(f.pos.z), r2(f.yaw), r2(f.look.x), r2(f.look.y), r2(f.look.z), r2(f.reloadT > 0 ? .2 : f.aimW || 0), r2(f.crouch), Math.ceil(f.hp), r2(f.aimK || 0)]); }
}

const metas = new Map(), DIRS = process.env.COLD_DEV ? ['public', 'dist'] : ['dist', 'public'];   // 開發時讀還沒打包的關卡
function meta(id) { let m = metas.get(id); const p = DIRS.map(d => resolve(ROOT, d, 'assets/levels', id, 'level.json')).find(existsSync); if (!m || m.p !== p) metas.set(id, m = { p, j: JSON.parse(readFileSync(p, 'utf8')) }); return m.j; }

export class Sim {
  static async open(id) { const s = new Sim(); s.phys = await initPhysics(); s.build(meta(id)); return s; }
  build(m) {
    this.meta = m; this.gates = new Map(); for (const c of m.colliders) { const k = this.phys.addStaticBox({ c: c.c, h: c.h, q: c.q, surface: c.s }); if (c.t?.startsWith('gate:')) { const n = c.t.slice(5); this.gates.set(n, [...(this.gates.get(n) || []), k]); } } this.phys.world.step();
    this.nav = new Nav(m); this.world = new World({ meshes: [], meta: m }, this.phys);
    this.e = { scene: { add: nop } }; this.audio = { play: nop, gun: nop, step: nop, impact: nop }; this.fx = {}; this.combat = { spawnNade: (o, v, t) => this.emit({ k: 'fnade', o: o.toArray().map(r2), v: v.toArray().map(r2), t }) };
    this.none = new Seat(0); this.none.dead = true; this.burnt = []; this.up = []; this.out = []; this.dir = new NetDirector(this);
  }
  get player() { return this.up[0] || this.none; }
  surfaceAt() { return 'concrete'; }
  emit(e) { this.out.push(e); }
  /** 油桶炸掉後不再擋視線，也不再擋路 */
  burst(n) { for (const c of this.gates.get(n) || []) this.phys.removeStatic(c); if (this.gates.delete(n)) this.burnt.push(n); this.nav.drum(n, false); this.phys.world.step(); }
  difficulty(d, n) { const D = DIFF[d] || DIFF.normal; this.dir.diff = { ...D, tokens: D.tokens + Math.ceil((n - 1) * 1.25) }; }
  close() { this.dir.clear(); this.phys.world.free(); }
}
