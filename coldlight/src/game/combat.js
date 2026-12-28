import * as THREE from 'three';
import { dynMaterial } from '../core/dynamic.js';
import { Meteor } from './meteor.js';
import { Hydra, magic } from './hydra.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), D = Math.PI / 180;
/** 卡賓槍基準值；升級只改這份的副本。 */
export const CARBINE = { mag: 30, reserve: 150, max: 210, rpm: 760, dmg: 34, head: 3.1, arm: .72, leg: .72, hip: 1.45, sight: .045, recoil: 1, reload: 1, adsTime: .19, pierce: 0, nades: 3, nadeMax: 4 };
/** 拉栓狙擊槍：一次一發，打完拉一次槍機；plain＝沒有手榴彈和法術。傷害只在單獨試玩時有用，對戰由伺服器的 SNIPE 決定。sway：開鏡時準星晃動的度數（站著，蹲下剩三分之一）；zoom：鏡內放大後轉動要跟著變慢 */
export const SNIPER = { ...CARBINE, id: 'snipe', snd: 'sniper', mag: 5, reserve: 25, max: 35, rpm: 48, dmg: 60, head: 3, arm: .9, leg: .9, hip: 4.6, sight: .004, recoil: 4.4, reload: .92, adsTime: .30, nades: 0, nadeMax: 0, bolt: true, plain: true, sway: .17, zoom: .46, aimSnd: 1 };

export class Combat {
  constructor(g) { this.g = g; this.nades = []; this.meteor = new Meteor(g); this.hydra = new Hydra(g); this.reset(); this.nadeGeo = null; }
  reset(s = CARBINE) { this.s = { ...s }; this.rack = 0; if (this.g.vm?.node) this.g.vm.setWeapon(s.id || 'm4'); this.ammo = s.mag; this.reserve = s.reserve; this.grenades = s.nades; this.cool = 0; this.heat = 0; this.shots = 0; this.hits = 0; this.heads = 0; this.kills = 0; this.dryT = 0; for (const n of this.nades) this.dropNade(n); this.nades.length = 0; this.meteor.reset(); this.hydra.reset(); this.g.rpg?.reset(); }
  snapshot() { return { rpg: this.g.rpg?.snapshot(), ammo: Math.max(this.ammo, this.s.mag), reserve: Math.max(this.reserve, 90), grenades: Math.max(this.grenades, 1), s: { ...this.s } }; }
  restore(o) { this.s = { ...o.s }; this.ammo = o.ammo; this.reserve = o.reserve; this.grenades = o.grenades; this.cool = 0; for (const n of this.nades) this.dropNade(n); this.nades.length = 0; this.meteor.reset(); this.hydra.reset(); this.g.vm.stop(); this.g.rpg?.reset(o.rpg); }
  get reloading() { return !!this.g.vm.act?.name.startsWith('reload'); }
  get busy() { const n = this.g.vm.act?.name; return !!n && n !== 'draw' && n !== 'bolt'; }
  /** 每格：扳機、換彈、投擲、近戰。io 是動作狀態。 */
  update(dt, io) {
    const { g, s } = this, { vm, player: p, audio } = g; this.cool -= dt; this.heat = Math.max(0, this.heat - dt * 5.5); this.dryT -= dt;
    if (!p.dead) {
      const R = g.rpg?.on ? g.rpg : null; if (io.swap || (io.w1 && R) || (io.w2 && !R)) g.rpg?.swap(); if (R) R.trigger(dt, io);
      if (!R && io.reload && !this.busy && this.ammo < s.mag + 1 && this.reserve > 0) this.reload();
      if (s.bolt && this.rack > 0 && (this.rack -= dt) <= 0 && !this.busy) vm.play('bolt', 1);
      if (s.plain) io.nade = io.meteor = io.hydra = false; if (io.nade && !this.busy) { if (this.grenades > 0) { vm.play('throw', 1.1); } else g.hud.toast('手榴彈用完了'); }
      if (io.meteor && !this.busy) { if (this.meteor.cd > 0) { audio.play('ui_deny', { gain: .6 }); g.hud.toast(`隕石法陣還要 ${Math.ceil(this.meteor.cd)} 秒`, 1); } else { this.spell = this.meteor; vm.play('cast', 1.1); } }
      if (io.hydra && !this.busy) { if (this.hydra.cd > 0) { audio.play('ui_deny', { gain: .6 }); g.hud.toast(`多頭蛇還要 ${Math.ceil(this.hydra.cd)} 秒`, 1); } else { this.spell = this.hydra; vm.play('cast', 1.1); } }
      if (io.melee && vm.act?.name !== 'melee' && (!this.busy || this.reloading)) { vm.play('melee', 1.12); }
      if (!R && io.fire && !this.busy && !p.running) { if (this.ammo > 0) { let n = 0; while (this.cool <= 0 && this.ammo > 0 && n++ < 3) { this.fire(); this.cool += 60 / s.rpm; } } else if (io.fireHit || this.dryT <= 0) { this.dryT = .45; audio.play(s.bolt ? 'sniper_dry' : 'carbine_dry'); if (this.reserve > 0) this.reload(); } }
      if (this.cool < 0) this.cool = 0; if (!R && this.ammo === 0 && !this.busy && this.reserve > 0 && !io.fire && this.heat < 2) this.reload();
    }
    for (let i = this.nades.length - 1; i >= 0; i--) this.stepNade(this.nades[i], dt, i); this.meteor.update(dt); this.hydra.update(dt);
  }
  reload() { const e = this.ammo === 0, b = this.s.bolt; if (b) { this.rack = 0; this.empty = e; } this.g.vm.play(e && !b ? 'reload_empty' : 'reload', this.s.reload); }
  /** 視圖模型的動作事件 */
  onAct(ev, name) {
    const { g } = this, a = g.audio; if (ev === 'swap' || ev === 'rocket_in' || ev === 'rocket_full') { g.rpg?.onAct(ev); return; } if (ev === 'cloth') a.play('cloth', { gain: .7 }); else if (ev === 'mag_out') a.play(this.s.bolt ? 'sniper_mag_out' : 'carbine_mag_out'); else if (ev === 'mag_in') a.play(this.s.bolt ? 'sniper_mag_in' : 'carbine_mag_in'); else if (ev === 'bolt_open') a.play('sniper_bolt_open'); else if (ev === 'bolt_close') a.play('sniper_bolt_close'); else if (ev === 'bolt_shell') this.eject(); else if (ev === 'bolt') { a.play('carbine_bolt'); g.vm.kick(.25); }
    else if (ev === 'full') { const keep = this.ammo > 0 ? 1 : 0, need = this.s.mag + keep - this.ammo, n = Math.min(need, this.reserve); this.ammo += n; this.reserve -= n; if (this.s.bolt && this.empty) { this.empty = false; this.rack = .55; this.cool = 1.5; } }
    else if (ev === 'swing') a.play('melee'); else if (ev === 'strike') this.melee(); else if (ev === 'pin') a.play('grenade_pin'); else if (ev === 'release') this.throwNade(); else if (ev === 'chant') a.play('eye_on', { gain: .8 }); else if (ev === 'cast') this.spell.cast();
  }
  /** 彈殼從右側跳出來 */
  eject() { const { g } = this, { vm, player: p, fx } = g, q = g.e.cam.quaternion; fx.shell(vm.port.getWorldPosition(V()).add(V(.03, -.01, .02).applyQuaternion(q)), V(rnd(1.7, 2.6), rnd(1.2, 2.0), rnd(-.2, .7)).applyQuaternion(q).add(V(p.vel.x, 0, p.vel.z))); }
  fire() {
    const { g, s } = this, { vm, player: p, e, fx, audio } = g, c = e.cam; this.ammo--; this.shots++; this.heat = Math.min(6, this.heat + 1); g.stats.shots++;
    const move = Math.min(1, p.speed / 3.4), a = p.ads, sp = ((s.hip * (1 + .75 * move + (p.ground ? 0 : 1.6)) * (p.crouch > .5 ? .75 : 1) + this.heat * .16) * (1 - a) + (s.sight + this.heat * .014) * a) * D, r = sp * Math.sqrt(Math.random()), t = rnd(6.283), d = V(Math.cos(t) * r, Math.sin(t) * r, -1).normalize().applyQuaternion(c.quaternion), o = p.cam.clone();
    const mz = vm.muzzleWorld(c), raw = vm.muzzle.getWorldPosition(V()); fx.muzzle(raw, p.fwd, { self: true, big: (s.bolt ? 1.7 : 1) - .35 * a, ads: a }); audio.gun(s.snd || 'carbine'); if (s.bolt) this.rack = .24; else if (this.ammo <= 4) audio.play('gun_pistol_mech', { gain: .5, delay: .02 });
    const res = this.shoot(o, d, { dmg: s.dmg, from: mz, tracer: s.bolt || this.shots % 2 === 0, mine: true, pierce: s.pierce }); vm.kick(s.bolt ? 2.2 : 1); const k = s.recoil * (1 - .30 * a) * (p.crouch > .5 ? .8 : 1), climb = Math.min(1, .55 + this.heat * .12); p.kick((.62 + rnd(-.08, .10)) * k * climb, rnd(-.34, .30) * k * climb);
    if (!s.bolt) this.eject(); g.dir.noise(p.pos, 30); if (Math.random() < .25) g.pad?.(.1, .5); return res;
  }
  /** 一發子彈：先找敵兵命中點，再跟場景比誰近。 */
  shoot(o, d, { dmg, from, tracer, mine, pierce = 0 }) {
    const { g } = this, { hit, glass } = g.world.bullet(o, d, 90); let best = hit?.dist ?? 90, foe = null, fh = null; for (const f of g.dir.list) { if (f.dead || f.pos.distanceToSquared(o) > 9e3) continue; const h = f.t.raycast(o, d, best); if (h && h.dist < best) { best = h.dist; foe = f; fh = h; } } const tk = g.boss?.on ? g.boss.m.raycast(o, d, best) : null; if (tk) best = tk.dist;
    for (const q of glass) if (q.dist < best) { g.fx.impact(q.point, q.normal, 'glass'); g.audio.impact('glass', { pos: q.point, gain: .6 }); } const end = V().copy(o).addScaledVector(d, best); if (tracer && from) g.fx.tracer(from, end);
    if (tk) { g.boss.bullet(tk, dmg, d); return null; }
    if (foe) { if (mine) { g.stats.hits++; } this.wound(foe, fh.part, dmg * (fh.part === 'head' ? this.s.head : fh.part === 'arm' ? this.s.arm : fh.part === 'leg' ? this.s.leg : 1), d, end, mine); if (hit && hit.dist - best < 1.8) { g.fx.splat(hit.point, hit.normal); } return foe; }
    if (hit) { const gt = hit.mesh?.userData.gate; if (gt) g.hitGate?.(gt, dmg, hit.point, d); g.fx.impact(hit.point, hit.normal, hit.surf, { decal: hit.decal && !gt }); if (Math.random() < .8) g.audio.impact(hit.surf === 'brick' ? 'concrete' : hit.surf, { pos: hit.point }); if (pierce && /wood|plaster|glass|cloth/.test(hit.surf)) { const o2 = end.clone().addScaledVector(d, .24); return this.shoot(o2, d, { dmg: dmg * .6, mine, pierce: 0 }); } }
    for (const f of g.dir.list) if (!f.dead) f.nearMiss(o, d, best); return null;
  }
  wound(f, part, dmg, dir, at, mine, blast = 0) {
    const { g } = this, head = part === 'head', burn = magic(blast); if (!burn) { g.fx.hitBody(at, dir, part); g.audio.play(head ? 'impact_helmet' : 'impact_flesh', { pos: at }); } const dead = f.damage(dmg, part, dir, blast || (head ? 95 : 78), mine, blast);
    if (mine) { if (dead) { this.kills++; g.stats.kills++; if (head) { this.heads++; g.stats.heads++; } g.onKill(f, part, blast); } g.hud.hit(dead, head); g.audio.play(dead ? 'hit_kill' : head ? 'hit_head' : 'hit_marker', { gain: dead ? .9 : burn ? .35 : .75 }); } return dead;
  }
  melee() {
    const { g } = this, p = g.player, o = p.cam; let best = null, bd = 2.25; for (const f of g.dir.list) { if (f.dead) continue; const c = V(f.pos.x, f.pos.y + 1.25, f.pos.z).sub(o), l = c.length(); if (l < bd && c.normalize().dot(p.fwd) > .55) { best = f; bd = l; } }
    if (best) { const at = V(best.pos.x, best.pos.y + 1.35, best.pos.z).addScaledVector(p.fwd, -.2); g.audio.play('melee_hit'); this.wound(best, 'torso', 130, p.fwd, at, true, 170); p.shake(.3); g.freeze?.(.05); } else { const h = g.world.bullet(o, p.fwd, 1.6).hit; if (h) { g.audio.impact(h.surf, { pos: h.point }); g.fx.impact(h.point, h.normal, h.surf, { decal: false, size: .6 }); } }
  }
  // ------------------------------------------------------------ 手榴彈
  throwNade() { const { g } = this, p = g.player, q = g.e.cam.quaternion; this.grenades--; g.stats.nades++; g.audio.play('throw'); g.audio.play('grenade_lever', { delay: .06 }); const o = p.cam.clone().add(V(-.12, -.05, -.35).applyQuaternion(q)), v = V(0, .20, -1).normalize().applyQuaternion(q).multiplyScalar(13.5).add(V(p.vel.x * .6, 0, p.vel.z * .6)); const n = this.spawnNade(o, v, 3.0, true); g.match?.thrown(n, o, v); }
  spawnNade(o, v, fuse, mine) {
    const { g } = this, K = g.phys.RAPIER; this.nadeGeo ??= (() => { const a = new THREE.SphereGeometry(.033, 14, 10); a.scale(1, 1.2, 1); return a; })(); this.nadeMat ??= dynMaterial(g.e, { tint: [.060, .072, .040], rough: .6, metal: .1 }); const m = new THREE.Mesh(this.nadeGeo, this.nadeMat); m.frustumCulled = false; g.e.scene.add(m);
    const b = g.phys.world.createRigidBody(K.RigidBodyDesc.dynamic().setTranslation(o.x, o.y, o.z).setLinvel(v.x, v.y, v.z).setAngvel({ x: rnd(-14, 14), y: rnd(-6, 6), z: rnd(-14, 14) }).setCcdEnabled(true).setLinearDamping(.12).setAngularDamping(1.6)); g.phys.world.createCollider(K.ColliderDesc.ball(.038).setRestitution(.38).setFriction(1).setDensity(1200).setCollisionGroups(g.phys.GROUP.DEBRIS), b); const n = { b, m, t: fuse, mine, v: V(v.x, v.y, v.z), p: o.clone() }; this.nades.push(n); return n;
  }
  dropNade(n) { this.g.phys.world.removeRigidBody(n.b); n.m.removeFromParent(); }
  stepNade(n, dt, i) { const c = n.b.translation(), q = n.b.rotation(), v = n.b.linvel(); n.p.set(c.x, c.y, c.z); n.m.position.copy(n.p); n.m.quaternion.set(q.x, q.y, q.z, q.w); n.m.updateMatrixWorld(true); const dv = Math.hypot(v.x - n.v.x, v.y - n.v.y, v.z - n.v.z); if (dv > 1.4 && (n.snd ?? 0) <= 0) { this.g.audio.play('grenade_bounce', { pos: n.p, gain: Math.min(1, dv / 7) }); n.snd = .09; } n.snd = (n.snd ?? 0) - dt; n.v.set(v.x, v.y, v.z); n.t -= dt; if (n.t <= 0) this.burst(i); }
  burst(i) { const [n] = this.nades.splice(i, 1); this.dropNade(n); this.g.match?.boomed(n); this.explode(n.p, { mine: n.mine, by: n.by }); }
  /** by：多人連線時是誰炸的（自己丟的不填）；lift：爆炸中心離地多高，高一點才不會被矮家具擋掉；size：聲音大小；small：只算傷害和聲音，火光由呼叫的人自己畫，也不重複算魔王的傷害 */
  explode(p, { r = 6.2, dmg = 190, mine = true, hurt = 1, direct = false, by, lift = .18, size = 1, small = false } = {}) {
    const { g } = this, fl = g.nav.height(p.x, p.z), o = V(p.x, Math.max(p.y, fl + .1) + lift, p.z), at = V(p.x, Math.max(fl, p.y - .04), p.z); if (!small) g.fx.explosion(at); g.audio.explosion({ pos: at, size }); const pl = g.player, pc = V(pl.pos.x, pl.pos.y + pl.h * .6, pl.pos.z), pd = pc.distanceTo(o); pl.shake(Math.max(0, 1 - pd / 16) * (small ? .3 : .95)); g.dir.noise(at, 40);
    for (const f of [...g.dir.list]) { if (f.dead || (by && g.match?.lead && by !== g.match.me)) continue; const c = V(f.pos.x, f.pos.y + (f.crouch > .5 ? .75 : 1.15), f.pos.z), d = c.distanceTo(o); if (d > r) continue; const see = g.world.sees(o, c, .1) || g.world.sees(o, V(c.x, c.y + .45, c.z), .1); if (!see && d > 1.1) continue; const k = 1 - Math.max(0, d - 1) / (r - 1), dir = c.sub(o).normalize(); dir.y = Math.max(dir.y, .35); this.wound(f, 'torso', dmg * k * (mine ? 1 : .6), dir.normalize(), V(f.pos.x, f.pos.y + 1.1, f.pos.z), mine, 150 + 190 * k); }
    if (hurt && pd < r * .9 && (g.world.sees(o, pc, .1) || g.world.sees(o, pl.cam, .1))) g.hurt((mine ? 70 : 85) * hurt * (g.match?.harm(by) ?? 1) * (1 - pd / (r * .9)) ** .8, o, 'blast', by); g.dir.blast(o, r); if (!small) g.boss?.blast(o, r, mine && !direct); g.chain?.(o, r, by);
  }
}
