// 別人在我畫面上的樣子：位置與姿勢照伺服器的快照內插，外觀、中彈反應、倒地沿用單人模式的士兵。
import * as THREE from 'three';
import { Foe } from '../game/ai.js';
import { KINDS, E, P, F, EYE, CSS, armOf } from './proto.js'; import { ARMS, FLAMER } from '../game/combat.js'; import { TORCH } from '../game/hydra.js'; import { dynMaterial } from '../core/dynamic.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp, wrap = a => a - 6.283185 * Math.round(a / 6.283185);
const YAW = 3, AIM = 7, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;

/** 場上的真人：收快照、補位、退場。每種指揮（match.js、lead.js）都要會 */
export const Company = Base => class extends Base {
  mates = []; byId = new Map(); T = 0;
  company(n, ps) {
    const m = this.m, on = new Set(); for (const [id, ...s] of ps) { if (id === m.me) { m.mine = s; continue; } on.add(id); let q = this.byId.get(id); if (!q) { this.byId.set(id, q = new Mate(this, id, m.name(id), s)); this.mates.push(q); if (m.duel && !m.ally(id)) this.list.push(q); } q.read(n, s); }
    for (const [id, q] of this.byId) if (!on.has(id) && n - q.seen > 2500) this.lose(id);
  }
  lose(id) { const q = this.byId.get(id); if (!q) return; this.byId.delete(id); this.mates.splice(this.mates.indexOf(q), 1); const i = this.list.indexOf(q); if (i >= 0) this.list.splice(i, 1); q.dispose(); this.m.hud.lose(id); }
  clear() { for (const q of this.mates) if (!this.list.includes(q)) q.dispose(); super.clear(); this.mates.length = 0; this.byId.clear(); }
};

/** 敵兵開了一槍的樣子：m 是槍口，e 是 fire 事件。打誰、打中沒有已經決定好，彈著在自己這邊算 */
export function volley(D, m, e) {
  const g = D.g, to = V(...e.p), d = to.clone().sub(m), L = d.length(); if (L < .2) return; d.multiplyScalar(1 / L); g.fx.muzzle(m, d, e.f ? {} : { big: 1.5 }); g.audio.gun(e.s, { pos: m });
  const h = g.world.bullet(m, d, 80), end = h.hit ? h.hit.dist : 80; for (const q of h.glass) if (!e.to || q.dist < L) g.fx.impact(q.point, q.normal, 'glass'); if (!e.to) return D.graze(m, d, end, h.hit);
  if (e.to === D.m.me) { g.fx.tracer(m, to.addScaledVector(d, -.7), 190, false); g.hurt(e.d, m, 'bullet'); } else { g.fx.tracer(m, to, 190, false); const q = D.byId.get(e.to); if (q && !q.dead) { g.fx.hitBody(to, d, 'torso'); q.t.hit(d, 'torso', .5); g.audio.play('impact_flesh', { pos: to, gain: .6 }); } }
}

class Puppet extends Foe {
  constructor(dir, o) { super(dir, o); this.awake = true; this.mode = 'net'; this.buf = []; this.out = []; this.age = 0; }
  /** 一筆快照：s＝[x, y, z, 身體朝向, 看向的點 x, y, z, 舉槍, 蹲低] */
  push(n, s) { const B = this.buf, l = B[B.length - 1]; if (l && n <= l.n) return; B.push({ n, s }); if (B.length > 16) B.shift(); }
  /** T 時刻該在哪裡：前後兩筆之間內插；下一筆晚到就順著原方向多走一小段 */
  at(T) {
    const B = this.buf, o = this.out; while (B.length > 2 && B[1].n <= T) B.shift(); const a = B[0], b = B[1] || a; if (!a) return null; const far = Math.hypot(b.s[0] - a.s[0], b.s[2] - a.s[2]) > 3, k = a === b ? 0 : far ? +(T >= b.n) : clamp((T - a.n) / (b.n - a.n), 0, 2);
    for (let i = 0; i < 9; i++) o[i] = a.s[i] + (i === YAW ? wrap(b.s[i] - a.s[i]) : b.s[i] - a.s[i]) * (i >= AIM ? Math.min(k, 1) : k); return o;
  }
  pose(dt, [x, y, z, yaw, lx, ly, lz, aim, low]) {
    const p = this.pos, v = this.vel, far = Math.hypot(x - p.x, z - p.z) > 2.5; if (far || dt <= 0) v.set(0, 0, 0); else { v.x = damp(v.x, (x - p.x) / dt, 16, dt); v.z = damp(v.z, (z - p.z) / dt, 16, dt); } p.set(x, y, z); this.yaw = yaw; this.look.set(lx, ly, lz); this.crouch = low;
    const t = this.t; t.root.position.copy(p); t.root.rotation.y = yaw; t.update(dt, { vel: v, aim: this.look, aiming: aim, crouch: low, alert: this.awake ? 1 : 0 }); this.tread(dt);
  }
  /** 離我多遠、看不看得到：輔助瞄準和小地圖要用 */
  watch(dt) { const p = this.g.player; this.d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); if ((this.tick -= dt) <= 0) { this.tick = .1 + Math.random() * .04; this.los = !p.dead && this.d < (this.g.level.meta.sight || 60) && this.g.world.sees(p.cam, this.eye(this.ev ??= V()), .2); } }
  rest(dt) { this.deadT += dt; if (!this.t.asleep) this.t.update(dt); this.d = Math.hypot(this.g.player.pos.x - this.pos.x, this.g.player.pos.z - this.pos.z); }
  nearMiss() {}
}

/** 合作模式的敵兵：腦袋在伺服器，這裡只演出來。打中了回報，死不死由伺服器說。 */
export class Ghost extends Puppet {
  constructor(dir, r) { super(dir, { kind: KINDS[r[E.kind]], x: r[E.x], y: r[E.y], z: r[E.z], yaw: r[E.yaw] * 180 / Math.PI, awake: true, group: 'w' }); this.nid = r[E.id]; }
  read(n, r) { this.hp = r[E.hp]; this.aimK = r[E.k]; this.stir(r[E.st] ?? 1); this.push(n, [r[E.x], r[E.y], r[E.z], r[E.yaw], r[E.lx], r[E.ly], r[E.lz], r[E.aim], r[E.crouch]]); }
  /** 潛伏的眼睛不亮，醒來才亮 */
  stir(st) { const low = !!(st & 2); this.awake = !!(st & 1); if (low === !!this.dormant) return; this.dormant = low; this.t.eyes.visible = !low; if (!low) this.g.audio.play('eye_on', { pos: this.eye() }); }
  update(dt) { if (this.dead) return this.rest(dt); const s = this.at(this.dir.T); if (s) this.pose(dt, s); this.watch(dt); if (this.los && this.awake) this.dir.lastSeen = this.dir.time; if (this.aimK > 0 && this.g.state === 'play') this.g.onLaser?.(this, this.aimK); }
  damage(n, part, dir, impulse, mine, blast) { if (this.dead || !mine) return false; this.t.hit(dir, part, Math.min(3, n / 34)); this.dir.m.send({ k: 'hit', f: this.nid, d: r2(n), part, v: dir.toArray().map(r3), i: r2(impulse), b: r2(blast || 0) }); return false; }
  /** 這隻開了一槍：打誰、打中沒有由伺服器決定，彈著在自己這邊算 */
  fire(e) { if (this.dead) return; const m = this.t.muzzle(V(), V()); this.t.fire(); this.shotAt = this.dir.time; volley(this.dir, m, e); }
}

/** 別人手上的手槍、火焰槍：借第一人稱的模型，換成場景用的材質，跟著他原本那把步槍的位置走 */
const HOLD = { pistol: [.002, .004, .172], flame: [0, .002, .019] }, MZ = { pistol: [0, .062, -.180], flame: [0, .050, -.492] };
export function carry(g, t, k) {
  const src = g.vm?.side?.[k]; if (!src) return null; const o = src.g.clone(true), e = g.e, box = new THREE.Group(); o.visible = true; o.position.set(...HOLD[k]);
  o.traverse(m => { if (!m.isMesh) return; const u = m.material.userData; m.material = u.world ??= dynMaterial(e, u.src.scope ? { tint: [.045, .047, .050], rough: .5, metal: .45 } : { ...u.src, view: false, colorAO: false }); m.layers.set(0); m.layers.enable(2); m.onBeforeRender = m.onAfterRender = () => {}; }); box.add(o); box.matrixAutoUpdate = false; box.at = V(...MZ[k]).add(o.position); t.rig.gun.parent.add(box); return box;
}

/** 真人玩家。對戰時打得到，合作時子彈直接穿過去。 */
export class Mate extends Puppet {
  constructor(dir, id, name, s) { const hue = dir.m.hue?.(id) ?? id; super(dir, { kind: 'rifle', skin: (dir.g.def.rule === 'snipe' ? 'snipe' : 'mate') + hue, x: s[P.x], y: s[P.y], z: s[P.z], yaw: 0, awake: true }); this.id = id; this.name = name; this.snipe = dir.g.def.rule === 'snipe'; this.css = CSS[hue - 1]; this.rgb = EYE[hue - 1]; this.drop = false; this.due = []; this.shots = s[P.shots]; this.flags = s[P.flags]; this.hp = s[P.hp]; this.jet = 0; }
  read(n, s) {
    const yaw = s[P.yaw], c = Math.cos(s[P.pitch]), h = s[P.y] + 1.62 - .64 * s[P.crouch], fl = this.flags = s[P.flags]; this.hp = s[P.hp]; this.seen = n;
    this.push(n, [s[P.x], s[P.y], s[P.z], yaw + Math.PI, s[P.x] - Math.sin(yaw) * c * 14, h + Math.sin(s[P.pitch]) * 14, s[P.z] - Math.cos(yaw) * c * 14, fl & (F.RUN | F.RELOAD) ? .12 : 1, s[P.crouch], fl]); if (s[P.shots] !== this.shots) { const k = Math.min(4, s[P.shots] - this.shots); this.shots = s[P.shots]; for (let i = 0; i < k; i++) this.due.push(n + i * 45); }
  }
  update(dt) {
    const T = this.dir.T, s = this.at(T), low = (this.buf[0]?.s[9] ?? 0) & F.DOWN; if (low) this.fall(); else if (this.dead && s) this.rise(s); if (this.dead) return this.rest(dt);   // 倒下與起身也照內插的時間，才接得上擊倒事件給的方向
    if (s) this.pose(dt, s); this.wield(ARMS[armOf(this.buf[0]?.s[9] ?? 0)]); this.watch(dt); this.torch(dt); while (this.due.length && this.due[0] <= T) { this.due.shift(); this.shoot(); }
    if (this.t.root.visible) this.beacon(); this.beam();
  }
  /** 敵我識別燈：頭盔後面和左肩各一點自己的顏色，從背後也認得出是誰 */
  beacon() { const g = this.g, i = g.e.S.uInvEv.value * (this.dir.m.duel ? .8 : 1.5), [r, G, b] = this.rgb, c = [r * i * 5, G * i * 5, b * i * 5], s = Math.sin(this.yaw), k = Math.cos(this.yaw), dot = (p, a, h, z) => g.fx.add({ x: p.x - s * a, y: p.y + h, z: p.z - k * a, life: .02, s0: z, s1: z, c, add: 1, f: 14, a: 1, soft: .02, hold: .99 }); dot(this.t.joint('head', this.jh ??= V()), .105, .10, .03); dot(this.t.joint('armL', this.ja ??= V()), .05, .04, .026); }
  /** 開著手電筒：照到的地方有一團光，槍邊有亮點。真正的聚光燈只有玩家自己那支 */
  beam() {
    const g = this.g, on = this.dir.m.lamps?.has(this.id) && !this.dead && !this.dir.solo; if (!on) return this.dim(); const e = this.eye(V()), d = V().copy(this.look).sub(e).normalize(), h = g.world.cast(e, d, 16)?.dist ?? 16, i = g.e.S.uInvEv.value, l = this.glow ??= { p: V(), c: [1, .95, .84], k: 0, r: 9, d: 1e9, t: 0, still: true };
    l.p.copy(e).addScaledVector(d, Math.max(.6, h - 1.3)); l.k = 9 * i; if (!g.fx.lights.includes(l)) g.fx.lights.push(l); const m = this.tip(); g.fx.add({ x: m.x, y: m.y, z: m.z, life: .02, s0: .09, s1: .09, c: [9 * i, 8.6 * i, 7.6 * i], add: 1, f: 14, a: .9, soft: .02, hold: .99 });
  }
  dim() { if (!this.glow) return; const L = this.g.fx.lights, i = L.indexOf(this.glow); if (i >= 0) L.splice(i, 1); this.glow = null; }
  /** 骨架依遠近輪流借用，還回去之前要把步槍顯示回來，不然下一個借到的敵兵手上會是空的 */
  drops() { if (this.own) this.t.gun = this.own; this.own = null; this.prop?.removeFromParent(); this.prop = null; if (this.held) this.held.gun.visible = true; this.held = null; }
  /** 手上是長槍：狙擊地圖本來就是，其他地圖是撿來的 */
  get long() { return this.snipe || this.arm === 'snipe'; }
  /** 手上那把換了、骨架換了就換模型；拿手槍時兩手靠在一起往前伸。槍的位置每格跟著步槍的骨架走 */
  wield(k) {
    const rig = this.t.rig; if (k !== this.arm || rig !== this.held) { this.arm = k; this.drops(); this.held = rig; this.prop = this.snipe || !HOLD[k] ? null : carry(this.g, this.t, k); if (rig) rig.gun.visible = !this.prop; if (this.prop && k === 'pistol') { const l = this.own = this.t.gun; this.t.gun = { ...l, butt: l.butt.clone().add(V(0, 0, .20)), L: { p: l.R.p.clone().add(V(-.055, -.012, -.035)), q: l.L.q } }; } else if (k === 'snipe' && !this.snipe) { this.own = this.t.gun; this.t.gun = this.t.kit.guns.sniper; } this.t.setLod(this.t.lod ?? 0); } if (this.prop) { this.prop.matrix.copy(this.t.rig.gun.matrix); this.prop.matrixWorldNeedsUpdate = true; }
  }
  /** 火焰槍：最近 .2 秒有燒到一下就一直噴 */
  torch(dt) {
    const g = this.g; if ((this.jet -= dt) <= 0 || this.arm !== 'flame') { this.hiss?.stop(.18); this.hiss = null; return; } const e = this.eye(V()), d = V().copy(this.look).sub(e).normalize(), h = g.world.cast(e, d, FLAMER.reach, false), to = e.clone().addScaledVector(d, h ? h.dist : FLAMER.reach), m = this.tip(); this.hiss ??= g.audio.loop('fire_loop', { gain: 1.1, rate: 1.35, pos: m }); this.hiss.setPos?.(m); g.combat.spray(m, to, dt);
  }
  /** 噴嘴、槍口在世界的位置 */
  tip() { if (!this.prop) return this.t.muzzle(V(), V()); this.prop.updateWorldMatrix(true, false); return this.prop.at.clone().applyMatrix4(this.prop.matrixWorld); }
  shoot() {
    if (this.arm === 'flame') { this.jet = .2; this.shotAt = this.dir.time; if (this.dir.m.duel) this.dir.lastSeen = this.dir.time; this.dir.heard?.(this.eye(V()), V().copy(this.look).sub(this.eye(V())).normalize(), FLAMER.reach); return; }
    const g = this.g, e = this.eye(V()), d = V().copy(this.look).sub(e).normalize(); d.x += (Math.random() - .5) * .02; d.y += (Math.random() - .5) * .02; d.z += (Math.random() - .5) * .02; d.normalize(); const h = g.world.bullet(e, d, 90), end = e.clone().addScaledVector(d, h.hit ? h.hit.dist : 90), m = this.tip(), q = end.sub(m), L = q.length(); q.multiplyScalar(1 / L);
    this.t.fire(); this.shotAt = this.dir.time; if (this.dir.m.duel) this.dir.lastSeen = this.dir.time; g.fx.muzzle(m, q, { big: .9 }); g.audio.gun(this.long ? 'sniper' : this.arm === 'pistol' ? 'pistol' : 'carbine', { pos: m }); if (this.long) g.fx.tracer(m, end.clone().copy(m).addScaledVector(q, L), 260, false); this.dir.graze(m, q, L, h.hit); this.dir.heard?.(e, d, L);
  }
  damage(n, part, dir, impulse, mine, blast) { if (this.dead || !mine) return false; const club = blast === 170, w = blast === TORCH ? 2 : +(!blast && this.g.combat.cur === 'pistol'); if (blast && !club && !w) return false; this.t.hit(dir, part, Math.min(3, n / 34)); this.dir.m.send({ k: 'hit', to: this.id, d: r2(n), part, v: dir.toArray().map(r3), b: club ? 1 : 0, w }); return false; }   // 手榴彈傷害由被炸的人自己算
  /** 倒在哪裡：救援的提示、名牌、目標都看這裡。屍體偶爾會被旁邊的架子彈開幾公尺，伺服器認的是倒下的位置，太遠就用那個 */
  lies(out) { const p = this.pos; this.t.joint('hips', out); return Math.hypot(out.x - p.x, out.z - p.z) > 1 ? out.set(p.x, p.y + .2, p.z) : out; }
  fall(dir) { if (this.dead) return; this.dead = true; this.deadT = 0; this.due.length = 0; this.jet = 0; this.torch(0); this.wield('m4'); this.dim(); const a = this.yaw + Math.PI; this.t.die(dir || V(Math.sin(a) * 55, 12, Math.cos(a) * 55), 'torso'); this.g.audio.play('enemy_pain', { pos: this.eye() }); this.g.audio.play('body_fall', { pos: this.pos, delay: .6 }); }
  dispose() { this.jet = 0; this.dim(); this.torch(0); this.drops(); super.dispose(); }
  rise([x, y, z, yaw]) { this.dead = false; this.drops(); this.arm = null; this.t.dispose(); this.pos.set(x, y, z); this.yaw = yaw; this.vel.set(0, 0, 0); this.embody('mate' + this.id); }
}
