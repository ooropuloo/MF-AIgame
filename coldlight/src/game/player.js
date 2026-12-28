import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = Math.PI / 180, clamp = THREE.MathUtils.clamp, damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt), smooth = t => t * t * (3 - 2 * t);
const R = .29, HS = 1.74, HC = 1.12, EYE_S = 1.62, EYE_C = .98;

export class Player {
  constructor(phys, world) {
    this.phys = phys; this.world = world; const { RAPIER: K } = phys; this.pos = V(); this.vel = V(); this.yaw = 0; this.pitch = 0; this.recoil = V(); this.recoilV = V(); this.punch = V(); this.punchV = V(); this.h = HS; this.eye = EYE_S; this.crouch = 0; this.crouching = false; this.ground = true; this.air = 0; this.ads = 0; this.sprint = 0; this.step = 0; this.dip = 0; this.dipV = 0; this.fov = 62; this.trauma = 0; this.t = 0; this.look = [0, 0];
    this.maxHp = 100; this.hp = 100; this.regenWait = 0; this.mod = { speed: 1, regen: 1, dmg: 1 }; this.dead = false; this.body = phys.world.createRigidBody(K.RigidBodyDesc.kinematicPositionBased()); this.col = phys.world.createCollider(K.ColliderDesc.capsule(HS / 2 - R, R).setCollisionGroups(phys.GROUP.PLAYER), this.body); this.cc = phys.world.createCharacterController(.02); this.cc.enableSnapToGround(.28); this.cc.setMaxSlopeClimbAngle(50 * D); this.cc.setSlideEnabled(true); this.cam = V(0, EYE_S, 0); this.fwd = V(0, 0, -1); this.speed = 0; this.running = false; this.bobY = 0; this.lift = 0;
  }
  /** 掉出地板時的保底；換關時由主程式指定 */
  minY = -.5; safeY = () => 0;
  /** 上坡補償（0 不補、1 補滿）：碰撞修正會把上坡的水平速度吃掉三分之二，大樓梯在火線下的關卡由任務腳本打開。 */
  climb = 0; rise = 0; tryT = 0; tryN = 0; hop = 0;
  /** 倒下時鏡頭歪幾度；peek：多人連線倒在地上等人救的時候還能轉頭看 */
  tilt = 52; peek = false; chill = 0;
  spawn(x, z, yaw = 0) { this.pos.set(x, this.safeY(x, z) + .02, z); this.vel.set(0, 0, 0); this.yaw = yaw * D; this.pitch = 0; this.hp = this.maxHp; this.dead = false; this.chill = 0; this.crouching = false; this.crouch = 0; this.trauma = 0; this.recoil.set(0, 0, 0); this.recoilV.set(0, 0, 0); this.punch.set(0, 0, 0); this.punchV.set(0, 0, 0); this.ads = 0; this.sprint = 0; this.regenWait = 0; this.speed = 0; this.running = false; this.bobY = 0; this.dip = this.dipV = 0; this.fall = 0; this.air = 0; this.lift = 0; this.sync(); }
  sync() { const c = { x: this.pos.x, y: this.pos.y + this.h / 2, z: this.pos.z }; this.body.setTranslation(c, true); this.body.setNextKinematicTranslation(c); this.col.setTranslation(c); }
  /** 站起來前先看頭上有沒有空間。 */
  canStand() { return !this.world.cast(V(this.pos.x, this.pos.y + this.h - .1, this.pos.z), V(0, 1, 0), HS - this.h + .16, false); }
  /** 往（dx, dz）走會不會碰到一階踩得上去的矮階（5～35 公分）；是就回傳階面高度，不是回傳 0。引擎內建的自動上階在低速或起伏地面上會失效，所以自己找。 */
  ledge(dx, dz, reach = .37) {
    const { pos: p, h } = this, { world: W, RAPIER: K, GROUP: { PLAYER: g } } = this.phys, I = { x: 0, y: 0, z: 0, w: 1 }, y0 = p.y + .7, r = W.castRayAndGetNormal(new K.Ray({ x: p.x + dx * reach, y: y0, z: p.z + dz * reach }, { x: 0, y: -1, z: 0 }), .7, true, undefined, g, this.col); if (!r) return 0;
    const top = y0 - r.timeOfImpact, up = top - p.y; if (up < .05 || up > .35 || r.normal.y < .7) return 0; const cast = (y, d, L) => W.castShape({ x: p.x, y: y + h / 2, z: p.z }, I, d, this.col.shape, 0, L, false, undefined, g, this.col);
    if (cast(p.y + .03, { x: 0, y: 1, z: 0 }, up)) return 0; const f = cast(top + .04, { x: dx, y: 0, z: dz }, .14); return f && f.normal1.x * dx + f.normal1.z * dz < -.5 ? 0 : top;   // 只是側面擦到牆或橫木不算擋住
  }
  update(dt, I, io) {
    this.t += dt; const m = this.dead ? { x: 0, y: 0, lx: this.peek ? I.lx : 0, ly: this.peek ? I.ly : 0, run: false } : I, k = 1 - this.ads * (1 - (io.adsSens ?? .52)); this.look[0] = -m.lx * k; this.look[1] = -m.ly * k; this.yaw += this.look[0] * D; this.pitch = clamp(this.pitch + this.look[1] * D, -1.48, 1.48);
    if (io.crouchPressed) this.crouching = !this.crouching || !this.canStand(); if (this.crouching && (io.jumpPressed || (m.run && m.y > .5 && !this.adsHeld)) && this.canStand()) this.crouching = false;   // 蹲著按跳：站起來同時跳。被隊友救起來時是蹲著的，只站起來會以為跳躍壞了
    const want = this.crouching ? 1 : 0; if (want < this.crouch && !this.canStand()) this.crouching = true; else this.crouch = clamp(this.crouch + Math.sign(want - this.crouch) * dt * 5.2, Math.min(want, this.crouch), Math.max(want, this.crouch)); const cs = smooth(this.crouch), h = HS + (HC - HS) * cs; if (Math.abs(h - this.h) > .004) { this.h = h; this.col.setHalfHeight(h / 2 - R); }
    const moving = Math.hypot(m.x, m.y), run = m.run && m.y > .45 && !this.crouching && !io.block && this.ads < .3; this.running = run && moving > .3; this.sprint = damp(this.sprint, this.running && this.ground ? 1 : 0, 9, dt); this.adsHeld = io.ads; this.ads = clamp(this.ads + ((io.ads && !this.running) ? 1 : -1) * dt / (io.adsTime ?? .20), 0, 1);
    const sp = (this.running ? 5.5 : this.crouch > .5 ? 1.75 : 3.35) * (1 - .40 * this.ads) * this.mod.speed * (this.chill > 0 ? .55 : 1) * (m.y < -.1 ? .86 : 1) * Math.min(1, moving), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), n = moving || 1, wx = (m.x * cy - m.y * sy) / n * sp, wz = (-m.x * sy - m.y * cy) / n * sp, a = this.ground ? (moving ? 13 : 15) : 2.2; this.vel.x = damp(this.vel.x, wx, a, dt); this.vel.z = damp(this.vel.z, wz, a, dt);
    if (io.jumpPressed && this.air < .10 && !this.dead && !this.crouching) { this.vel.y = 4.35; this.ground = false; this.air = 1; io.onJump?.(); } this.vel.y -= 13.2 * dt;
    this.tryT -= dt; this.hop = moving > .3 && this.ground && this.vel.y < 0 ? this.hop - dt : 0; const free = this.hop > 0; this.sync(); const g = this.phys.GROUP.PLAYER; const up = this.ground && this.vel.y < 0 ? this.climb * this.rise * Math.hypot(this.vel.x, this.vel.z) : 0; this.cc.computeColliderMovement(this.col, { x: this.vel.x * dt, y: free ? 0 : (this.vel.y + up) * dt, z: this.vel.z * dt }, undefined, g); let mv = this.cc.computedMovement(); const was = this.ground, vy = this.vel.y; this.ground = this.cc.computedGrounded() || free;
    // 被矮階擋住：前面踩得上去就抬到階面高度，走上去之前先不受重力；正前方不行就輪流往左右偏一點找
    if (was && !free && moving > .3 && this.tryT <= 0 && Math.hypot(mv.x, mv.z) < .4 * sp * dt) { const L = Math.hypot(wx, wz) || 1, a = [0, .6, -.6][this.tryN % 3], s = Math.sin(a) / L, c = Math.cos(a) / L, top = this.ledge(wx * c - wz * s, wx * s + wz * c, .37 / Math.cos(a)); if (top) { mv = { x: 0, y: top + .02 - this.pos.y, z: 0 }; this.hop = .42 / Math.max(L, .6); this.ground = true; this.vel.x = wx; this.vel.z = wz; } else { this.tryN++; this.tryT = .05; } }
    // 站著不動不准沿斜坡往下滑（重力會被投影到坡面上，每秒滑四十公分）；位移不超過自己剩下的速度，超過 50 度的陡坡才放它滑
    if (was && this.ground && !free && moving < .05) { const got = Math.hypot(mv.x, mv.z), own = Math.hypot(this.vel.x, this.vel.z) * dt; if (got > own && -mv.y < got * 1.2) { const s = own < .002 ? 0 : own / got; mv = { x: mv.x * s, y: mv.y * s, z: mv.z * s }; } }
    const mh = Math.hypot(mv.x, mv.z); if (was && this.ground && Math.abs(mv.y) > .05 + mh * 1.25) this.lift = clamp(this.lift - mv.y, -.4, .4); this.lift = damp(this.lift, 0, 13, dt);   // 一格就上了一階，鏡頭慢慢跟上
    this.rise = this.climb && this.ground && mh > 1e-4 ? damp(this.rise, clamp(mv.y / mh, 0, .8), 30, dt) : 0; this.pos.x += mv.x; this.pos.y += mv.y; this.pos.z += mv.z; if (this.pos.y < this.minY) { this.pos.y = this.safeY(this.pos.x, this.pos.z) + .05; this.vel.y = 0; }
    this.vel.x = damp(this.vel.x, mv.x / dt, 30, dt); this.vel.z = damp(this.vel.z, mv.z / dt, 30, dt); if (this.ground) { if (!was && this.air > .12) { this.dipV -= Math.min(2.4, -vy * .32); io.onLand?.(Math.min(1, -vy / 7)); } this.vel.y = -.6; this.air = 0; } else { this.air += dt; if (mv.y > -1e-4 && this.vel.y > 0 && mv.y < this.vel.y * dt * .3) this.vel.y = 0; }
    const v = this.speed = Math.hypot(mv.x, mv.z) / dt; if (this.ground && v > .5) { this.step += v * dt; const L = this.running ? 1.32 : this.crouch > .5 ? .82 : .88; if (this.step > L) { this.step = 0; io.onStep?.(this.running, this.crouch > .5); } }
    // 鏡頭：後座與受擊用彈簧，落地下沉另外一條
    for (let i = 0, q = 3, d = dt / q; i < q; i++) { this.recoil.addScaledVector(this.recoilV, d); this.recoilV.addScaledVector(this.recoil, -92 * d).multiplyScalar(Math.exp(-16 * d)); this.punchV.addScaledVector(this.punch, -260 * d).multiplyScalar(Math.exp(-17 * d)); this.punch.addScaledVector(this.punchV, d); this.dipV += (-190 * this.dip - 19 * this.dipV) * d; this.dip += this.dipV * d; }
    this.trauma = Math.max(0, this.trauma - dt * 1.1); this.eye = EYE_S + (EYE_C - EYE_S) * cs; if (this.dead) this.fall = Math.min(1, (this.fall ?? 0) + dt * 1.5); else this.fall = Math.max(0, (this.fall ?? 0) - dt * 2.4);
    if (!this.dead && this.hp < this.maxHp) { this.regenWait -= dt; if (this.regenWait <= 0) this.hp = Math.min(this.maxHp, this.hp + 26 * this.mod.regen * dt); }
  }
  camera(c, baseFov, dt) {
    const b = Math.min(1, this.speed / 3.2) * (this.ground ? 1 : 0), ph = this.step / (this.running ? 1.32 : .88) * Math.PI, s = (1 - .75 * this.ads) * (this.running ? 1.7 : 1) * (this.bobScale ?? 1), by = this.bobY = damp(this.bobY ?? 0, -Math.sin(ph) * .020 * b * s, 16, dt), q = this.trauma * this.trauma, sh = (f, o) => Math.sin(this.t * f + o) * Math.sin(this.t * f * .37 + o * 2) * q, f = smooth(this.fall || 0);
    c.position.set(this.pos.x, this.pos.y + this.eye + by + this.lift + this.dip * .055 - f * (this.eye - .28), this.pos.z); this.cam.copy(c.position); c.position.x += sh(41, 1) * .03; c.position.y += sh(47, 2) * .03;
    const sw = (this.swayK || 0) * smooth(this.ads) * (1 - .68 * this.crouch) * (1 + .9 * Math.min(1, this.speed / 1.6)), wx = sw * (Math.sin(this.t * .83) + .45 * Math.sin(this.t * 1.91 + 1.3)), wy = sw * (Math.sin(this.t * 1.17 + .6) + .4 * Math.sin(this.t * 2.37)); c.rotation.set(clamp(this.pitch + (wy + this.recoil.x + this.punch.x + sh(37, 3) * 2.4) * D, -1.55, 1.55), this.yaw + (wx + this.recoil.y + this.punch.y + sh(33, 4) * 2.4) * D, (this.punch.z + sh(29, 5) * 3 + f * this.tilt) * D, 'YXZ'); const zoom = smooth(this.ads), fov = baseFov * (1 - .20 * zoom) + this.sprint * 3.5; this.fov = damp(this.fov, fov, 16, dt); if (Math.abs(c.fov - this.fov) > .01) { c.fov = this.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld(true); this.fwd.set(0, 0, -1).applyQuaternion(c.quaternion);
  }
  kick(x, y) { this.recoilV.x += x * 16; this.recoilV.y += y * 16; this.pitch = clamp(this.pitch + x * .22 * D, -1.48, 1.48); this.yaw += y * .22 * D; }
  hurt(n, dir) { if (this.dead) return 0; n *= this.mod.dmg; this.hp -= n; this.regenWait = 4.2; const s = Math.min(1.6, .5 + n / 22), a = dir ? Math.atan2(-dir.x, -dir.z) - this.yaw : 0; this.punchV.x += Math.cos(a) * 26 * s; this.punchV.z += Math.sin(a) * 60 * s; this.punchV.y += (Math.random() - .5) * 22 * s; if (this.hp <= 0) { this.hp = 0; this.dead = true; } return n; }
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
}
