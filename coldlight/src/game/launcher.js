// 火箭筒：一次一發，打完放下來裝填。素材只有用得到的關卡才載入；第一人稱沿用卡賓槍那雙手（見 viewmodel.js 的 addLauncher）。
import * as THREE from 'three';
import { dynMaterial } from '../core/dynamic.js';
import { readPack } from './trooper.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = Math.PI / 180, rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const PUFF = 0, GLOW = 14, FIRE = 15, FRONT = V(0, 0, -1), SPEED = 58, DROP = 1.5, LIFE = 2.4, MAX = 6;

export async function loadLauncherKit(e, base = 'assets/weapon/') {
  const { meta, a } = await readPack(base + 'rpg.bin'), T = (n, srgb) => e.tex.get('rpg_' + n, { url: `${base}rpg_${n}.webp`, flip: false, srgb, aniso: 4 }), geo = {};
  for (const n of meta.parts) { const g = geo[n] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a[n + '_pos'], 3)); g.setAttribute('normal', new THREE.BufferAttribute(a[n + '_nor'], 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(a[n + '_uv'], 2, true)); g.setIndex(new THREE.BufferAttribute(a[n + '_idx'], 1)); g.computeBoundingSphere(); }
  return { meta, geo, src: { map: T('color', true), nor: T('normal'), orm: T('orm'), ormAO: true } };
}

export class Launcher {
  constructor(g, kit) { this.g = g; this.kit = kit; this.fly = []; this.mat = dynMaterial(g.e, { ...kit.src, tint: [.8, .8, .8] }); g.vm.addLauncher(kit); this.reset(); }
  /** 回到沒有火箭筒的狀態；給檢查點存下來的資料就照那份還原。 */
  reset(o) { for (const q of this.fly) q.m.removeFromParent(); this.fly.length = 0; this.own = !!o?.own; this.n = o?.n ?? 0; this.loaded = false; this.wait = 0; this.chamber(); this.equip(false); }
  snapshot() { return { own: this.own, n: this.own ? Math.max(2, this.total) : 0 }; }
  get total() { return this.n + (this.loaded ? 1 : 0); }
  chamber() { if (!this.loaded && this.n > 0) { this.n--; this.loaded = true; } this.g.vm.round.visible = this.loaded; }
  equip(on) { this.on = on; this.g.vm.setWeapon(on ? 'rpg' : this.g.combat?.s?.id || 'm4'); }
  /** 拿到火箭筒，附 n 發，並且直接換到手上。 */
  give(n = 2) { this.own = true; this.add(n); this.chamber(); if (!this.on) this.swap(); }
  add(n) { const k = Math.min(n, MAX - this.total); this.n += Math.max(0, k); return Math.max(0, k); }
  swap() {
    const { g } = this; if (!this.own || g.combat.busy) return; if (!this.on && !this.total) { g.hud.toast('沒有火箭彈'); g.audio.play('ui_deny'); return; } g.vm.play('holster'); g.audio.play('cloth', { gain: .7 });
  }
  onAct(ev) {
    const { g } = this; if (ev === 'swap') { this.equip(!this.on); if (this.on) this.chamber(); g.vm.play('draw'); g.audio.play('weapon_draw', { gain: .8 }); }
    else if (ev === 'rocket_in') g.audio.play('sniper_bolt_open', { gain: .7 }); else if (ev === 'rocket_full') { this.chamber(); g.audio.play('lmg_mag_in', { gain: .9 }); }
  }
  /** 拿在手上時每格呼叫：扣扳機、自動裝填，全打完就換回卡賓槍。 */
  trigger(dt, io) {
    const { g } = this, busy = g.combat.busy; if (busy) return; if (io.fireHit && !g.player.running) { if (this.loaded) { this.fire(); return; } if (!this.n) { g.audio.play('carbine_dry'); g.hud.toast('火箭彈用完了'); this.swap(); return; } }
    if (!this.loaded && (this.wait -= dt) <= 0) { if (this.n) g.vm.play('rpg_reload', g.combat.s.reload); else this.swap(); }
  }
  fire() {
    const { g } = this, { vm, player: p, audio, e } = g, q = e.cam.quaternion; this.loaded = false; this.wait = .55; vm.round.visible = false; g.stats.shots++;
    // 彈頭從畫面上看到的筒口飛出，朝準星指的那一點去；筒口已經伸進掩體時改從鏡頭前出發
    let o = vm.muzzleWorld(e.cam); const w = V().subVectors(o, p.cam), l = w.length(); if (g.world.cast(p.cam, w.multiplyScalar(1 / l), l + .15, false)) o = V().copy(p.cam).addScaledVector(p.fwd, .15);
    const h = g.world.bullet(p.cam, p.fwd, 90).hit, tk = g.boss?.on ? g.boss.m.raycast(p.cam, p.fwd, 90) : null, L = Math.max(5, Math.min(h?.dist ?? 90, tk?.dist ?? 90)), d = V().copy(p.cam).addScaledVector(p.fwd, L).sub(o).normalize(), sp = (1 - p.ads) * 1.1 * D, a = rnd(6.283); d.add(V(Math.cos(a) * sp, Math.sin(a) * sp, 0).applyQuaternion(q)).normalize();
    const r = this.shell(o, d); g.match?.rocket(r); p.kick(2.3, rnd(-.5, .5)); p.shake(.42); vm.kick(2.1); g.dir.noise(p.pos, 45); g.pad?.(.6, .9);
    audio.play('gun_shotgun_self', { gain: .9 }); audio.play('tank_fire_far', { gain: .55 }); audio.play('steam_burst', { gain: .5, delay: .03 }); this.blast(o, p.fwd, V().copy(p.cam).addScaledVector(p.fwd, -.7).add(V(.16, -.08, 0).applyQuaternion(q)));
  }
  shell(o, d) { const m = new THREE.Mesh(this.kit.geo.round, this.mat); m.frustumCulled = false; this.g.e.scene.add(m); const q = { m, p: o.clone(), d, v: SPEED, t: 0, puff: 0 }; this.fly.push(q); return q; }
  /** 隊友打的一發：樣子一樣，炸在哪裡、傷到誰由他那邊回報 */
  launch(o, d, by, key) { const { g } = this, at = { pos: o }; Object.assign(this.shell(o, d.normalize()), { by, key }); g.dir.noise(o, 45); g.audio.play('gun_shotgun_self', { ...at, gain: .9 }); g.audio.play('tank_fire_far', { ...at, gain: .55 }); g.audio.play('steam_burst', { ...at, gain: .5, delay: .03 }); this.blast(o, d, V().copy(o).addScaledVector(d, -1.1)); }
  land(key, p) { const i = this.fly.findIndex(q => q.key === key); if (i < 0) return; const [q] = this.fly.splice(i, 1); q.m.removeFromParent(); this.burst(p, { mine: false, by: q.by }); }
  burst(p, o) { this.g.combat.explode(p, { r: 5, dmg: 280, hurt: .7, ...o }); this.g.level.trees?.blast(p, 1.9, () => {}); }
  /** 筒口的火、前後兩團煙、地上的土。o 是筒口、fwd 是方向、back 是筒尾 */
  blast(o, fwd, back) {
    const { fx, e } = this.g, f = e.S.uInvEv.value, k = fx.flash;
    fx.light(o, [1, .6, .3], 9 * f * k, 13, .09); for (let i = 0; i < 2; i++) fx.add({ x: o.x + fwd.x * (.05 + i * .14), y: o.y + fwd.y * (.05 + i * .14), z: o.z + fwd.z * (.05 + i * .14), life: .055, s0: .13 + i * .05, s1: .24 + i * .10, c: [6 * f * k, 3.4 * f * k, 1.3 * f * k], add: .9, f: 6 + (Math.random() * 4 | 0), w: rnd(-3, 3), soft: -1 });
    const puff = (s, dir, v, n, c, al, s1) => { for (let i = 0; i < n; i++) { const u = rnd(.15, 1) * v; fx.add({ x: s.x, y: s.y, z: s.z, vx: dir.x * u + rnd(-.9, .9), vy: dir.y * u + rnd(-.3, .8), vz: dir.z * u + rnd(-.9, .9), drag: 3.2, g: -.06, life: rnd(1.1, 2.8), s0: .10, s1: rnd(.6, 1) * s1, ease: true, c, a: rnd(.5, 1) * al, f: PUFF + (Math.random() * 6 | 0), lit: 1, w: rnd(-.8, .8), soft: .3 }); } };
    puff(back, V().copy(fwd).negate(), 11, 16, [.52, .50, .47], .42, 1.7); puff(o, fwd, 5, 9, [.55, .53, .50], .26, 1.0); const y = fx.floorAt(back.x, back.z); puff(V(back.x, y + .12, back.z), V().copy(fwd).negate().setY(.12), 7, 9, [.26, .22, .17], .32, 1.5);
  }
  /** 飛行中的彈頭 */
  step(dt) {
    const { g } = this, { fx } = g, f = g.e.S.uInvEv.value;
    for (let i = this.fly.length; i--;) {
      const q = this.fly[i]; q.t += dt; if (q.wait !== undefined) { if ((q.wait -= dt) < 0) this.fly.splice(i, 1); continue; } q.d.y -= DROP * dt / q.v; q.d.normalize(); const L = q.v * dt; let best = L + .08, tk = null, hit = false; const h = g.world.bullet(q.p, q.d, best).hit; if (h) { best = h.dist; hit = true; } const b = g.boss?.on ? g.boss.m.raycast(q.p, q.d, best) : null; if (b) { best = b.dist; tk = b; hit = true; } for (const s of g.dir.list) { if (s.dead) continue; const r = s.t.raycast(q.p, q.d, best); if (r && r.dist < best) { best = r.dist; tk = null; hit = true; } }
      if ((hit || q.t > LIFE) && q.key) { q.wait = 1; q.m.removeFromParent(); continue; } if (hit || q.t > LIFE) { this.fly.splice(i, 1); q.m.removeFromParent(); q.p.addScaledVector(q.d, Math.max(0, (hit ? best : L) - .10)); g.match?.landed(q); this.burst(q.p, { mine: true, direct: !!tk }); if (tk) g.boss.rocket(tk, q.d); continue; }
      const s = V().copy(q.p); q.p.addScaledVector(q.d, L); q.m.position.copy(q.p); q.m.quaternion.setFromUnitVectors(FRONT, q.d); q.m.rotateZ(q.t * 9); q.m.updateMatrixWorld(true);
      const tail = V().copy(q.p).addScaledVector(q.d, .02); fx.add({ x: tail.x, y: tail.y, z: tail.z, life: .02, s0: .34, s1: .34, c: [9 * f, 5 * f, 2 * f], add: 1, f: GLOW, hold: .99, soft: .1 }); fx.add({ x: tail.x, y: tail.y, z: tail.z, life: .05, s0: .13, s1: .06, c: [30 * f, 17 * f, 7 * f], add: .9, f: FIRE, w: rnd(-5, 5), soft: .1 }); fx.light(tail, [1, .55, .22], 7 * f, 9, .03);
      q.puff += L; while (q.puff > .30) { q.puff -= .30; const u = 1 - q.puff / L; fx.add({ x: s.x + q.d.x * L * u, y: s.y + q.d.y * L * u, z: s.z + q.d.z * L * u, vx: rnd(-.2, .2), vy: rnd(0, .25), vz: rnd(-.2, .2), drag: 1, life: rnd(.7, 1.7), s0: .07, s1: rnd(.28, .52), ease: true, c: [.55, .53, .50], a: rnd(.2, .36), f: PUFF + (Math.random() * 6 | 0), lit: 1, w: rnd(-.8, .8), soft: .15 }); }
    }
  }
  /** 放在場景裡給人撿的樣子；parts 只要彈頭就給 ['round']。 */
  prop(parts = ['tube', 'round']) { const o = new THREE.Group(); for (const n of parts) { const m = new THREE.Mesh(this.kit.geo[n], this.mat); m.frustumCulled = false; o.add(m); } return o; }
}
