// 伺服器端的戰場：沒有畫面，只有碰撞、導航和敵兵的腦袋。敵兵程式就是單人模式那一份（src/game/ai.js）。
import * as THREE from 'three';
import { meta } from '#maps';
import { initPhysics } from '../src/core/physics.js';
import { Nav } from '../src/game/nav.js';
import { World } from '../src/game/world.js';
import { DIFF } from '../src/game/ai.js';
import { Seat, SquadDirector } from '../src/net/squad.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), nop = () => {}, r2 = v => Math.round(v * 100) / 100;

/** 替身：敵兵程式會叫模型擺姿勢、開火、換彈，這裡只把動作記下來轉告玩家。 */
class Body {
  constructor(kind) { this.kind = kind; this.root = { position: V(), rotation: { y: 0 }, traverse: nop, visible: true }; this.eyes = { visible: true }; this.asleep = true; this.acts = []; this.low = 0; }
  update(dt, o) { this.low = o.crouch; } setLod() {} hit() {} dispose() {} fire() {} die() {}
  play(n) { this.acts.push(n); }
  at(o, f, r, h) { const y = this.root.rotation.y, s = Math.sin(y), c = Math.cos(y), p = this.root.position; return o.set(p.x + s * f - c * r, p.y + h, p.z + c * f + s * r); }
  muzzle(o) { return this.at(o, .78, .10, this.low > .5 ? .98 : 1.42); }
  joint(n, o) { return this.at(o, .25, .22, this.low > .5 ? 1.0 : 1.5); }
}
export { Seat };

export class NetDirector extends SquadDirector {
  constructor(sim) { super(sim, { create: o => new Body(o.variant) }); this.sim = sim; this.sight = 60; this.nid = 0; this.maxBodies = 0; }
  get up() { return this.sim.up; }
  render() {}
  spawn(o) { const f = super.spawn(o); f.nid = ++this.nid; f.shown = 0; if (!f.tgt) this.pick(f); return f; }
  alert(group) { for (const f of this.list) if (!f.dead && !f.awake) f.wake(.2); }
  noise() {}
  harm(p, n, from, kind) { this.sim.emit({ k: 'ow', to: p.id, d: r2(n), p: [r2(from.x), r2(from.y + 1.2), r2(from.z)], w: kind }); }
  round(m, { foe, snd, dmg, acc, losT = 1 }) {
    const p = foe.tp, { hit, to, dist } = this.roll(m, p, acc, losT, false), d = V().subVectors(to, m).normalize(), h = this.g.world.cast(m, d, 80), ok = hit && (!h || h.dist > dist - .5); let n = 0; if (ok) { n = dmg * this.diff.dmg * (.85 + Math.random() * .3); p.took += dmg * this.diff.dmg; }
    this.sim.emit({ k: 'fire', f: foe.nid, s: snd, p: [r2(to.x), r2(to.y), r2(to.z)], ...(ok && { to: p.id, d: r2(n) }) });
  }
  laser(f, k) { f.aimK = k; }
  onDeath(f) { this.sim.onDown?.(f); f.gone = true; }
  update(dt) {
    this.time += dt; this.grace -= dt; this.nadeCd -= dt; this.warm(dt); this.tend(dt);
    for (const f of this.list) { f.aimK = 0; f.update(dt); if (f.t.acts.length) { for (const a of f.t.acts) this.sim.emit({ k: 'act', f: f.nid, a }); f.t.acts.length = 0; } }
    for (const t of this.tokens) if (t.dead || !t.awake || (!t.los && t.lostT > 1)) this.tokens.delete(t); for (let i = this.list.length; i--;) if (this.list[i].gone) { this.list[i].dispose(); this.list.splice(i, 1); }
  }
}

export class Sim {
  /** ajar：一開場就打開的門（關卡檔的 open） */
  static async open(id, ajar) { const s = new Sim(); s.phys = await initPhysics(); s.build(meta(id)); for (const n in ajar) { for (const c of s.gates.get(n) || []) s.phys.removeStatic(c); s.gates.delete(n); } s.phys.world.step(); return s; }
  build(m) {
    this.meta = m; this.gates = new Map(); for (const c of m.colliders) { const k = this.phys.addStaticBox({ c: c.c, h: c.h, q: c.q, surface: c.s }); if (c.t?.startsWith('gate:')) { const n = c.t.slice(5); this.gates.set(n, [...(this.gates.get(n) || []), k]); } } this.phys.world.step();
    this.nav = new Nav(m); this.world = new World({ meshes: [], meta: m }, this.phys);
    this.e = { scene: { add: nop } }; this.audio = { play: nop, gun: nop, step: nop, impact: nop }; this.fx = {}; this.combat = { spawnNade: (o, v, t) => this.emit({ k: 'fnade', o: o.toArray().map(r2), v: v.toArray().map(r2), t }) };
    this.burnt = []; this.up = []; this.out = []; this.dir = new NetDirector(this);
  }
  get player() { return this.up[0] || this.dir.none; }
  surfaceAt() { return 'concrete'; }
  emit(e) { this.out.push(e); }
  /** 油桶炸掉後不再擋視線，也不再擋路 */
  burst(n) { for (const c of this.gates.get(n) || []) this.phys.removeStatic(c); if (this.gates.delete(n)) this.burnt.push(n); this.nav.drum(n, false); this.phys.world.step(); }
  difficulty(d, n) { const D = DIFF[d] || DIFF.normal; this.dir.diff = { ...D, tokens: D.tokens + Math.ceil((n - 1) * 1.25) }; }
  close() { this.dir.clear(); this.phys.world.free(); }
}
