// 第四關的頭目戰車。TankModel 管外觀（車體、砲塔、砲管、實例化的輪組與履帶）與射線；Tank 管行為。
// 座標跟敵兵一樣：車頭朝 +Z，yaw 0 朝 +Z、90 朝 +X。零件的頂點都相對於自己的樞軸（meta.piv）。
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { HEAD } from '../core/glsl.js';
import { dynMaterial } from '../core/dynamic.js';
import { readPack } from './trooper.js';
import { TANK } from '../net/proto.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = Math.PI / 180, rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt), wrap = a => a - 6.283185 * Math.round(a / 6.283185), toward = (a, b, s) => a + clamp(b - a, -s, s);
const PUFF = 0, FLASH = 6, CHIP = 13, GLOW = 14, FIRE = 15, UP = V(0, 1, 0);

/** 讀模型與貼圖。只有會出現戰車的關卡才載入。 */
export async function loadTankKit(e, base = 'assets/boss/') {
  const { meta, a } = await readPack(base + 'tank.bin'), T = (n, srgb) => e.tex.get('tank_' + n, { url: `${base}tank_${n}.webp`, flip: false, srgb, aniso: 8, wrap: THREE.ClampToEdgeWrapping }), geo = {};
  for (const n of meta.parts) {
    const g = geo[n] = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a[n + '_pos'], 3)); g.setAttribute('normal', new THREE.BufferAttribute(a[n + '_nor'], 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(a[n + '_uv'], 2, true)); g.setIndex(new THREE.BufferAttribute(a[n + '_idx'], 1)); g.computeBoundingSphere();
  }
  const src = { map: T('color', true), nor: T('normal'), orm: T('orm'), ormAO: true }; return { meta, geo, src };
}

/** 綠眼鏡頭：中心亮、邊緣暗的一顆玻璃，亮度由 uK 控制。 */
function eyeMaterial(e) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...e.S, uC: { value: new THREE.Vector3(.10, 1, .52) }, uK: { value: .4 } },
    vertexShader: 'out vec3 vW, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: HEAD + 'in vec3 vW, vN; out vec4 o; uniform vec3 uC, uCam; uniform float uK, uInvEv, uFogK; void main() { vec3 V = uCam - vW; float d = length(V), f = sat(dot(normalize(vN), V / d)), a = smoothstep(.55, 1., f), b = smoothstep(.10, .55, f); o = vec4((uC * (.10 + .9 * b) + vec3(.55, .7, .6) * a * a) * (uK * uInvEv * 3.2 * exp(-fogD(d) * uFogK * .55)), 1.); }' });
}

// 迷彩：a 鏽褐、b 深綠，都是乘在原漆色上的倍率；scale 是斑塊密度（每公尺重複幾次）、fine 是掉漆與黑點、streak 是直向水痕
const CAMO = { base: [.92, .88, .79], a: [.82, .67, .56], b: [.44, .47, .42], scale: .23, fine: .55, streak: .75, rust: .8 }, CAMO_HULL = { ...CAMO, base: [.61, .575, .50], a: [.54, .435, .36], b: [.31, .33, .29] };   // 車身朝天的斜面吃到的天光多，另外壓暗

export class TankModel {
  constructor(e, kit) {
    const M = this.meta = kit.meta, P = M.piv, G = kit.geo, S = kit.src; this.e = e; this.mat = dynMaterial(e, { ...S, camo: CAMO }); this.matH = dynMaterial(e, { ...S, camo: CAMO_HULL }); this.matI = dynMaterial(e, S); this.matH.uniforms.uTint = this.matI.uniforms.uTint = this.mat.uniforms.uTint; this.matH.uniforms.uAdj = this.mat.uniforms.uAdj; this.mat.uniforms.uAmb.value = this.matH.uniforms.uAmb.value = this.matI.uniforms.uAmb.value = 1.45; this.eyeMat = eyeMaterial(e);
    this.root = new THREE.Group(); this.turret = new THREE.Group(); this.gun = new THREE.Group(); this.turret.position.set(...P.turret); this.gun.position.set(...P.gun.map((v, i) => v - P.turret[i])); this.turret.add(this.gun); this.root.add(this.turret);
    const mesh = (n, to) => { const o = new THREE.Mesh(G[n], n === 'hull' ? this.matH : this.mat); o.name = 'tank_' + n; o.userData.bvh = G[n].boundsTree ??= new MeshBVH(G[n], { maxLeafTris: 8 }); to.add(o); return o; }; this.solid = [mesh('hull', this.root), mesh('turret', this.turret), mesh('pod', this.turret), mesh('gun', this.gun)];
    this.eye = new THREE.Mesh(new THREE.SphereGeometry(M.eye[3] * .86, 22, 14), this.eyeMat); this.eye.position.set(M.eye[0], M.eye[1], M.eye[2] - M.eye[3] * .42); this.turret.add(this.eye);
    const inst = (n, c) => { const o = new THREE.InstancedMesh(G[n], this.matI, c); o.name = 'tank_' + n; o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(o); return o; }; this.wheel = inst('wheel', M.wheels.length * 2); this.idler = inst('idler', 2); this.sprocket = inst('sprocket', 2);
    // 履帶路徑：原模型 39 節的中心點，順序是前→上→後→下；車往前開時相位往回走
    const T = M.track, n = this.nLink = T.length; this.arc = [0]; for (let i = 0; i < n; i++) { const a = T[i], b = T[(i + 1) % n]; this.arc.push(this.arc[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); } this.len = this.arc[n]; this.link = inst('link', n * 2);
    this.roll = [0, 0]; this.sag = [new Float32Array(M.wheels.length), new Float32Array(M.wheels.length)]; this.recoil = 0; this.running();
  }
  /** 輪子轉角與履帶每一節的位置；roll[0] 是 x<0 那側走過的距離，sag 是每顆路輪隨地形的上下量。 */
  running() {
    const M = this.meta, w = this.wheel.instanceMatrix.array, L = this.link.instanceMatrix.array, n = this.nLink, m = (A, i, k, x, y, z, a) => { const c = Math.cos(a), s = Math.sin(a), o = i * 16; A[o] = k; A[o + 1] = A[o + 2] = A[o + 3] = 0; A[o + 4] = 0; A[o + 5] = c; A[o + 6] = s; A[o + 7] = 0; A[o + 8] = 0; A[o + 9] = -s * k; A[o + 10] = c * k; A[o + 11] = 0; A[o + 12] = x; A[o + 13] = y; A[o + 14] = z; A[o + 15] = 1; };
    for (let s = 0; s < 2; s++) {
      const k = s ? -1 : 1, r = this.roll[s], q = this.sag[s], nw = M.wheels.length; M.wheels.forEach((z, i) => m(w, s * nw + i, k, M.wheelAt[0] * k, M.wheelAt[1] + q[i], z, r / M.wheelR)); const I = M.idler, S = M.sprocket; m(this.idler.instanceMatrix.array, s, k, I.x * k, I.y, I.z, r / I.r); m(this.sprocket.instanceMatrix.array, s, k, S[0] * k, S[1], S[2], r / S[3]);
      for (let i = 0, j = 0; i < n; i++) {
        let d = (i / n * this.len - r) % this.len; if (d < 0) d += this.len; if (d < this.arc[j]) j = 0; while (this.arc[j + 1] <= d) j++; const a = M.track[j], b = M.track[(j + 1) % n], u = (d - this.arc[j]) / (this.arc[j + 1] - this.arc[j]), p = M.track[(j + n - 1) % n], e = M.track[(j + 2) % n], z = a[0] + (b[0] - a[0]) * u; let y = a[1] + (b[1] - a[1]) * u;
        const tz = (b[0] - p[0]) * (1 - u) + (e[0] - a[0]) * u, ty = (b[1] - p[1]) * (1 - u) + (e[1] - a[1]) * u; if (y < .3) { let g = 0; for (let v = 0; v < nw; v++) { const h = 1 - Math.abs(z - M.wheels[v]) / .92; if (h > 0) g += q[v] * h; } y += g * clamp((.3 - y) / .16, 0, 1); }
        m(L, s * n + i, k, M.trackX * -k, y, z, Math.atan2(-ty, tz));
      }
    }
    for (const o of [this.wheel, this.idler, this.sprocket, this.link]) o.instanceMatrix.needsUpdate = true;
  }
  /** 砲口位置與方向（世界座標） */
  muzzle(p, d) { p.set(0, this.meta.bore, this.meta.muzzle).applyMatrix4(this.gun.matrixWorld); d?.set(0, 0, 1).transformDirection(this.gun.matrixWorld); return p; }
  eyeAt(p) { return p.set(...this.meta.eye.slice(0, 3)).applyMatrix4(this.turret.matrixWorld); }
  /** 子彈命中：先試綠眼（半徑放寬到 .27 公尺），再試裝甲，最後是輪組與履帶的方塊。 */
  raycast(o, d, max) {
    const c = this.cv ??= V(); c.setFromMatrixPosition(this.root.matrixWorld); c.y += 1.2; const t0 = c.sub(o).dot(d); if (c.lengthSq() - t0 * t0 > 30 || t0 < -6) return null;
    let best = max, hit = null; const r = this.ray ??= new THREE.Ray(), I = this.inv ??= new THREE.Matrix4();
    for (const m of this.solid) { r.set(o, d).applyMatrix4(I.copy(m.matrixWorld).invert()); const h = m.userData.bvh.raycastFirst(r, THREE.DoubleSide); if (!h || h.distance >= best) continue; best = h.distance; hit = { dist: best, normal: h.face.normal.clone().transformDirection(m.matrixWorld), part: m.name.slice(5) }; }
    r.set(o, d).applyMatrix4(I.copy(this.root.matrixWorld).invert()); const B = this.box ??= new THREE.Box3(), q = this.bv ??= V(); for (const k of [-1, 1]) { B.min.set(k < 0 ? -1.5 : .95, .04, -2.85); B.max.set(k < 0 ? -.95 : 1.5, .98, 2.9); if (!r.intersectBox(B, q)) continue; const t = q.distanceTo(r.origin); if (t < best) { best = t; hit = { dist: t, normal: V(k, .15, 0).transformDirection(this.root.matrixWorld), part: 'track' }; } }
    const e = this.eyeAt(this.ev ??= V()).sub(o), te = e.dot(d), m2 = e.lengthSq() - te * te; if (te > 0 && m2 < .073 && te - .25 < best) hit = { dist: Math.min(best, te - .1), normal: d.clone().negate(), part: 'eye' };
    if (hit) { hit.point = o.clone().addScaledVector(d, hit.dist); if (hit.normal.dot(d) > 0) hit.normal.negate(); } return hit;
  }
  dispose() { this.root.removeFromParent(); for (const o of [this.wheel, this.idler, this.sprocket, this.link]) o.dispose(); this.eye.geometry.dispose(); this.mat.dispose(); this.matH.dispose(); this.matI.dispose(); this.eyeMat.dispose(); }
}

/** 場景裡那輛燒毀的同型車：姿態由關卡產生器算好，砲塔歪著、砲管垂下，漆面燒成鏽褐色。 */
function wreck(e, kit, w) {
  const m = new TankModel(e, kit), u = m.mat.uniforms; m.root.position.set(...w.p); m.root.rotation.set(w.r[0], w.r[1], w.r[2], 'YXZ'); m.turret.rotation.set(.05, w.t[0], -.03, 'YXZ'); m.turret.position.y += .03; m.gun.rotation.x = -w.t[1]; u.uTint.value.set(.36, .25, .185); u.uAdj.value.set(1, .25, .22, 1.15); m.eye.visible = false; m.running(); m.root.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; }); e.scene.add(m.root); m.root.updateMatrixWorld(true); return m;
}

/** 火箭彈直擊的傷害比例，看打在哪一面 */
const ROCKET = { front: .10, side: .24, rear: .38 }, FACE = { front: '正面裝甲', side: '側面', rear: '尾部' }, NAME = '07 號戰車', STATES = ['idle', 'drive', 'aim', 'stun', 'show', 'dead'];

export class Tank {
  constructor(g, kit) {
    this.g = g; this.m = new TankModel(g.e, kit); g.e.scene.add(this.m.root); this.pos = this.m.root.position; this.path = []; const K = g.phys.RAPIER, W = g.phys.world; this.body = W.createRigidBody(K.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -60, 0)); const box = (d, x, y, z) => { const c = W.createCollider(d.setTranslation(x, y, z).setCollisionGroups(g.phys.GROUP.STATIC).setFriction(.8), this.body); g.phys.surfaceOf.set(c.handle, 'metal'); return c; };
    this.cols = [box(K.ColliderDesc.cuboid(1.5, .56, 3.05), 0, .84, .08), box(K.ColliderDesc.cylinder(.44, 1.02), 0, 1.98, .38)]; this.track(g.level.meta.track); this.reset(); const w = g.level.meta.wreck; if (w) this.wreck = wreck(g.e, kit, w);
  }
  track(P) { this.P = P; this.S = [0]; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; this.S.push(this.S[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); } this.L = this.S[P.length]; }
  /** 換一條林子裡的單程路線，貼著看得見的地面走，擋路的樹撞倒；給 null 換回繞行路線。side(樹) 可以指定往哪邊倒（正＝車的右側）。 */
  march(P, side) {
    this.fall = side;
    this.T = this.mow = null; if (!P) return this.track(this.g.level.meta.track); const c = new THREE.CatmullRomCurve3(P.map(([x, z]) => V(x, 0, z)), false, 'centripetal'), Q = c.getSpacedPoints(Math.ceil(c.getLength() / .5)).map(q => [q.x, q.z]); this.track(Q); this.T = (x, z) => this.g.world.ground(x, z); this.mow = [];
    for (const t of this.g.level.trees?.t || []) { if (t.far < 50 || t.lie || t.down) continue; let b = 1.95, k = -1; Q.forEach((q, i) => { const d = Math.hypot(t.x - q[0], t.z - q[1]); if (d < b) { b = d; k = i; } }); if (k >= 0) this.mow.push({ t, s: this.S[k] - 3.4 }); } this.mow.sort((a, b) => a.s - b.s); return this;
  }
  /** 換上關卡 roads 裡的第 i 條單程路線，0 是平常的繞行路線。隊友那邊照房主給的編號換 */
  route(i) { const r = this.g.def.roads?.[i - 1]; this.march(r?.P ?? null, r?.side); this.path = i; }
  /** 樹往車頭前方、偏外側倒 */
  plow() { const g = this.g; while (this.mow.length && this.s > this.mow[0].s) { const { t } = this.mow.shift(), c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = this.fall?.(t) ?? (((t.x - this.pos.x) * c - (t.z - this.pos.z) * s) > 0 ? .55 : -.55); if (!g.level.trees.fell(t, s + c * k, c - s * k)) continue; t.w = .5; const p = V(t.x, t.y + 1.4, t.z); g.audio.play('branch', { pos: p, gain: 1.6, rate: rnd(.62, .8) }); g.fx.impact(p, V(s, .3, c).normalize(), 'wood', { decal: false, size: 3 }); this.noseV -= .12; this.v *= .86; g.player.shake(clamp(.5 - p.distanceTo(g.player.cam) / 50, .05, .4)); } }
  /** 路線上第 s 公尺的位置與朝向 */
  at(s, o = {}) { const { P, S, L } = this, n = P.length; s = ((s % L) + L) % L; let i = 0, j = n; while (j - i > 1) { const m = (i + j) >> 1; if (S[m] <= s) i = m; else j = m; } const a = P[i], b = P[(i + 1) % n], c = P[(i + 2) % n], u = (s - S[i]) / (S[i + 1] - S[i] || 1), y0 = Math.atan2(b[0] - a[0], b[1] - a[1]), y1 = Math.atan2(c[0] - b[0], c[1] - b[1]); o.x = a[0] + (b[0] - a[0]) * u; o.z = a[1] + (b[1] - a[1]) * u; o.yaw = y0 + wrap(y1 - y0) * u; return o; }
  /** 收起來，回到還沒出場的樣子 */
  reset() {
    this.quiet(); if (this.T) this.march(null); for (const q of this.em || []) q.on = false; Object.assign(this, { on: false, boss: false, armor: false, hurt: 1, fight: false, dead: false, state: 'idle', t: 0, hp: 1, phase: 0, s: 0, v: 0, want: 0, cruise: 2.7, yaw: 0, tyaw: 0, pitch: 0, slew: 0, charge: 0, glow: .35, stunCd: 0, next: 3, los: false, losT: 0, lostT: 9, losTick: 0, rev: 1, fall: null, nose: 0, noseV: 0, lean: 0, leanV: 0, pit: 0, rol: 0, rec: 0, hop: 0, hopV: 0, tilt: 0, mgN: 0, mgT: 1, crush: 0, em: [], shells: [], mark: V(), look: null, onPhase: null, onDead: null, stop: undefined, last: null, tw: 0, booms: [], prey: null, path: 0, buf: [], shown: undefined });
    this.m.root.visible = false; this.m.mat.uniforms.uTint.value.set(1, 1, 1); this.m.eye.visible = true; this.m.turret.position.set(...this.m.meta.piv.turret); this.m.turret.rotation.set(0, 0, 0); this.body.setTranslation({ x: 0, y: -60, z: 0 }, true); this.body.setNextKinematicTranslation({ x: 0, y: -60, z: 0 });
  }
  /** 放到路線上第 s 公尺處。go 是起始車速。 */
  place(s, go = 0) { this.on = true; this.s = s; this.v = this.want = go; const q = this.at(s); this.yaw = q.yaw; this.pos.set(q.x, (this.T || this.g.level.terrain)(q.x, q.z), q.z); this.m.root.visible = true; this.pose(1, true); this.sound(); }
  /** 開打：血條出現，開始繞行 */
  engage() { this.fight = this.boss = true; this.state = 'drive'; this.t = 0; this.next = 2.6; this.g.hud.boss(NAME, this.hp); }
  /** 重來時直接擺成已經燒毀的樣子 */
  kill() { const g = this.g; Object.assign(this, { dead: true, state: 'dead', t: 99, want: 0, v: 0, charge: 0, look: null, booms: [], hop: .12, tilt: .15, tyaw: .5, glow: 0 }); this.m.eye.visible = false; this.m.mat.uniforms.uTint.value.setScalar(.2); this.ablaze(); this.quiet(); }
  /** 腳本用：開到第 s 公尺停下 */
  driveTo(s, v = 3) { this.stop = s; this.want = v; this.rev = s < this.s ? -1 : 1; }
  get still() { return this.v < .05 && this.stop === undefined; }
  // ------------------------------------------------------------ 每格
  update(dt) {
    for (let i = this.shells.length; i--;) { const q = this.shells[i]; if ((q.t -= dt) <= 0) { this.shells.splice(i, 1); this.burst(q); } } if (this.copy) return this.mime(dt); if (!this.on || dt <= 0) return; this.t += dt; this.stunCd -= dt;
    if (this.stop !== undefined && this.state === 'idle') { const left = (this.stop - this.s) * this.rev; if (left < this.v * this.v / 5) this.want = 0; if (left < .05 || (this.want === 0 && this.v < .02)) this.stop = undefined; }
    if (this.fight || this.state === 'show') { this.sense(dt); STATE[this.state]?.(this, dt); }
    // 行駛：加速慢、煞車快，車頭跟著點頭
    const a = this.want > this.v ? 1.7 : 3.6, v0 = this.v; this.v = toward(this.v, this.want, a * dt); this.sway(v0, dt);
    if (this.v > 0) { const w = this.roll(this.v * dt * (this.stop === undefined ? 1 : this.rev)); if (this.mow) { this.plow(); if (Math.abs(w) > .62 * dt) this.v = Math.max(.7, this.v * (1 - 3.2 * dt)); } }
    this.pose(dt); this.turn(dt); this.trail(dt);
  }
  /** 車頭跟著加減速點頭 */
  sway(v0, dt) { this.noseV += ((this.v - v0) / dt * -.011 - this.nose) * 60 * dt - this.noseV * 5.5 * dt; this.nose += this.noseV * dt; this.leanV += -this.lean * 60 * dt - this.leanV * 5.5 * dt; this.lean += this.leanV * dt; }
  /** 沿路線走 d 公尺，履帶跟著轉；回傳轉了多少 */
  roll(d) { this.s += d; const q = this.at(this.s, this.q ??= {}), w = wrap(q.yaw - this.yaw), X = this.m.meta.trackX; this.yaw = q.yaw; this.pos.x = q.x; this.pos.z = q.z; this.m.roll[0] += d + w * X; this.m.roll[1] += d - w * X; return w; }
  /** 動完之後的收尾：塵土、履帶、把人推開、煙和聲音跟著車走 */
  trail(dt) {
    if (this.v > .2) this.dirt(dt); if (this.v > 0 || this.moved) this.m.running(); this.moved = this.v > 0; this.push(dt); this.follow(); this.shine(dt);
  }
  // ------------------------------------------------------------ 任務合作：房主算、隊友照演
  get copy() { const M = this.g.match; return !!M && !M.lead; }
  /** 自己離它多遠（震動用） */
  get gap() { const p = this.g.player.pos; return this.g.match ? Math.hypot(p.x - this.pos.x, p.z - this.pos.z) : this.d ?? 20; }
  /** 房主附在敵兵清單裡的一列，欄數要跟 proto.js 的 E 一樣多 */
  row() { const q = this.charge > 0 ? this.mark : this.look; return [0, TANK, r3(this.s), r2(this.v * (this.stop === undefined ? 1 : this.rev)), ...(q ? [r2(q.x), r2(q.y), r2(q.z)] : [0, 0, 0]), r3(this.tyaw), r3(this.pitch), r3(this.charge), Math.round(this.hp * 1e4) / 1e4, this.path, STATES.indexOf(this.state), (this.fight ? 1 : 0) | (this.armor ? 2 : 0) | (q ? 4 : 0) | (this.boss ? 8 : 0)]; }
  /** 隊友收到的一列；r 是 null 表示還沒出場或收起來了 */
  read(n, r) { const B = this.buf, l = B[B.length - 1]; if (l && n <= l.n) return; B.push({ n, r }); if (B.length > 16) B.shift(); }
  /** 照房主的樣子演：位置和砲塔在前後兩筆之間內插，狀態用已經到的最後一筆 */
  mime(dt) {
    const g = this.g, B = this.buf, T = g.dir.T; while (B.length > 2 && B[1].n <= T) B.shift(); const a = B[0], b = B[1] || a; if (!a || dt <= 0) return; const c = (T >= b.n ? b : a).r; if (!c) { if (this.on) { this.reset(); this.buf = B; } return; }
    const [, , s1, v, x, y, z, , , , hp, path, st, fl] = c, [p, q] = a.r && b.r && a.r[11] === b.r[11] && Math.abs(a.r[2] - b.r[2]) < 3 ? [a.r, b.r] : [c, c], k = a === b ? 0 : clamp((T - a.n) / (b.n - a.n), 0, 1.5), mix = i => p[i] + (q[i] - p[i]) * k, s = p === q ? s1 : mix(2), ty = wrap(p[7] + wrap(q[7] - p[7]) * Math.min(1, k)), state = STATES[st] ?? 'idle', fresh = !this.on;
    if (path !== this.path) this.route(path); if (fresh || path !== this.was || Math.abs(s - this.s) > 3) { this.place(s, Math.abs(v)); this.tyaw = ty; this.was = path; if (s > 3) while (this.mow?.length && this.mow[0].s < s) { const { t } = this.mow.shift(), c = Math.cos(this.yaw), n = Math.sin(this.yaw), k = ((t.x - this.pos.x) * c - (t.z - this.pos.z) * n) > 0 ? .55 : -.55; if (this.g.level.trees.fell(t, n + c * k, c - n * k)) { t.k = t.end; t.w = 0; } } }   // 中途接回來：路線都從頭開，經過的樹一定倒了，直接放倒、不出聲
   
    this.fight = !!(fl & 1); this.armor = !!(fl & 2); if (fresh && state === 'dead') this.kill(); else if (state !== this.state) this.turnTo(state); this.t += dt; this.stunCd -= dt; this.hp = hp; if (this.fight && !this.dead) this.smoulder();
    const bar = fl & 8 && !this.dead ? hp : null; if (bar !== this.shown) { this.shown = bar; g.hud.boss(bar === null ? null : NAME, bar ?? 0); }
    this.look = fl & 4 ? (this.lk ??= V()).set(x, y, z) : null; this.charge = this.dead ? 0 : Math.min(1, mix(9)); if (this.look) this.mark.copy(this.look); if (this.dead) STATE.dead(this, dt); else if (this.state === 'stun') this.sparks(dt);
    const v0 = this.v; this.v = toward(v0, Math.abs(v), 5 * dt); this.sway(v0, dt); this.roll(s - this.s); if (this.mow) this.plow(); this.pose(dt); this.slew = damp(this.slew, wrap(ty - this.tyaw) / dt, 12, dt); this.tyaw = ty; this.pitch = mix(8); this.settle(dt); this.trail(dt);
  }
  /** 隊友這邊看到它換了狀態：該響的響、該亮的亮 */
  turnTo(st) { const a = this.g.audio, at = { pos: this.pos }; this.state = st; this.t = 0; if (st === 'aim' || st === 'show') a.play('eye_on', at); else if (st === 'stun') { this.stunCd = 5.4; a.play('eye_off', at); a.play('spark', at); } else if (st === 'dead') this.doom(); }
  /** 車身貼著地形：四角取高度定姿態，路輪各自再補一點起伏。 */
  pose(dt, snap) {
    const T = this.T || this.g.level.terrain, c = Math.cos(this.yaw), s = Math.sin(this.yaw), P = this.pos, h = (x, z) => T(P.x + x * c + z * s, P.z - x * s + z * c), a = h(-1.2, 2.2), b = h(1.2, 2.2), d = h(-1.2, -2.2), e = h(1.2, -2.2), mid = h(0, 0), y = Math.max((a + b + d + e) / 4, mid - .12), pit = -Math.atan2((a + b - d - e) / 2, 4.4), rol = Math.atan2((b + e - a - d) / 2, 2.4), k = snap ? 1e3 : 7; P.y = damp(P.y, y, k, dt); this.pit = damp(this.pit, pit, k, dt); this.rol = damp(this.rol, rol, k, dt);
    const R = this.m.root; R.rotation.set(this.pit + this.nose, this.yaw, this.rol + this.lean, 'YXZ'); const M = this.m.meta; if (snap || this.v > 0) for (let q = 0; q < 2; q++) M.wheels.forEach((z, i) => { const x = q ? 1.22 : -1.22, w = h(x, z) - (P.y - Math.sin(this.pit) * z + Math.sin(this.rol) * x); this.m.sag[q][i] = damp(this.m.sag[q][i], clamp(w, -.07, .13), snap ? 1e3 : 12, dt); });
    if (snap) this.m.running(); R.updateMatrixWorld(true); this.body.setNextKinematicTranslation(P); this.body.setNextKinematicRotation(R.quaternion); if (snap) { this.body.setTranslation(P, true); this.body.setRotation(R.quaternion, true); }
  }
  /** 砲塔追著 look 轉，每秒二十幾度；砲管俯仰另外算。 */
  turn(dt) {
    const m = this.m, q = this.tv ??= V(); let wy = 0, wp = 0, sp = 22; if (this.state === 'stun') { wy = this.tyaw; wp = -5 * D; } else if (this.dead) { wy = this.tyaw; wp = -4 * D; } else if (this.look) { m.root.worldToLocal(q.copy(this.look)); wy = Math.atan2(q.x, q.z); wp = clamp(Math.atan2(q.y - 2.03, Math.hypot(q.x, q.z) - 1.2), -10 * D, 20 * D); sp = this.state === 'aim' ? 34 : 24; } this.err = Math.abs(wrap(wy - this.tyaw));
    const s = clamp(wrap(wy - this.tyaw) * 4, -sp * D, sp * D); this.slew = damp(this.slew, this.dead ? 0 : s, 6, dt); this.tyaw = wrap(this.tyaw + this.slew * dt); this.pitch = toward(this.pitch, wp, 11 * D * dt); this.settle(dt);
  }
  /** 砲塔和砲管擺到算好的角度，加上後座 */
  settle(dt) {
    const m = this.m; this.rec = Math.max(0, this.rec - dt * (this.rec > .9 ? 8 : .95)); m.turret.rotation.set(this.tilt, this.tyaw, this.tilt * .6, 'YXZ'); m.turret.position.y = m.meta.piv.turret[1] + this.hop; m.gun.rotation.x = -this.pitch; m.gun.position.z = m.meta.piv.gun[2] - m.meta.piv.turret[2] - .36 * Math.sin(Math.min(1, this.rec) * Math.PI / 2); m.root.updateMatrixWorld(true);
  }
  /** 盯著誰：看得到的先，其次近的；兩個人玩時不輕易換人 */
  sense(dt) {
    const g = this.g; if ((this.losTick -= dt) <= 0) { this.losTick = .12; const e = this.m.eyeAt(this.ev ??= V()), was = this.prey; let bs = 1e9; this.los = false; for (const p of g.dir.party ?? [g.player]) { const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), los = !p.dead && d < 60 && !g.dir.blind && (g.world.sees(e, p.cam, .1) || g.world.sees(e, (this.pc ??= V()).set(p.pos.x, p.pos.y + p.h * .62, p.pos.z), .1)), s = d + (los ? 0 : 100) - (p === was ? 5 : 0); if (s < bs) { bs = s; this.prey = p; this.d = d; this.los = los; } } if (this.prey !== was) this.losT = 0; }
    if (this.los) { const p = this.prey; this.losT += dt; this.lostT = 0; (this.last ??= V()).copy(p.cam); g.dir.seen(p.pos, p); } else { this.lostT += dt; if (this.lostT > .35) this.losT = 0; }
  }
  /** 同軸機槍的槍口 */
  coax(v) { return v.set(.34, .02, .95).applyMatrix4(this.m.gun.matrixWorld); }
  /** 同軸機槍：看得到人才開火，逼玩家縮回掩體 */
  mg(dt) {
    if ((this.mgT -= dt) > 0 || this.err > 9 * D || (this.losT < .5 && this.mgN <= 0)) return; if (this.mgN <= 0) { this.mgN = 5 + (Math.random() * 6 | 0); this.mgF = 0; } this.mgF -= dt; if (this.mgF > 0) return; this.mgF += .105; if (--this.mgN <= 0) this.mgT = rnd(1.3, 2.4) * this.g.dir.diff.rest;
    const p = this.coax(V()), q = this.prey, hi = !this.g.world.sees(p, V(q.pos.x, q.pos.y + q.h * .66, q.pos.z), .1); this.g.dir.round(p, { snd: 'lmg', dmg: 7.5, acc: hi ? .20 : .30, losT: this.losT, scale: 1.5, hi, at: q });
  }
  fire() {
    const g = this.g, m = this.m.muzzle(V()), d = V().subVectors(this.mark, m).normalize(), h = g.world.bullet(m, d, 90).hit, L = h ? h.dist : 60, to = m.clone().addScaledVector(d, L - .12), k = (this.state === 'show' ? this.hurt : 1) * .8 * g.dir.diff.dmg, t = Math.min(.4, L / 150), up = !!h && h.normal.y > .5; g.match?.share('shell', [to.toArray().map(r2), r2(t), r3(k), up]); this.shot(to, t, k, up); g.dir.noise(m, 60);
  }
  /** 開砲的樣子，砲彈 t 秒後落在 to；k 是傷害倍數，炸到誰由誰的裝置自己算 */
  shot(to, t, k, up) {
    const g = this.g, m = this.m.muzzle(V()), d = V().subVectors(to, m).normalize(); this.shells.push({ t, p: to, up, k }); this.cannon(m, d); g.audio.play('tank_fire', { pos: m }); g.audio.play('tank_reload', { pos: this.pos, delay: 1.5 }); this.rec = 1.1; const s = this.tyaw; this.noseV -= Math.cos(s) * .55; this.leanV += Math.sin(s) * .5; g.player.shake(clamp(1.15 - this.gap / 45, .1, .8));
  }
  /** 砲口火光：一大團火、往兩側噴的火舌、向前滾的灰煙，地面揚起一圈塵土。 */
  cannon(m, d) {
    const fx = this.g.fx, f = this.g.e.S.uInvEv.value, k = fx.flash, sx = V().crossVectors(d, UP).normalize(); fx.light(V().copy(m).addScaledVector(d, .8), [1, .56, .24], 62 * f * k, 26, .11); fx.light(V().copy(m).addScaledVector(d, .4), [1, .45, .16], 20 * f * k, 16, .5, true);
    fx.add({ x: m.x + d.x * .5, y: m.y, z: m.z + d.z * .5, life: .10, s0: 2.2, s1: 3.0, c: [3.4 * f * k, 1.7 * f * k, .62 * f * k], add: 1, f: GLOW, soft: .4 }); for (let i = 0; i < 16; i++) { const u = rnd(-.2, 2.2), w = i < 7 ? 0 : rnd(-1, 1), v = rnd(3, 9); fx.add({ x: m.x + d.x * u + sx.x * w * .3, y: m.y + d.y * u + rnd(-.16, .2), z: m.z + d.z * u + sx.z * w * .3, vx: d.x * v + sx.x * w * 7, vy: d.y * v + rnd(-.4, 1.2), vz: d.z * v + sx.z * w * 7, drag: 7, life: rnd(.08, .20), s0: rnd(.35, .7), s1: rnd(.9, 1.6), ease: true, c: i % 4 ? [13 * f, 5.6 * f, 1.6 * f] : [26 * f, 15 * f, 6 * f], add: .8, a: .9, f: i % 3 ? FIRE : FLASH + (i & 3), w: rnd(-3, 3), soft: .3 }); }
    for (let i = 0; i < 26; i++) { const v = rnd(.6, 7), w = rnd(-1, 1), dk = i < 9; fx.add({ x: m.x + d.x * rnd(0, 1.4), y: m.y + rnd(-.1, .2), z: m.z + d.z * rnd(0, 1.4), vx: d.x * v + sx.x * w * 2.6, vy: rnd(-.1, .8), vz: d.z * v + sx.z * w * 2.6, drag: 2.6, g: -.05, life: rnd(1.4, 4.2), s0: .35, s1: rnd(1.0, 2.1), ease: true, c: dk ? [.22, .20, .18] : [.50, .48, .45], a: rnd(.25, .5), f: PUFF + (Math.random() * 6 | 0), lit: 1, w: rnd(-.6, .6), soft: .5 }); }
    const y = fx.floorAt(m.x, m.z); for (let i = 0; i < 16; i++) { const a = rnd(6.3), v = rnd(1.5, 6); fx.add({ x: m.x + Math.cos(a) * .6, y: y + .1, z: m.z + Math.sin(a) * .6, vx: Math.cos(a) * v, vy: rnd(.1, .7), vz: Math.sin(a) * v, drag: 2.8, life: rnd(1, 2.6), s0: .25, s1: rnd(.8, 1.5), ease: true, c: [.27, .23, .17], a: rnd(.2, .42), f: PUFF + (Math.random() * 6 | 0), lit: 1, w: rnd(-.6, .6), soft: .4 }); }
  }
  /** 砲彈落點 */
  burst(q) { const g = this.g; if (q.up) q.p.y += .1; g.combat.explode(q.p, { r: 5.2, dmg: 240, mine: false, hurt: q.k }); g.level.trees?.blast(q.p, 2.3, () => {}); }
  /** 最後一聲殉爆：砲塔環噴出火柱，火球往上翻，捲成黑煙，燒著的碎片灑一地。都標 keep，落塵再多也擠不掉。 */
  fireball() {
    const fx = this.g.fx, n = k => Math.round(k * (fx.max > 400 ? 1 : .62)), P = V(0, 1.7, 0).applyMatrix4(this.m.root.matrixWorld), L = P.distanceTo(this.g.player.cam), f = this.g.e.S.uInvEv.value * Math.min(3.5, Math.exp(L * L / (L + 10) * this.g.e.S.uFogK.value * .8)), C = (r, g, b) => [r * f, g * f, b * f], keep = true, ease = true;
    fx.light(P, [1, .55, .22], 150 * f, 34, .22); fx.light(P, [1, .42, .14], 46 * f, 26, 2.2, true); for (const [life, s0, s1, r, g, b] of [[.12, 2.2, 3.6, 34, 25, 14], [.34, 7, 11, 5.5, 3, 1.2]]) fx.add({ x: P.x, y: P.y, z: P.z, life, s0, s1, c: C(r, g, b), add: 1, f: GLOW, soft: .8, keep });
    for (let i = n(34); i--;) { const a = rnd(6.3), v = rnd(1, 7); fx.add({ x: P.x + Math.cos(a) * rnd(1), y: P.y + rnd(-.4, .8), z: P.z + Math.sin(a) * rnd(1), vx: Math.cos(a) * v, vy: rnd(1, 7.5), vz: Math.sin(a) * v, drag: 2.3, g: -1.4, life: i % 4 ? rnd(.8, 1.7) : rnd(.25, .5), s0: rnd(.7, 1.1), s1: rnd(1.9, 3.2), ease, cool: .95, c: i % 4 ? C(7.6, 5.7, 3.4) : C(17, 14, 9.5), add: .72, a: .85, f: FIRE, w: rnd(-1.6, 1.6), soft: .5, t: -rnd(0, .1), keep }); }
    for (let N = n(24), i = 0; i < N; i++) { const d = i / N; fx.add({ x: P.x + rnd(-.35, .35), y: P.y + .4, z: P.z + rnd(-.35, .35), vx: rnd(-.8, .8), vy: rnd(9, 15) * (1 - d * .5), vz: rnd(-.8, .8), drag: 1.5, life: rnd(.42, .8), s0: .5, s1: rnd(1.2, 2.1) * (1 - d * .35), ease, cool: .8, c: C(12, 9, 5.4), add: .8, a: .85, f: FIRE, w: rnd(-3, 3), str: .05, soft: .4, t: -d * .75, keep }); }
    for (let N = n(38), i = 0; i < N; i++) { const d = i / N, a = rnd(6.3), v = rnd(.3, 1.9); fx.add({ x: P.x + rnd(-1, 1), y: P.y + rnd(.2, 1.8), z: P.z + rnd(-1, 1), vx: Math.cos(a) * v + fx.wind.x * 6, vy: rnd(2.4, 7) * (1 - d * .4), vz: Math.sin(a) * v + fx.wind.z * 6, drag: .75, g: -.18, life: rnd(4.5, 8.5), s0: rnd(.8, 1.3), s1: rnd(2.6, 4.4), ease, c: [.034, .031, .029], a: rnd(.85, 1), f: PUFF + (Math.random() * 6 | 0), lit: 1, w: rnd(-.35, .35), soft: .7, fin: .05, hold: .3, t: -.08 - d * 1.5, keep }); }
    for (let i = n(34); i--;) { const a = rnd(6.3), v = rnd(3, 13); fx.add({ x: P.x, y: P.y + .5, z: P.z, vx: Math.cos(a) * v, vy: rnd(5, 15), vz: Math.sin(a) * v, g: 9.8, drag: .25, life: rnd(1.2, 3), hold: .6, s0: rnd(.018, .045), s1: .01, c: C(44, 17, 4), add: 1, f: GLOW, str: .028, soft: .05, floor: true, keep }); }
  }
  /** 燒起來以後：霧裡一團會晃的暖光；頭十秒車裡的砲彈還會零星殉爆，從砲塔環噴出一口火 */
  burning(dt) {
    const g = this.g, fx = g.fx, f = g.e.S.uInvEv.value, P = V(0, 2.1, -.3).applyMatrix4(this.m.root.matrixWorld), L = P.distanceTo(g.player.cam), t = this.t, k = (.72 + .16 * Math.sin(t * 9.1) + .12 * Math.sin(t * 23.7)) * Math.min(3.2, Math.exp(L * L / (L + 10) * g.e.S.uFogK.value * .72)); for (const [s, c] of [[1.7, .5], [5.2, .24]]) fx.add({ x: P.x, y: P.y, z: P.z, life: .02, s0: s, s1: s, c: [5.2 * f * k * c, 2.3 * f * k * c, .75 * f * k * c], add: 1, f: GLOW, soft: 1.2, hold: .99 });
    if (t > 11 || (this.pop -= dt) > 0) return; this.pop = rnd(.7, 1.9); const w = Math.min(3, k * 1.5) * f, a = rnd(6.3); fx.light(P, [1, .5, .18], 26 * f, 15, .16); g.audio.play('tank_hit_weak', { pos: P, gain: .35, rate: rnd(.6, .85) });
    for (let i = 0; i < 7; i++) fx.add({ x: P.x + Math.cos(a) * .7, y: P.y - .35, z: P.z + Math.sin(a) * .7, vx: Math.cos(a) * rnd(1, 3), vy: rnd(3, 7), vz: Math.sin(a) * rnd(1, 3), drag: 2, life: rnd(.25, .55), s0: .2, s1: rnd(.5, 1), ease: true, c: [22 * w, 10 * w, 3 * w], add: .85, a: .85, f: FIRE, w: rnd(-3, 3), soft: .3 });
    for (let i = 0; i < 9; i++) fx.add({ x: P.x, y: P.y, z: P.z, vx: Math.cos(a) * 3 + rnd(-3, 3), vy: rnd(4, 9), vz: Math.sin(a) * 3 + rnd(-3, 3), g: 9.8, drag: .3, life: rnd(.6, 1.5), hold: .6, s0: .02, s1: .006, c: [44 * w, 18 * w, 4.5 * w], add: 1, f: GLOW, str: .022, soft: .03, floor: true });
  }
  /** 殘骸上的火：砲塔艙口、引擎室、砲塔環兩側；一根黑煙柱往上 */
  ablaze() {
    const fx = this.g.fx, E = (kind, at, o) => fx.emit(kind, this.pos, { at, far: 90, ...o }); this.em.push(E('fire', [0, 1.6, -2.0], { r: .95, k: 1, tall: .2, n: 1.4 }), E('fire', [.1, 2.65, -.3], { r: .55, k: 1, tall: .24, n: 1.3 }), E('fire', [-1.05, 1.7, .4], { r: .42, k: 1, tall: .18, n: .9, dark: true }), E('fire', [1.05, 1.7, .1], { r: .36, k: .95, tall: .16, n: .8, dark: true }), E('smoke', [0, 3.1, -.6], { r: 1.25, k: 1, a: .85, n: 2 }));
  }
  /** 腳本用：朝世界座標點 p 開一砲（瞄準進度照走，看得到綠眼變亮） */
  shell(p, sec = 1.5, hurt = 1) { this.hurt = hurt; this.look = V(...p); this.mark = V(...p); this.script = sec; this.state = 'show'; this.t = 0; this.charge = 0; this.g.audio.play('eye_on', { pos: this.pos }); return this; }
  // ------------------------------------------------------------ 受傷
  bullet(h, dmg, d) {
    const g = this.g; g.fx.impact(h.point, h.normal, 'metal', { decal: false, size: 1.5 }); if (!this.fight || this.dead || this.armor) { g.audio.play('tank_hit', { pos: h.point, gain: .7 }); return; }
    if (h.part === 'eye' && this.stunCd <= 0) { this.wound(.012, d, 1); g.hud.hit(false, true); g.audio.play('hit_head', { gain: .8 }); g.fx.hitBody(h.point, d, 'head'); return; } g.audio.play('tank_hit', { pos: h.point, gain: .7 }); this.wound(.0008 * dmg / 34, d); g.hud.hit(false, false);
  }
  /** 火箭彈直擊：打側面與尾部才痛 */
  rocket(h, d) {
    if (this.dead || !this.fight) return; const f = V(0, 0, 1).transformDirection((/turret|gun|pod|eye/.test(h.part) ? this.m.turret : this.m.root).matrixWorld), c = -(d.x * f.x + d.z * f.z) / (Math.hypot(d.x, d.z) || 1), k = c > .62 ? 'front' : c < -.62 ? 'rear' : 'side', g = this.g; this.wound(ROCKET[k], d, k === 'front' ? 0 : 2); g.hud.score(k === 'rear' ? 400 : k === 'side' ? 250 : 100, `命中${FACE[k]}`, k === 'rear'); g.hud.hit(this.dead, k !== 'front'); g.stats.hits++; g.audio.play(k === 'front' ? 'tank_hit' : 'tank_hit_weak', { pos: h.point }); this.shove(d);
  }
  shove(d) { this.leanV += (d.x * Math.cos(this.yaw) - d.z * Math.sin(this.yaw)) * -.6; }
  /** 手榴彈與別的爆炸：只有貼著車身才有一點用 */
  blast(p, r, mine) { if (!this.fight || this.dead || !mine) return; const q = this.m.root.worldToLocal(V().copy(p)), d = Math.hypot(Math.max(0, Math.abs(q.x) - 1.5), Math.max(0, Math.abs(q.z) - 3.1), Math.max(0, q.y - 2)); if (d < 1.6) { this.wound(.045 * (1 - d / 2), UP); this.g.hud.hit(false, false); } }
  /** 自己打中的。stun：1 打中綠眼、2 火箭彈打在側面或尾部。隊友只回報，扣血和癱瘓由房主算 */
  wound(n, d, stun = 0) { const M = this.g.match; if (this.copy) M.send({ k: 'hit', f: 0, d: r3(n * 1e3), v: d.toArray().map(r3), b: stun }); else this.harm(n, stun, M?.me); }
  /** 房主收到隊友打中戰車 */
  struck(e) { if (!this.fight || this.dead) return; if (e.b === 2) this.shove(V(...e.v)); this.harm(e.d / 1e3, e.b, e.by); }
  stun(sec) { this.state = 'stun'; this.t = 0; this.stunT = sec; this.stunCd = sec + 3.2; this.want = 0; this.charge = 0; this.g.audio.play('eye_off', { pos: this.pos }); this.g.audio.play('spark', { pos: this.pos }); }
  /** 兩個人玩時血加五成 */
  harm(n, stun, by) {
    const was = this.phase; this.hp = Math.max(0, this.hp - n / (1 + .5 * ((this.g.dir.men ?? 1) - 1))); this.g.hud.boss(NAME, this.hp); if (this.hp <= 0) { this.die(by); return; } this.smoulder(); if (this.phase > was) this.onPhase?.(this.phase); if (stun && this.stunCd <= 0) this.stun(stun === 1 ? 2.7 : 1.5);
  }
  /** 血掉到三分之二、三分之一：冒煙、起火，開得更快 */
  smoulder() { const k = this.hp < .34 ? 2 : this.hp < .67 ? 1 : 0; if (k <= this.phase) return; this.phase = k; this.cruise = 2.7 + k * .45; this.em.push(this.g.fx.emit('smoke', this.pos, { r: .4 + k * .15, k: .6 + k * .25, at: [k > 1 ? .35 : -.3, 1.55, -1.9] })); if (k > 1) this.em.push(this.g.fx.emit('fire', this.pos, { r: .26, k: .7, at: [.4, 1.5, -2.0] })); }
  die(by) { this.g.match?.emit({ k: 'die', f: 0, by, part: 'torso', v: [0, 1, 0], i: 0, b: 0 }); this.doom(); this.slain(by); this.onDead?.(); }
  /** 擊毀數算在打出最後一下的人；單人的 by 和 me 都是 undefined */
  slain(by) { if (by === this.g.match?.me) this.g.stats.kills++; }
  doom() {
    const g = this.g; this.dead = true; this.state = 'dead'; this.t = 0; this.want = 0; this.charge = 0; this.look = null; this.booms = [0, .42, .8, 1.55]; g.hud.boss(null); g.stats.score += 2500; g.hud.score(2500, '擊毀戰車', true); g.audio.play('hit_kill', { gain: 1 });
  }
  // ------------------------------------------------------------ 其他
  sparks(dt) { if (Math.random() < dt * 9) { const e = this.m.eyeAt(V()); this.g.fx.hitBody(e, V(rnd(-1, 1), -.2, rnd(-1, 1)).normalize(), 'head'); } }
  /** 車身不能穿過人：把玩家與敵兵推到車外，行進中被輾到會受傷。 */
  push(dt) {
    const g = this.g, P = this.pos, c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.crush -= dt; const out = (q, r) => { if (Math.abs(q.y - P.y) > 2.2) return null; const dx = q.x - P.x, dz = q.z - P.z, x = dx * c - dz * s, z = dx * s + dz * c - .08, ox = 1.52 + r - Math.abs(x), oz = 3.12 + r - Math.abs(z); if (ox <= 0 || oz <= 0) return null; const side = ox < oz; let nx = 0, nz = 0; if (side) nx = Math.sign(x) * ox; else nz = Math.sign(z) * oz; q.x += nx * c + nz * s; q.z += -nx * s + nz * c; return { front: !side && z > 0 }; };
    const p = g.player, k = p.dead ? null : out(p.pos, .31); if (k) { p.sync(); if (this.v > .8 && k.front && this.crush <= 0) { this.crush = .5; g.hurt(34, P, 'tank'); } } if (!this.copy) for (const f of g.dir.list) if (!f.dead) out(f.pos, .36);
  }
  dirt(dt) {
    this.puff = (this.puff ?? 0) + dt * this.v * 3.2; const fx = this.g.fx; while (this.puff > 1) { this.puff--; const k = Math.random() < .5 ? -1 : 1, p = V(1.2 * k + rnd(-.2, .2), .12, -2.7 + rnd(-.3, .3)).applyMatrix4(this.m.root.matrixWorld); fx.add({ x: p.x, y: p.y, z: p.z, vx: rnd(-.5, .5), vy: rnd(.2, .9), vz: rnd(-.5, .5), drag: 1.4, life: rnd(1, 2.4), s0: .22, s1: rnd(.7, 1.3), ease: true, c: [.24, .20, .15], a: rnd(.14, .28), f: PUFF + (Math.random() * 6 | 0), lit: 1, w: rnd(-.6, .6), soft: .3 }); if (Math.random() < .5) fx.add({ x: p.x, y: p.y + .1, z: p.z, vx: rnd(-1, 1) - Math.sin(this.yaw) * this.v * .5, vy: rnd(1, 2.8), vz: rnd(-1, 1) - Math.cos(this.yaw) * this.v * .5, g: 9.8, life: rnd(.5, .9), hold: .9, s0: rnd(.015, .05), s1: .02, c: [.10, .08, .06], a: 1, f: CHIP, lit: 1, w: rnd(-9, 9), soft: .01, floor: true }); }
    this.exh = (this.exh ?? 0) + dt * 7; while (this.exh > 1) { this.exh--; const p = V((Math.random() < .5 ? -1 : 1) * .5, 1.12, -3.1).applyMatrix4(this.m.root.matrixWorld); fx.add({ x: p.x, y: p.y, z: p.z, vx: -Math.sin(this.yaw) * 1.4 + rnd(-.2, .2), vy: rnd(.3, .8), vz: -Math.cos(this.yaw) * 1.4 + rnd(-.2, .2), drag: 1.8, g: -.1, life: rnd(.8, 1.8), s0: .10, s1: rnd(.4, .8), ease: true, c: [.13, .13, .13], a: .22, f: PUFF + (Math.random() * 6 | 0), lit: 1, w: rnd(-1, 1), soft: .2 }); }
  }
  /** 探照光束：一串由小漸大的柔光，順著砲塔方向照出去。隔著霧也看得出它在哪、正看向哪裡。 */
  search(dt, e, n, i) {
    const g = this.g, c = g.e.cam.position, S = g.e.S, q = this.look, d = (this.sd ??= V()).copy(n), dip = q ? clamp((q.y - e.y) / Math.max(4, Math.hypot(q.x - e.x, q.z - e.z)), -.16, .05) : -.07; this.dip = damp(this.dip ?? dip, dip, 4, dt); d.y = this.dip; d.normalize();
    if ((this.reachT = (this.reachT ?? 0) - dt) <= 0) { this.reachT = .1; this.reachTo = Math.min(24, g.world.cast(e, d, 24)?.dist ?? 24); } this.reach = damp(this.reach ?? 0, this.reachTo, 9, dt); const k = this.glow * (g.e.q.w < 1200 ? 1.15 : 1);
    for (let t = .5, r = .16; t < this.reach; t += r * .62, r = .13 + t * .082) { const p = (this.sp ??= V()).copy(e).addScaledVector(d, t), L = p.distanceTo(c), b = k * .20 / (1 + t * .075) * clamp((this.reach - t) / 2.5, 0, 1) * clamp((L - r - .8) / 5, 0, 1) * Math.exp(S.uFogK.value * .5 * L * L / (L + S.uFogN.value)); if (b > .004) g.fx.add({ x: p.x, y: p.y, z: p.z, life: .02, s0: r, s1: r, c: [.10 * i * b, i * b, .54 * i * b], add: 1, f: GLOW, a: 1, soft: .5, hold: .99 }); }
  }
  /** 綠眼亮度與光暈；瞄準時一道細光指著玩家，越亮越快開火。 */
  shine(dt) {
    const g = this.g, i = g.e.S.uInvEv.value, st = this.state; let k = this.dead ? 0 : st === 'stun' ? (Math.sin(this.t * 47) > .3 ? .5 : .04) : .42 + 1.5 * this.charge ** 2; this.glow = damp(this.glow, k, 16, dt); this.m.eyeMat.uniforms.uK.value = this.glow; this.m.eye.visible = this.glow > .02; if (this.glow <= .02) return;
    const e = this.m.eyeAt(V()), c = g.e.cam.position, L = e.distanceTo(c), n = V(0, 0, 1).transformDirection(this.m.turret.matrixWorld), f = clamp(V().subVectors(c, e).normalize().dot(n) * 1.4 + .1, 0, 1); if (f > 0) { const s = .26 + .22 * this.glow + L * .012, b = this.glow * f * Math.exp(-L * g.e.S.uFogK.value * .4); g.fx.add({ x: e.x + n.x * .1, y: e.y, z: e.z + n.z * .1, life: .02, s0: s, s1: s, c: [.5 * i * b, 5 * i * b, 2.6 * i * b], add: 1, f: GLOW, a: 1, soft: .2, hold: .99 }); }
    this.search(dt, e, n, i);
    if (this.charge > .02) { const d = V().subVectors(this.mark, e), l = d.length(); d.multiplyScalar(1 / l); const w = g.world.cast(e, d, l), q = .2 + .8 * this.charge, r = Math.min(w ? w.dist : l, Math.max(1, l - 2.4)); g.fx.beam(e, V().copy(e).addScaledVector(d, r), [1.2 * i, 15 * i, 7 * i], .008, q); }
  }
  /** 冒煙、起火跟著車走；接觸陰影占三格。 */
  follow() { for (const q of this.em) if (q.at) q.p.set(...q.at).applyMatrix4(this.m.root.matrixWorld); this.sound(); }
  occ(U, n) { if (!this.on) return n; const s = Math.sin(this.yaw), c = Math.cos(this.yaw); for (const z of [-2, 0, 2]) U[n++].set(this.pos.x + s * z, this.pos.y + .78, this.pos.z + c * z, 1.25); return n; }
  sound() {
    const a = this.g.audio, p = { x: this.pos.x, y: this.pos.y + 1, z: this.pos.z }; if (!this.snd) { if (!this.on || this.dead) return; const l = (n, gain) => a.loop(n, { pos: p, gain, fade: .6 }); this.snd = { idle: l('tank_idle', .9), move: l('tank_move', .01), tracks: l('tank_tracks', .01), turret: l('tank_turret', .01), hum: l('eye_hum', .01) }; } const S = this.snd, k = clamp(this.v / 2.8, 0, 1.2);
    if (this.dead) { this.quiet(1.2); return; } for (const n in S) S[n].setPos?.(p); S.idle.setGain(.9 - .4 * Math.min(1, k), .25); S.move.setGain(.01 + k, .25); S.move.setRate(.86 + .2 * k); S.tracks.setGain(.01 + k * .9, .2); S.turret.setGain(.01 + clamp(Math.abs(this.slew) / (20 * D), 0, 1) * .8, .08); S.hum.setGain(.01 + this.charge * 1.6, .1); S.hum.setRate(1 + this.charge * .9);
  }
  quiet(f = .3) { if (this.snd) for (const n in this.snd) this.snd[n].stop(f); this.snd = null; }
  dispose() { this.quiet(0); for (const c of this.cols) this.g.phys.surfaceOf.delete(c.handle); this.g.phys.world.removeRigidBody(this.body); this.m.dispose(); this.wreck?.dispose(); }
}

/** 戰鬥中的狀態，每格呼叫目前那一個。 */
const STATE = {
  /** 繞行：砲塔跟著玩家，機槍壓制；冷卻好了又看得到人就停車瞄準 */
  drive(T, dt) { T.want = T.cruise; T.look = T.last ?? (T.prey ?? T.g.player).cam; T.mg(dt); if (T.t > T.next && T.lostT < 2.2) { T.state = 'aim'; T.t = 0; T.charge = 0; T.g.audio.play('eye_on', { pos: T.pos }); } },
  /** 停車瞄準：綠眼越來越亮，最後三分之一秒鎖定不再追，玩家可以縮頭或橫移躲開 */
  aim(T, dt) {
    T.want = 0; const p = T.prey ?? T.g.player, lock = T.charge > .8; if (!lock) { const q = T.last ?? p.cam; T.look = q; T.mark.set(q.x, q.y - .22, q.z); } if (T.err < 3 * D && T.v < .4 || lock) T.charge += dt / (1.75 * T.g.dir.diff.aim); if (T.charge >= 1) { T.fire(); T.charge = 0; T.state = 'drive'; T.t = 0; T.next = rnd(4.2, 6.4) * T.g.dir.diff.rest - T.phase * .6; } else if (T.t > 9) { T.charge = 0; T.state = 'drive'; T.t = 0; T.next = 2; }
  },
  /** 綠眼被打中：砲塔垂下，火花亂噴 */
  stun(T, dt) { T.want = 0; T.sparks(dt); if (T.t > T.stunT) { T.state = 'drive'; T.t = 0; T.next = 2.4; } },
  /** 劇情開砲 */
  show(T, dt) { T.want = 0; T.charge = Math.min(1, T.charge + (T.err < 4 * D ? dt / T.script : 0)); if (T.charge >= 1) { T.fire(); T.charge = 0; T.state = 'idle'; T.look = null; } },
  /** 殉爆：接連幾聲，最後一聲把砲塔掀起來 */
  dead(T, dt) {
    const g = T.g, m = T.m; if (T.booms.length && T.t > T.booms[0]) { T.booms.shift(); const last = !T.booms.length, p = V(rnd(-.6, .6), last ? 1.9 : 1.5, rnd(-1.8, .8)).applyMatrix4(m.root.matrixWorld); g.fx.explosion(p); g.audio.play(last ? 'tank_explode' : 'tank_hit_weak', { pos: p }); g.player.shake(clamp(1.1 - T.gap / 40, 0, 1) * (last ? 1 : .5)); if (last) { for (let i = 0; i < 6; i++) g.fx.crash(V(rnd(-2, 2), .2, rnd(-3, 3)).applyMatrix4(m.root.matrixWorld), .9, [.16, .14, .12], .2); T.fireball(); T.hopV = 6.4; T.tw = 1.7; T.pop = 2.2; g.audio.tinnitus?.(.35); g.dir.blast(T.pos, 7); T.ablaze(); } }
    if (!T.booms.length) T.burning(dt); if (T.hopV || T.hop > .12 || T.tilt > .16) { T.hopV -= 9.8 * dt; T.hop += T.hopV * dt; T.tyaw += (T.tw || 0) * dt; if (T.hop < .12 && T.hopV < 0) { T.hop = .12; T.hopV = 0; T.tw = 0; const q = V(0, 1.7, 0).applyMatrix4(m.root.matrixWorld); g.fx.crash(q, .8, [.16, .14, .12], .5); g.audio.play('tank_hit', { pos: q }); g.player.shake(clamp(.7 - T.gap / 50, 0, 1)); } T.tilt = damp(T.tilt, T.hop > .5 ? .34 : .15, T.hop > .5 ? 2.2 : 9, dt); } const u = m.mat.uniforms.uTint.value, k = damp(u.x, T.booms.length ? .8 : .20, 1.6, dt); u.set(k, k, k);
  },
};
