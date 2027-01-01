import * as THREE from 'three';
/** 多頭蛇的冰：命中時的衝力帶這個數字，腳步就慢下來。房間伺服器也用這支檔，所以不從 hydra.js 拿 */
const FROST = 173;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), int = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), clamp = THREE.MathUtils.clamp, wrap = a => a - 6.283185 * Math.round(a / 6.283185), damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
const KIND = {
  rifle: { hp: 100, snd: 'carbine', rpm: 640, burst: [3, 5], rest: [.6, 1.3], dmg: 8.5, acc: .42, near: 5, far: 15, run: 3.7, walk: 1.6, aim: .55, mag: 30, score: 100 },
  rusher: { hp: 74, snd: 'ak', rpm: 560, burst: [4, 7], rest: [.35, .75], dmg: 7.5, acc: .32, near: 2.4, far: 6, run: 4.9, walk: 2.2, aim: .32, mag: 30, score: 120 },
  heavy: { hp: 320, snd: 'lmg', rpm: 520, burst: [9, 16], rest: [1.0, 1.7], dmg: 7.5, acc: .34, near: 6, far: 13, run: 1.9, walk: 1.2, aim: .95, mag: 100, score: 300 },
  sniper: { hp: 85, snd: 'sniper', rpm: 40, burst: [1, 1], rest: [1.9, 2.9], dmg: 46, acc: .80, near: 12, far: 45, run: 3.4, walk: 1.5, aim: 1.6, mag: 5, score: 200 },
};
const FEET = [['footL', 'toeL'], ['footR', 'toeR']];
/** 難度只動反應、準度、傷害與同時開火人數，血量不變：變難不該等於變成海綿。 */
export const DIFF = { easy: { acc: .62, dmg: .72, aim: 1.45, tokens: 1, rest: 1.35, cap: 30 }, normal: { acc: 1, dmg: 1, aim: 1, tokens: 2, rest: 1, cap: 46 }, hard: { acc: 1.32, dmg: 1.3, aim: .72, tokens: 3, rest: .8, cap: 74 } };

export class Foe {
  constructor(dir, o) {
    this.dir = dir; this.g = dir.g; this.kind = o.kind || 'rifle'; if (this.kind === 'sniper') this.g.vm?.addSniper?.();   // 打倒他就能撿槍，先把第一人稱的模型載好
    this.k = KIND[this.kind]; this.hp = this.max = o.hp || this.k.hp; this.group = o.group || 'x'; this.fixY = o.y !== undefined; this.pos = V(o.x, this.fixY ? o.y : dir.g.nav.height(o.x, o.z), o.z); this.vel = V(); this.yaw = (o.yaw || 0) * Math.PI / 180; this.look = V(o.x + Math.sin(this.yaw) * 5, this.pos.y + 1.4, o.z + Math.cos(this.yaw) * 5); this.crouch = 0; this.dead = false; this.awake = false; this.wakeT = 0; this.sense = 0; this.los = false; this.losT = 0; this.lostT = 9; this.tick = Math.random() * .1; this.aimT = 0; this.burst = 0; this.restT = rnd(.4); this.fireT = 0; this.ammo = this.k.mag; this.supp = 0; this.stun = 0; this.recent = 0; this.mode = 'idle'; this.t0 = 0; this.path = null; this.pi = 0; this.idle = o.idle || 'guard'; this.poseAim = o.aim; this.patrol = o.patrol; this.pp = 0; this.wait = rnd(2); this.hold = o.hold; this.leash = o.leash; this.post = o.post; this.dormant = !!o.dormant; this.deaf = !!(o.deaf || o.dormant); this.stuck = 0; this.nadeT = 0; this.drop = o.drop;
    this.embody(o.skin || this.kind);
    if (o.awake) this.wake(0); if (o.post) this.go(o.post[0], o.post[1]) && (this.mode = 'post');
  }
  /** 把模型放進場景。多人連線的隊友倒地再站起來時會重做一次。 */
  embody(variant) { const t = this.t = this.dir.kit.create({ variant, seed: 1 + (Math.random() * 1e6 | 0) }); t.root.position.copy(this.pos); t.root.rotation.y = this.yaw; t.eyes.visible = !this.dormant; this.g.e.scene.add(t.root); this.meshes = []; t.root.traverse(m => { if (!m.isMesh) return; m.frustumCulled = false; this.meshes.push(m); if (m !== t.eyes) m.layers.enable(2); }); t.update(1 / 60, { vel: this.vel, aim: this.look, aiming: 0, crouch: 0, alert: 0 }); }
  eye(out = V()) { return out.set(this.pos.x, this.pos.y + (this.crouch > .5 ? 1.08 : 1.56), this.pos.z); }
  /** 多人連線時每隻各自鎖定一位玩家（tgt，由伺服器端的指揮挑）；單人就是唯一的玩家。 */
  get tp() { return this.tgt || this.g.player; }
  /** 目標最後被看到的位置 */
  get lk() { return this.tgt?.last || this.dir.last; }
  wake(d = rnd(.1, .7)) { if (this.awake || this.dead) return; this.awake = true; this.wakeT = d; if (this.dormant) { this.dormant = false; this.wakeT = Math.max(d, .5); this.t.eyes.visible = true; this.g.audio.play('eye_on', { pos: this.eye() }); } if (this.mode === 'idle') this.mode = 'react'; this.t0 = 0; }
  // ------------------------------------------------------------ 感知
  sensePlayer(dt) {
    this.tick -= dt; if (this.tick <= 0) this.dir.pick?.(this); const p = this.tp; if (this.tick <= 0) { this.tick = .09 + Math.random() * .04; const e = this.eye(this.ev ??= V()); this.d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z); const see = !p.dead && this.d < this.dir.sight && !this.dir.blind; this.los = see && (this.g.world.sees(e, p.cam) || this.g.world.sees(e, this.pc ??= V().set(p.pos.x, p.pos.y + p.h * .62, p.pos.z))); this.pc?.set(p.pos.x, p.pos.y + p.h * .62, p.pos.z); }
    if (this.los) { this.losT += dt; this.lostT = 0; if (this.awake) this.dir.seen(p.pos, p); } else { this.lostT += dt; if (this.lostT > .5) { this.losT = 0; this.aimT = Math.max(0, this.aimT - dt * 2); } }
    if (!this.awake) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, f = (Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz) / (this.d || 1); if (!this.dormant && this.los && f > .12) this.sense += dt * (this.d < 5 ? 5 : this.d < 13 ? 2.4 : 1.2) * (p.crouch > .5 ? .6 : 1); else this.sense = Math.max(0, this.sense - dt * .5); if (this.d < 1.3 || (this.d < 6 && p.running)) this.sense += dt * 3; if (this.sense > 1) this.dir.alert(this.group, this); }
  }
  // ------------------------------------------------------------ 移動
  /** 活動範圍 leash＝[x0, z0, x1, z1]：守軍不會追出這一塊；沒設就不限。 */
  within(x, z) { const L = this.leash; return !L || (x > L[0] && z > L[1] && x < L[2] && z < L[3]); }
  go(x, z) { if (this.leash) { x = clamp(x, this.leash[0], this.leash[2]); z = clamp(z, this.leash[1], this.leash[3]); } const q = this.g.nav.path(this.pos.x, this.pos.z, x, z); if (!q) return false; this.path = q; this.pi = this.g.nav.first(q, this.pos.x, this.pos.z); this.stuck = 0; this.goal = [x, z]; return true; }
  move(dt, speed) {
    let wx = 0, wz = 0; const P = this.path; if (P) { const q = P[this.pi], dx = q[0] - this.pos.x, dz = q[1] - this.pos.z, d = Math.hypot(dx, dz); const nx = P[this.pi + 1]; if (nx ? d < .28 && (d < .06 || this.g.nav.clear(this.pos.x, this.pos.z, nx[0], nx[1])) : d < .14) { if (++this.pi >= P.length) this.path = null; } else { const s = this.pi === P.length - 1 ? Math.min(speed, d * 4 + .4) : speed; wx = dx / d * s; wz = dz / d * s; } }
    if (this.stun > 0) { wx *= .1; wz *= .1; } for (const o of this.dir.list) { if (o === this || o.dead) continue; const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d = Math.hypot(dx, dz); if (d < .8 && d > 1e-3) { const f = (.8 - d) * 3.2; wx += dx / d * f; wz += dz / d * f; } } for (const p of this.dir.crowd) { const px = this.pos.x - p.pos.x, pz = this.pos.z - p.pos.z, pd = Math.hypot(px, pz); if (pd < .85 && pd > 1e-3) { wx += px / pd * (.85 - pd) * 6; wz += pz / pd * (.85 - pd) * 6; } }
    this.vel.x = damp(this.vel.x, wx, 9, dt); this.vel.z = damp(this.vel.z, wz, 9, dt); const N = this.g.nav, nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt, on = N.walkable(this.pos.x, this.pos.z); let mv = 0;
    if (!on || N.walkable(nx, nz)) { mv = Math.hypot(nx - this.pos.x, nz - this.pos.z); this.pos.x = nx; this.pos.z = nz; } else if (N.walkable(nx, this.pos.z)) { mv = Math.abs(nx - this.pos.x); this.pos.x = nx; this.vel.z = 0; } else if (N.walkable(this.pos.x, nz)) { mv = Math.abs(nz - this.pos.z); this.pos.z = nz; this.vel.x = 0; } else { this.vel.x = this.vel.z = 0; }
    if (!this.fixY) this.pos.y = damp(this.pos.y, N.height(this.pos.x, this.pos.z), 16, dt);
    if (this.path && mv < speed * dt * .25 && !(this.stun > 0)) { this.stuck += dt; if (this.stuck > .7) { const G = this.goal; if (!this.go(G[0], G[1])) this.path = null; this.stuck = -.5; } } else this.stuck = Math.max(0, this.stuck);
  }
  // ------------------------------------------------------------ 找掩體：蹲著看不到玩家、旁邊一步就能探出去開槍
  findCover(flank) {
    const { nav: N, world: W } = this.g, p = this.tp, me = this.pos, C = [], r = this.kind === 'heavy' ? 5 : 9, st = 2, i0 = N.ix(me.x), j0 = N.iz(me.z), n = Math.round(r * 4), tgt = this.lk, cur = Math.atan2(me.x - tgt.x, me.z - tgt.z), pref = (this.k.near + this.k.far) / 2, own = N.area[N.nearest(me.x, me.z)];
    for (let j = j0 - n; j <= j0 + n; j += st) for (let i = i0 - n; i <= i0 + n; i += st) { if (i < 1 || j < 1 || i >= N.w - 1 || j >= N.h - 1) continue; const k = j * N.w + i; if (!N.free[k] || N.area[k] !== own) continue; const x = N.cx(i), z = N.cz(j), dp = Math.hypot(x - tgt.x, z - tgt.z), dm = Math.hypot(x - me.x, z - me.z); if (dp < this.k.near || dp > this.k.far + 6 || dm > r || !this.within(x, z)) continue; let bad = false; for (const o of this.dir.list) if (o !== this && !o.dead && o.spot && Math.hypot(o.spot[0] - x, o.spot[1] - z) < 1.3) { bad = true; break; } if (bad) continue; const a = Math.abs(wrap(Math.atan2(x - tgt.x, z - tgt.z) - cur)); C.push([Math.abs(dp - pref) * .5 + dm * .42 - N.near[k] * .5 - (flank ? a * 3.2 : 0) + Math.random() * 1.2, x, z]); }
    C.sort((a, b) => a[0] - b[0]); const head = V(tgt.x, p.cam.y, tgt.z), a = V(), OFF = [[.75, 0], [-.75, 0], [0, .75], [0, -.75], [.75, .75], [-.75, .75], [.75, -.75], [-.75, -.75]];
    for (let q = 0; q < Math.min(C.length, 30); q++) { const [, x, z] = C[q]; const y = N.height(x, z); if (W.sees(a.set(x, y + 1.02, z), head)) continue; for (const [ox, oz] of OFF) { if (N.clear(x, z, x + ox, z + oz) && W.sees(a.set(x + ox, y + 1.5, z + oz), head)) { const L = N.path(me.x, me.z, x, z); if (L && L.length_ < 16) { this.path = L; this.pi = N.first(L, me.x, me.z); this.goal = [x, z]; this.stuck = 0; return this.spot = [x, z, x + ox, z + oz]; } break; } } } return null;
  }
  relocate(flank = Math.random() < .3) { this.spot = null; if (this.hold) { this.mode = 'fight'; this.t0 = 0; return; } if (this.kind === 'rusher') { this.mode = 'rush'; this.t0 = 0; return; } if (this.findCover(flank)) { this.mode = 'move'; this.t0 = 0; } else { this.mode = 'hunt'; this.t0 = 0; } }
  // ------------------------------------------------------------ 決策
  think(dt) {
    const g = this.g, k = this.k, D = this.dir; this.t0 += dt; this.supp = Math.max(0, this.supp - dt * .55); this.recent = Math.max(0, this.recent - dt * 55); this.speed = 0; this.aimW = 0; let wantCrouch = 0;
    if (this.stun > 0) { this.stun -= dt; this.release(); return 0; } if (this.wakeT > 0) { this.wakeT -= dt; this.aimW = this.awake ? .6 : 0; return 0; }
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.ammo = k.mag; } if (this.throwT > 0) { const a = this.throwT; this.throwT -= dt; if (a > this.rel && this.throwT <= this.rel) this.releaseNade(); return 0; }
    if (!this.awake) return this.doIdle(dt); const far = this.d > k.far + 8;
    switch (this.mode) {
      case 'react': this.aimW = 1; if (this.t0 > .25) { if (this.los && this.d < k.far && Math.random() < .55) { this.mode = 'fight'; this.t0 = 0; this.fightT = rnd(1.4, 2.6); } else this.relocate(false); } break;
      case 'post': this.speed = this.los && this.d < 9 ? k.walk * 1.35 : k.run * .8; this.aimW = this.los ? 1 : .35; if (this.los) this.gunfire(dt); if (!this.path) { this.mode = 'fight'; this.t0 = 0; this.fightT = rnd(2, 3.6); } break;
      case 'fight': this.aimW = 1; if (this.los) { this.gunfire(dt); if (!this.path && this.kind !== 'sniper' && Math.random() < dt * .5) this.strafe(); this.speed = k.walk; } else if (this.lostT > (this.hold ? 6 : 1.4)) { this.hold ? 0 : this.relocate(); } if (this.kind === 'heavy') { if (this.d > 7 && !this.path && this.los && Math.random() < dt * .7) this.advance(); this.speed = k.walk; } else if (!this.hold && ((this.kind === 'sniper' && this.los ? this.shotAt > D.time - .5 : this.t0 > (this.fightT ?? 3)) || this.supp > .9 || this.recent > 45)) this.relocate(); break;   // 狙擊手瞄準要一秒多：看得到人就等這一槍打完再換位置
      case 'move': this.speed = k.run; this.aimW = this.los && this.d < 10 ? .55 : .15; if (this.los && this.d < 11 && this.losT > .7) this.gunfire(dt, .55); if (!this.path) { this.mode = 'cover'; this.t0 = 0; this.coverT = rnd(.5, 1.7); this.peeks = int(1, 3); } break;
      case 'cover': wantCrouch = 1; this.aimW = .55; if (this.ammo < Math.min(10, k.mag / 2) && !(this.reloadT > 0)) this.reload(); if (this.los && this.t0 > .3) { this.mode = 'fight'; this.t0 = 0; this.fightT = rnd(1, 2); break; } if (this.t0 > this.coverT && !(this.reloadT > 0) && this.supp < .8) { if (D.wantNade(this)) this.throwNade(); else if (D.canShoot(this)) { this.mode = 'peek'; this.t0 = 0; this.path = [[this.pos.x, this.pos.z], [this.spot[2], this.spot[3]]]; this.pi = 1; this.goal = [this.spot[2], this.spot[3]]; this.fired = 0; } else this.t0 = this.coverT - .3; } if (this.lostT > 7 && this.t0 > 3) this.relocate(true); break;
      case 'peek': this.aimW = 1; this.speed = k.walk * 1.25; if (this.los) this.gunfire(dt); if ((this.fired >= 1 && this.burst === 0) || this.t0 > (this.kind === 'sniper' ? 6 : 3.4) || this.supp > .85 || this.recent > 40) { this.release(); if (--this.peeks > 0 && this.spot && this.lostT < 4) { this.mode = 'move'; this.path = [[this.pos.x, this.pos.z], [this.spot[0], this.spot[1]]]; this.pi = 1; this.goal = [this.spot[0], this.spot[1]]; } else this.relocate(); this.t0 = 0; } break;
      case 'rush': { this.aimW = this.los ? .9 : .2; this.repath = (this.repath ?? 0) - dt; if (this.d > 2.6 && (!this.path || this.repath <= 0)) { this.repath = .55; const a = rnd(6.28), r = this.los ? 2.2 : .6; const q = this.lk; this.go(q.x + Math.cos(a) * r, q.z + Math.sin(a) * r); } this.speed = this.los && this.d < 5 ? k.walk * 1.5 : k.run; if (this.los && this.d < 13) this.gunfire(dt); if (this.d < 1.75 && this.los && !(this.hitT > 0)) this.strike(); if (this.ammo <= 0 && !(this.reloadT > 0)) this.reload(); break; }
      case 'hunt': this.aimW = .8; this.speed = far ? k.run : k.walk * 1.3; if (this.los) { this.mode = 'fight'; this.t0 = 0; this.fightT = rnd(1.5, 3); this.path = null; break; } if (!this.path) { if (this.t0 > 1.2) { this.t0 = 0; const a = rnd(6.28), q = this.lk; if (!this.go(q.x + Math.cos(a) * rnd(1, 3), q.z + Math.sin(a) * rnd(1, 3))) this.t0 = -1; if (Math.random() < .35) this.relocate(true); } } break;
    }
    if (this.hitT > 0) { const a = this.hitT; this.hitT -= dt; if (a > .55 && this.hitT <= .55 && this.d < 2.1 && this.los) { D.harm(this.tp, 26 * D.diff.dmg, this.pos, 'melee'); g.audio.play('melee_hit', { pos: this.eye() }); } }
    return wantCrouch;
  }
  doIdle(dt) {
    if (this.dormant) return 0; if (this.idle === 'pose') { this.look.copy(this.tp.cam); this.look.y -= .15; this.aimW = this.poseAim ?? 0; return 0; } if (this.idle === 'patrol' && this.patrol) { if (!this.path) { this.wait -= dt; if (this.wait <= 0) { this.pp = (this.pp + 1) % this.patrol.length; const q = this.patrol[this.pp]; this.go(q[0], q[1]); this.wait = rnd(1.2, 3.2); } } this.speed = 1.15; } else { this.wait -= dt; if (this.wait <= 0) { this.wait = rnd(2.4, 5); this.yawT = this.yaw + rnd(-.7, .7); } if (this.yawT !== undefined) { const a = this.yawT; this.look.set(this.pos.x + Math.sin(a) * 6, this.pos.y + 1.4, this.pos.z + Math.cos(a) * 6); } } return 0;
  }
  strafe() { const p = this.tp, dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, s = Math.random() < .5 ? 1 : -1, r = rnd(.7, 1.6), x = this.pos.x - dz / d * s * r, z = this.pos.z + dx / d * s * r; if (this.g.nav.clear(this.pos.x, this.pos.z, x, z)) { this.path = [[this.pos.x, this.pos.z], [x, z]]; this.pi = 1; this.goal = [x, z]; } }
  advance() { const p = this.lk, dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz) || 1, r = Math.min(2.4, d - 5); if (r > .5) this.go(this.pos.x + dx / d * r, this.pos.z + dz / d * r); }
  strike() { this.hitT = .95; this.t.play('melee'); this.g.audio.play('melee', { pos: this.eye() }); this.burst = 0; this.release(); }
  reload() { this.reloadT = 2.3; this.t.play('reload'); this.release(); const s = this.k.snd === 'lmg' ? 'lmg' : this.k.snd === 'ak' ? 'ak' : 'carbine', p = { pos: this.eye(), gain: .8 }; this.g.audio.play(`${s}_mag_out`, { ...p, delay: .42 }); this.g.audio.play(`${s}_mag_in`, { ...p, delay: 1.46 }); }
  // ------------------------------------------------------------ 開火
  release() { this.dir.tokens.delete(this); this.burst = 0; }
  gunfire(dt, scale = 1) {
    const p = this.tp; if (this.reloadT > 0 || p.dead) return; const D = this.dir, k = this.k; if (this.ammo <= 0) { this.reload(); return; } this.aimT += dt; const yawErr = Math.abs(wrap(Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z) - this.yaw)); if (this.aimT < k.aim * D.diff.aim || yawErr > .5) { if (this.kind === 'sniper') D.laser(this, this.aimT / (k.aim * D.diff.aim)); return; }
    if (this.restT > 0) { this.restT -= dt; if (this.kind === 'sniper') D.laser(this, 1 - this.restT / 2); return; } if (this.burst <= 0) { if (!D.take(this)) return; this.burst = int(...k.burst); this.fireT = 0; } this.fireT -= dt; let n = 0;
    while (this.fireT <= 0 && this.burst > 0 && n++ < 3) { this.fireT += 60 / k.rpm; this.burst--; this.ammo--; this.shoot(scale); if (this.burst <= 0 || this.ammo <= 0) { this.restT = rnd(...k.rest) * D.diff.rest; this.fired = (this.fired ?? 0) + 1; D.tokens.delete(this); this.burst = 0; } }
  }
  shoot(scale) { this.shotAt = this.dir.time; const m = this.t.muzzle(V(), V()); this.t.fire(); this.dir.round(m, { foe: this, snd: this.k.snd, dmg: this.k.dmg, acc: this.k.acc * scale * (1 - .5 * Math.min(1, this.supp)), losT: this.losT }); }
  nearMiss(o, d, max) { const e = this.eye(this.nv ??= V()), s = (this.ns ??= V()).subVectors(e, o), t = s.dot(d); if (t < 0 || t > max + .5) return; const m2 = s.lengthSq() - t * t; if (m2 < 1.3) { this.supp = Math.min(1.4, this.supp + .30); if (!this.awake) this.dir.alert(this.group, this); } }
  throwNade() { this.throwT = 1.45; this.rel = 1.45 - .74; this.t.play('throw'); this.dir.nadeCd = rnd(13, 22); this.g.audio.play('radio_combat', { pos: this.eye() }); this.g.audio.play('grenade_pin', { pos: this.eye(), delay: .25 }); }
  releaseNade() { const h = this.t.joint('handR', V()), q = this.lk, T = clamp(this.d / 9, .7, 1.25), v = V((q.x - h.x) / T, (q.y - h.y + 4.9 * T * T) / T, (q.z - h.z) / T); this.g.combat.spawnNade(h, v.multiplyScalar(.93), 2.9, false); this.t0 = 0; this.coverT = 1.5; }
  // ------------------------------------------------------------ 受傷
  damage(n, part, dir, impulse) {
    if (this.dead) return false; if (impulse === FROST) this.chill = 2.2; this.hp -= n; this.recent += n; this.supp = Math.min(1.4, this.supp + .25); if (!this.awake) { this.wake(.05); this.dir.alert(this.group, this); } if (this.hp <= 0) { this.die(dir, part, impulse); return true; } this.t.hit(dir, part, Math.min(3, n / 34)); this.aimT = Math.min(this.aimT, .1); if (this.kind !== 'heavy' ? (this.recent > 62 && !(this.stun > 0)) : n > 120) { this.t.play('stagger', dir); this.stun = this.kind === 'heavy' ? .7 : 1.0; this.recent = 0; this.release(); } if (Math.random() < (impulse === 175 ? .06 : .45)) this.g.audio.play('enemy_pain', { pos: this.eye() }); return false;
  }
  die(dir, part, impulse) { this.dead = true; this.release(); this.spot = null; const g = this.g; this.t.die(dir.clone().multiplyScalar(impulse), part); g.audio.play('enemy_death', { pos: this.eye() }); g.audio.play('eye_off', { pos: this.eye(), delay: .25 }); g.audio.play('body_fall', { pos: this.pos, delay: .62 }); if (Math.random() < .35) g.audio.play('radio_down', { pos: this.eye(), delay: .9, gain: .8 }); this.dir.onDeath(this); this.deadT = 0; }
  update(dt) {
    const t = this.t; if (this.dead) { this.deadT += dt; if (!t.asleep) t.update(dt); return; } this.sensePlayer(dt); const wc = this.think(dt); this.crouch = damp(this.crouch, wc, 7, dt); if (this.chill > 0) this.chill -= dt; this.move(dt, (this.speed || 0) * (this.chill > 0 ? .4 : 1)); const p = this.tp; let a;
    if (this.awake && this.aimW > .3 && (this.lostT < 5 || this.mode === 'cover')) { const L = this.lk; this.look.lerp(this.tv ??= V(), 0); this.look.x = damp(this.look.x, this.los ? p.cam.x : L.x, 14, dt); this.look.y = damp(this.look.y, this.los ? p.cam.y - .16 : L.y + 1.4, 14, dt); this.look.z = damp(this.look.z, this.los ? p.cam.z : L.z, 14, dt); a = Math.atan2(this.look.x - this.pos.x, this.look.z - this.pos.z); }
    else { const s = Math.hypot(this.vel.x, this.vel.z); if (s > .35) { a = Math.atan2(this.vel.x, this.vel.z); this.look.set(this.pos.x + Math.sin(a) * 6, this.pos.y + 1.35, this.pos.z + Math.cos(a) * 6); } else a = Math.atan2(this.look.x - this.pos.x, this.look.z - this.pos.z); }
    const e = wrap(a - this.yaw), r = (this.awake ? 8.5 : 2.6) * dt; this.yaw += clamp(e * Math.min(1, dt * 11), -r, r); t.root.position.copy(this.pos); t.root.rotation.y = this.yaw; t.update(dt, { vel: this.vel, aim: this.look, aiming: this.reloadT > 0 ? .2 : this.aimW, crouch: this.crouch, alert: this.awake ? 1 : 0 }); this.tread(dt);
  }
  /** 腳步聲 */
  tread(dt) {
    const v = Math.hypot(this.vel.x, this.vel.z); this.stepD = (this.stepD ?? 0) + v * dt; if (this.stepD > (v > 2.6 ? 1.35 : .8)) { this.stepD = 0; if (this.d < 18) this.g.audio.step(this.g.surfaceAt(this.pos), { pos: this.pos, gain: this.kind === 'heavy' ? 1.3 : .9, run: v > 2.6 }); }
  }
  dispose() { this.release(); this.t.dispose(); }
}

export class Director {
  constructor(g, kit) { this.g = g; this.kit = kit; this.diff = DIFF.normal; this.list = []; this.tokens = new Set(); this.last = V(); this.time = 0; this.lastSeen = -99; this.lastShot = -99; this.took = 0; this.grace = 0; this.nadeCd = 12; this.nades = true; this.still = 0; this.anchor = V(); this.maxBodies = 6; this.chat = 4; this.sight = 48; }
  clear() { for (const f of this.list) f.dispose(); this.list.length = 0; this.tokens.clear(); this.nadeCd = 12; this.grace = 0; this.took = 0; this.lastShot = -99; }
  spawn(o) { const f = new Foe(this, o); this.list.push(f); return f; }
  /** 要畫、要投影子的人。多人合作時還包括不在 list 裡的隊友。 */
  get bodies() { return this.list; }
  alive(group) { let n = 0; for (const f of this.list) if (!f.dead && (!group || f.group === group)) n++; return n; }
  /** 場上的玩家（敵兵會避開，不會疊在人身上） */
  get crowd() { const a = this.one ??= []; a[0] = this.g.player; return a; }
  harm(p, n, from, kind) { this.g.hurt(n, from, kind); }
  get fighting() { for (const f of this.list) if (!f.dead && f.awake) return true; return false; }
  alert(group, by) { let first = true; for (const f of this.list) if (!f.dead && f.group === group && !f.awake) { f.wake(f === by ? .12 : rnd(.25, .9)); if (first) { this.g.audio.play('radio_alert', { pos: (by || f).eye() }); first = false; } } if (!first) { this.last.copy(this.g.player.pos); this.grace = Math.max(this.grace, .35); } }
  /** 聽到槍聲或爆炸：同一組全部驚醒。 */
  noise(p, r) { for (const f of this.list) if (!f.dead && !f.awake && !f.deaf && f.pos.distanceTo(p) < r && (f.los || f.pos.distanceTo(p) < r * .55)) { this.alert(f.group, f); } }
  seen(p) { this.last.copy(p); this.lastSeen = this.time; }
  /** 太久沒人看到玩家：搜索的落點慢慢靠近真正的位置（聽腳步、互相回報），剩下的一兩隻才不會在別處繞圈。 */
  warm(dt) { if ((this.warmT = (this.warmT ?? 0) - dt) > 0) return; this.warmT = 1.5; let n = 0; for (const f of this.list) if (!f.dead && f.awake) n++; if (n && !this.g.player.dead && this.time - this.lastSeen > (n < 3 ? 5 : 8)) this.last.lerp(this.g.player.pos, .6); }
  canShoot() { return this.tokens.size < this.diff.tokens + 1; }
  take(f) { if (this.tokens.has(f)) return true; if (this.tokens.size >= this.diff.tokens) { let w = null; for (const t of this.tokens) if (t.d > f.d + 6 && t.burst <= 0) w = t; if (!w) return false; this.tokens.delete(w); } this.tokens.add(f); return true; }
  /** 敵方的一發子彈：算命中率、曳光、彈著與擦身聲。m 是槍口；戰車的機槍也走這裡。 */
  round(m, { snd, dmg, acc, losT = 1, scale = 1, hi = false }) {
    const g = this.g, p = g.player, { hit, to, aim, dist } = this.roll(m, p, acc, losT, hi); g.fx.muzzle(m, aim, { big: scale }); g.audio.gun(snd, { pos: m }); const d = V().subVectors(to, m).normalize(), r = g.world.bullet(m, d, 80), end = r.hit ? r.hit.dist : 80;
    for (const q of r.glass) g.fx.impact(q.point, q.normal, 'glass'); if (hit && end > dist - .5) { g.fx.tracer(m, to.addScaledVector(d, -.7), 190, false); g.hurt(dmg * this.diff.dmg * rnd(.85, 1.15), m, 'bullet'); this.took += dmg * this.diff.dmg; } else this.graze(m, d, end, r.hit);
    this.lastShot = this.time;
  }
  /** 這一發打不打得中、往哪裡打。 */
  roll(m, p, acc, losT, hi) {
    const body = V(p.pos.x, hi ? p.cam.y - .05 : p.pos.y + p.h * .66, p.pos.z), dist = m.distanceTo(body), aim = V().subVectors(body, m).normalize();
    let P = acc * this.diff.acc * clamp(1.25 - dist / 30, .28, 1.1) * (1 - .42 * Math.min(1, p.speed / 5)) * (p.crouch > .5 ? .84 : 1) * (.30 + .70 * Math.min(1, losT / 1.5)); if (this.grace > 0 || (p.took ?? this.took) > this.diff.cap) P = 0;
    const hit = Math.random() < P, to = hit ? body.add(V(rnd(-.1, .1), hi ? rnd(-.03, .1) : rnd(-.18, .2), rnd(-.1, .1))) : (() => { const s = V(p.cam.x - m.x, 0, p.cam.z - m.z).normalize(), o = rnd(.30, 1.05) * (Math.random() < .5 ? -1 : 1); return V(p.cam.x - s.z * o, p.cam.y + rnd(-.55, .40), p.cam.z + s.x * o); })(); return { hit, to, aim, dist };
  }
  /** 沒打中人的那發：曳光、彈著、從耳邊擦過的聲音。 */
  graze(m, d, end, hit) {
    const g = this.g, p = g.player, e = V().copy(m).addScaledVector(d, end); g.fx.tracer(m, e, 190, false); if (hit) { g.fx.impact(hit.point, hit.normal, hit.surf, { decal: hit.decal }); g.audio.impact(hit.surf === 'brick' ? 'concrete' : hit.surf, { pos: hit.point, gain: .8 }); } const s = V().subVectors(p.cam, m), t = clamp(s.dot(d), 0, end), c = V().copy(m).addScaledVector(d, t), md = c.distanceTo(p.cam); if (md < 1.6 && t > 1.5) { g.audio.play('whiz', { pos: c, gain: 1.2 - md * .4 }); p.shake(.07); }
  }
  wantNade(f) { return this.nades && this.nadeCd <= 0 && this.still > 4 && f.kind === 'rifle' && f.d > 5 && f.d < 15 && f.lostT > .8; }
  laser(f, k) { this.g.onLaser?.(f, clamp(k, 0, 1)); }
  blast(o, r) { for (const f of this.list) if (!f.dead) { if (!f.awake) this.alert(f.group, f); if (f.pos.distanceTo(o) < r * 1.4) f.supp = 1.2; } }
  onDeath(f) { this.g.onFoeDead?.(f); const n = this.list.filter(q => q.dead); if (n.length > this.maxBodies) { n.sort((a, b) => (b.t.asleep - a.t.asleep) || (b.d - a.d) || (b.deadT - a.deadT)); const q = n[0]; if (q !== f) { q.dispose(); this.list.splice(this.list.indexOf(q), 1); } } }
  update(dt) {
    const p = this.g.player; this.time += dt; this.grace -= dt; this.nadeCd -= dt; this.took = Math.max(0, this.took - this.diff.cap * dt); this.warm(dt); if (p.pos.distanceTo(this.anchor) > 1.8) { this.anchor.copy(p.pos); this.still = 0; } else this.still += dt;
    for (const f of this.list) f.update(dt); for (const t of this.tokens) if (t.dead || !t.awake || (!t.los && t.lostT > 1)) this.tokens.delete(t); if (this.fighting) { this.chat -= dt; if (this.chat <= 0) { this.chat = rnd(4, 9); const a = this.list.filter(f => !f.dead && f.awake && f.d < 22); if (a.length) this.g.audio.play(Math.random() < .6 ? 'radio_combat' : 'radio_squelch', { pos: a[Math.random() * a.length | 0].eye(), gain: .8 }); } }
    this.render();
  }
  /** 接觸陰影、動態投影、看不到的房間不畫。 */
  render() {
    const { e, level, player: p, fx } = this.g, S = e.S, all = fx.crowd = this.bodies, near = all.filter(f => f.d < 22 || f.d === undefined).sort((a, b) => a.d - b.d), vis = level.vis; e.casters = this.castList ??= []; e.casters.length = 0; let n = this.g.boss?.occ(S.uOcc.value, 0) ?? 0; for (const f of all) { const r = level.roomAt(f.pos), on = !vis || !r || vis.has(r) || f.d < 3; f.t.root.visible = on; if (on && f.d < 15) for (const m of f.meshes) if (m !== f.t.eyes) e.casters.push(m); const l = f.d > 13 ? 1 : 0; if (f.t.lod !== l) f.t.setLod(l); }
    for (const f of near) { if (n >= 8) break; if (f.dead) { const h = f.t.joint('hips', this.jv ??= V()); S.uOcc.value[n++].set(h.x, h.y, h.z, .30); continue; }
      if (this.feet && f.d < 10 && n < 7) for (const [a, b] of FEET) { const h = f.t.joint(a, this.jv ??= V()), q = f.t.joint(b, this.jw ??= V()); S.uOcc.value[n++].set((h.x + q.x) / 2, (h.y + q.y) / 2, (h.z + q.z) / 2, .18); }   // feet（預設關）：陰影跟著兩隻腳，跨步時腳下才不會是空的
      else S.uOcc.value[n++].set(f.pos.x, f.pos.y + .12, f.pos.z, .24); if (n < 8) S.uOcc.value[n++].set(f.pos.x, f.pos.y + (f.crouch > .5 ? .7 : 1.05), f.pos.z, .30); } S.uNO.value = n;
  }
}
