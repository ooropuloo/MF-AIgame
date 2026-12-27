import * as THREE from 'three';

// 骨頭編號與 trooper.js 的 J 相同
const HIPS = 0, SPINE = 1, SPINE1 = 2, CHEST = 3, NECK = 4, HEAD = 5, ANG = [3, 4, 5];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), rx = a => Q().setFromAxisAngle(V(1, 0, 0), a);

/** a→b 是膠囊兩端（綁定姿勢的骨頭，或直接給座標），r 半徑，m 質量，up 上一節身體。
 *  ball：球關節；mid 是活動範圍的中心，lim 是三軸（前後彎、扭轉、側彎）的角度範圍。hinge：只能單軸彎曲（膝、肘）。 */
const LIMBS = [
  { name: 'hips', j: HIPS, a: [0.085, 0.95, 0], b: [-0.085, 0.95, 0], r: 0.115, m: 13 },
  { name: 'chest', j: SPINE1, up: 'hips', a: [0, 1.24, 0], b: [0, 1.42, -0.01], r: 0.135, m: 22, ball: { mid: 0, lim: [[-0.4, 0.8], [-0.6, 0.6], [-0.45, 0.45]] } },
  { name: 'head', j: HEAD, up: 'chest', a: [0, 1.69, 0], b: [0, 1.735, 0.01], r: 0.115, m: 6, ball: { mid: 0, lim: [[-0.55, 0.65], [-0.9, 0.9], [-0.5, 0.5]] } },
];
for (const [s, k, o] of [[1, 'L', 0], [-1, 'R', 4]]) {
  const arm = 7 + o, fore = 8 + o, hand = 9 + o, thigh = 14 + o, shin = 15 + o, foot = 16 + o, toe = 17 + o;
  LIMBS.push({ name: 'arm' + k, j: arm, up: 'chest', a: arm, b: fore, r: 0.05, m: 2.4, ball: { mid: -0.95, lim: [[-1.5, 1.35], [-0.9, 0.9], [-1, 1]] } });
  LIMBS.push({ name: 'fore' + k, j: fore, up: 'arm' + k, a: fore, b: hand, ext: 0.1, r: 0.042, m: 2, hinge: { limb: 'arm' + k, lim: [-0.2, 2.1] } });
  LIMBS.push({ name: 'thigh' + k, j: thigh, up: 'hips', a: thigh, b: shin, r: 0.078, m: 8.5, ball: { mid: -0.6, lim: [[-1.05, 0.95], [-0.45, 0.45], [-0.5, 0.5]] } });
  LIMBS.push({ name: 'shin' + k, j: shin, up: 'thigh' + k, a: shin, b: foot, r: 0.056, m: 4, hinge: { limb: 'leg' + k, lim: [0.06, 2.35] } });
  LIMBS.push({ name: 'foot' + k, j: foot, up: 'shin' + k, a: foot, b: toe, back: 0.045, ext: 0.03, r: 0.042, m: 1.4, ball: { mid: 0, lim: [[-0.35, 0.75], [-0.2, 0.2], [-0.25, 0.25]] } });
}
const PART = { head: 'head', torso: 'chest', arm: 'armR', leg: 'thighR' };
const t1 = V(), t2 = V(), t3 = V(), r1 = Q(), r2 = Q(), Y = V(0, 1, 0);

/** 死亡時把目前姿勢與速度交給 Rapier。只跟場景碰撞，不跟自己碰撞：姿勢由關節角度限制維持，才不會一開始就因重疊而彈開。 */
export class Ragdoll {
  constructor(t, impulse, part) {
    const { phys, limbs } = t.kit, { RAPIER, world } = phys, s = t.s, rest = t.rest; this.t = t; this.world = world; this.time = 0; this.still = 0; this.bodies = {}; this.done = false;
    const groups = ((4 << 16) | 1) >>> 0, dt = Math.max(t.lastDt, 1 / 240), yaw = Q().setFromAxisAngle(Y, t.root.rotation.y), yawP = Q().setFromAxisAngle(Y, t.prevYaw), pt = v => (typeof v === 'number' ? rest[v] : V(...v));
    this.clav = [6, 10].map(j => t.q[CHEST].clone().invert().multiply(t.q[j])); this.clavP = [6, 10].map(j => t.p[j].clone().sub(t.p[CHEST]).applyQuaternion(t.q[CHEST].clone().invert()));
    for (const L of LIMBS) {
      const q = t.q[L.j].clone(), off = Q(); let up = L.up && this.bodies[L.up];
      if (L.hinge) {
        // 前臂帶著手腕的扭轉，膝肘卻只能單軸彎；多出來的扭轉留給外觀，不進物理
        const h = limbs[L.hinge.limb].h0, rel = up.q.clone().invert().multiply(q), k = rel.x * h.x + rel.y * h.y + rel.z * h.z; r1.set(h.x * k, h.y * k, h.z * k, rel.w).normalize(); const clean = up.q.clone().multiply(r1); off.copy(clean).invert().multiply(q); q.copy(clean);
      }
      const at = t.toWorld(t.p[L.j].clone()), wq = yaw.clone().multiply(q), before = t.pp[L.j].clone().multiplyScalar(s).applyQuaternion(yawP).add(t.prevRoot), vel = at.clone().sub(before).multiplyScalar(1 / dt).clampLength(0, 6), dq = yaw.clone().multiply(t.q[L.j]).multiply(yawP.clone().multiply(t.pq[L.j]).invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
      const spin = V(dq.x, dq.y, dq.z).multiplyScalar(2 / dt).clampLength(0, 9);
      const rb = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(wq).setLinvel(vel.x, vel.y, vel.z).setAngvel(spin).setLinearDamping(0.08).setAngularDamping(1.1).setCcdEnabled(L.m > 5).setAdditionalSolverIterations(4));
      const a = pt(L.a).clone(), b = pt(L.b).clone(), d = b.clone().sub(a).normalize(); if (L.ext) b.addScaledVector(d, L.ext); if (L.back) a.addScaledVector(d, -L.back); a.sub(rest[L.j]).multiplyScalar(s); b.sub(rest[L.j]).multiplyScalar(s);
      const c = a.clone().add(b).multiplyScalar(0.5); world.createCollider(RAPIER.ColliderDesc.capsule(a.distanceTo(b) / 2, L.r * s).setTranslation(c.x, c.y, c.z).setRotation(r1.setFromUnitVectors(Y, d)).setMass(L.m * s ** 3).setFriction(0.95).setRestitution(0).setCollisionGroups(groups), rb);
      const B = this.bodies[L.name] = { L, rb, q, off, wq, at };
      if (!up) continue;
      const anchor = at.clone().sub(up.at).applyQuaternion(up.wq.clone().invert()); let jt;
      if (L.hinge) { jt = world.createImpulseJoint(RAPIER.JointData.revolute(anchor, V(), limbs[L.hinge.limb].h0), up.rb, rb, true); const h = limbs[L.hinge.limb].h0, rel = up.q.clone().invert().multiply(q), now = 2 * Math.atan2(rel.x * h.x + rel.y * h.y + rel.z * h.z, rel.w); jt.setLimits(Math.min(L.hinge.lim[0], now - 0.02), Math.max(L.hinge.lim[1], now + 0.02)); jt.configureMotorVelocity(0, 2.5); }
      else {
        jt = world.createImpulseJoint(RAPIER.JointData.spherical(anchor, V()), up.rb, rb, true); const mid = rx(L.ball.mid); jt.setFrameX1(mid);
        // 球關節的角度限制在 JS 介面沒有對應方法，底層其實支援，所以直接呼叫 rawSet。
        // 死亡瞬間的姿勢可能已經超出活動範圍（例如舉槍的肩膀），先放寬到容得下，不然會被限制彈飛
        const rel = up.q.clone().multiply(mid).invert().multiply(q); if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);
        [rel.x, rel.y, rel.z].forEach((v, i) => { const now = 2 * Math.asin(Math.max(-1, Math.min(1, v))), [lo, hi] = L.ball.lim[i]; jt.rawSet.jointSetLimits(jt.handle, ANG[i], Math.min(lo, now - 0.03), Math.max(hi, now + 0.03)); jt.rawSet.jointConfigureMotorVelocity(jt.handle, ANG[i], 0, 3); });
      }
      jt.setContactsEnabled(false);
    }
    this.#gun(RAPIER, yaw, groups, s); this.#push(impulse, part);
  }
  #gun(RAPIER, yaw, groups, s) {
    const t = this.t, at = t.toWorld(t.gp.clone()), hand = this.bodies.foreR.rb.linvel(), rb = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(yaw.clone().multiply(t.gq)).setLinvel(hand.x, hand.y, hand.z).setAngvel({ x: (t.rand() - 0.5) * 3, y: (t.rand() - 0.5) * 3, z: (t.rand() - 0.5) * 5 }).setAngularDamping(0.8).setCcdEnabled(true));
    const m = t.gun.muzzle, b = t.gun.butt, half = (b.z - m.z) / 2; this.world.createCollider(RAPIER.ColliderDesc.roundCuboid(0.012 * s, 0.022 * s, (half - 0.02) * s, 0.01).setTranslation(0, m.y * 0.7 * s, (b.z + m.z) / 2 * s).setMass(3).setFriction(0.8).setRestitution(0.12).setCollisionGroups(groups), rb);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.014 * s, 0.05 * s, 0.03 * s).setTranslation(0, -0.07 * s, (t.gun.butt.z > 0.3 ? 0.01 : -0.28) * s).setMass(0.5).setCollisionGroups(groups), rb); this.gun = rb;
  }
  /** 衝量（公斤·公尺／秒）：命中部位最多加速到 5 m/s，其餘由軀幹吸收。 */
  #push(I, part) {
    const n = I.length(); if (n < 1e-3) return; const d = I.clone().multiplyScalar(1 / n), hit = this.bodies[PART[part] ?? part] ?? this.bodies.chest, own = Math.min(n * 0.45, hit.L.m * 5), left = Math.min(n - own, 260), c = hit.rb.translation();
    hit.rb.applyImpulseAtPoint(t1.copy(d).multiplyScalar(own), t2.set(c.x, c.y + (part === 'head' ? 0.1 : 0), c.z), true); this.bodies.chest.rb.applyImpulse(t1.copy(d).multiplyScalar(left * 0.62), true); this.bodies.hips.rb.applyImpulse(t1.copy(d).multiplyScalar(left * 0.38), true);
  }
  update(dt) {
    if (this.done) return; const { t, bodies } = this, { p, q, rest, s, root } = t; this.time += dt; const inv = r1.setFromAxisAngle(Y, -root.rotation.y).clone(), settle = Math.exp(-dt * 5); let fast = 0;
    for (const B of Object.values(bodies)) {
      const w = B.rb.translation(), o = B.rb.rotation(), v = B.rb.linvel(), a = B.rb.angvel(), j = B.L.j; fast = Math.max(fast, Math.hypot(v.x, v.y, v.z), Math.hypot(a.x, a.y, a.z) * 0.2);
      p[j].set(w.x, w.y, w.z).sub(root.position).applyQuaternion(inv).multiplyScalar(1 / s); q[j].set(o.x, o.y, o.z, o.w).premultiply(inv); B.dq = (B.dq ??= Q()).copy(q[j]);
      if (B.L.hinge) { B.off.slerp(r2.identity(), 1 - settle); q[j].multiply(B.off); }
    }
    // 物理只算主要骨節，其餘由鄰骨內插
    const step = (a, b) => p[b].subVectors(rest[b], rest[a]).applyQuaternion(q[a]).add(p[a]);
    q[SPINE].slerpQuaternions(q[HIPS], q[SPINE1], 0.45); step(HIPS, SPINE); q[CHEST].copy(q[SPINE1]); step(SPINE1, CHEST); q[NECK].slerpQuaternions(q[CHEST], q[HEAD], 0.5); step(CHEST, NECK);
    [6, 10].forEach((c, i) => { q[c].multiplyQuaternions(q[CHEST], this.clav[i]); p[c].copy(this.clavP[i]).applyQuaternion(q[CHEST]).add(p[CHEST]); const fore = c + 2, hand = c + 3; q[hand].slerp(r2.copy(q[fore]), 1 - Math.exp(-dt * 9)); step(fore, hand); });
    for (const f of [16, 20]) { q[f + 1].copy(q[f]); step(f, f + 1); }
    const g = this.gun.translation(), o = this.gun.rotation(); t.gp.set(g.x, g.y, g.z).sub(root.position).applyQuaternion(inv).multiplyScalar(1 / s); t.gq.set(o.x, o.y, o.z, o.w).premultiply(inv);
    this.still = fast < 0.12 ? this.still + dt : 0;
    // 3 秒後還在慢慢滑的，阻尼逐步加大讓它自己停下，休眠時才不會突然定格
    if (this.time > 3 && fast < 0.6) { const d = 1.5 + (this.time - 3) * 25; for (const B of Object.values(bodies)) { B.rb.setLinearDamping(d); B.rb.setAngularDamping(d); } }
    // 約 4 秒後休眠；還在滾落（例如樓梯）就多等一下，但不超過 8 秒
    if (this.time > 8 || (this.time > 3 && this.still > 0.35) || (this.time > 4 && fast < 0.6)) this.dispose();
  }
  dispose() { if (this.done) return; this.done = true; for (const B of Object.values(this.bodies)) this.world.removeRigidBody(B.rb); this.world.removeRigidBody(this.gun); }
}
