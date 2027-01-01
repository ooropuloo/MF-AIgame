import * as THREE from 'three';
import { loadBitmap } from '../core/textures.js';
import { EYE } from '../net/proto.js';
import { Ragdoll } from './ragdoll.js';

/** 敵兵。姿勢全部在「角色座標」（腳底為原點、面向 +Z、未縮放）計算：每根骨頭存位置 p 與相對綁定姿勢的旋轉差量 q，
 *  最後直接寫進骨矩陣，不走 AnimationMixer，八個人同時在場也只花零點幾毫秒。 */

const J = { hips: 0, spine: 1, spine1: 2, chest: 3, neck: 4, head: 5, clavL: 6, armL: 7, foreL: 8, handL: 9, clavR: 10, armR: 11, foreR: 12, handR: 13, thighL: 14, shinL: 15, footL: 16, toeL: 17, thighR: 18, shinR: 19, footR: 20, toeR: 21 };
const EYE_SIZES = 10, NJ = 22, TAU = Math.PI * 2, DEG = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0);

/** girth：骨頭橫向粗細；eye 是線性 HDR 顏色（亮度大於 1 會被泛光抓到）。 */
/** 制服布料：三色斑塊的倍率（乘在黑布底色上）、斑塊大小、褲腳沾的牆灰、布料的正面反射率。標竿量到制服偏暖褐（紅藍比 1.0～1.3），牆是冷的（0.8）。 */
export const CLOTH = { base: [1.9, 1.47, .96], a: [.75, .71, .48], b: [3.2, 2.35, 1.42], scale: 1.6, dust: .35, f0: .010, rim: .34 };
export const VARIANTS = {
  rifle: { gun: 'm4', scale: 1, tint: [1, 1, 1], eye: [0.12, 0.72, 0.52], girth: 1, carry: 0 },
  rusher: { gun: 'ak', scale: 0.975, tint: [1.05, 0.98, 0.9], eye: [0.2, 0.96, 0.24], girth: 0.95, carry: 0 },
  heavy: { gun: 'lmg', scale: 1.055, tint: [0.74, 0.78, 0.84], eye: [1.25, 0.36, 0.05], girth: 1.1, carry: 1 },
  sniper: { gun: 'sniper', scale: 0.99, tint: [0.96, 1.05, 0.98], eye: [0.05, 0.62, 1.1], girth: 0.97, carry: 0 },
};
// 真人玩家：同一副骨架與裝備，布料淺一階，眼睛是各自的座位顏色
EYE.forEach((eye, i) => { VARIANTS['mate' + (i + 1)] = { ...VARIANTS.rifle, eye, tint: [1.75, 1.6, 1.3], base: 'rifle', skin: 'mate' }; VARIANTS['snipe' + (i + 1)] = { ...VARIANTS.sniper, eye, tint: [1.75, 1.6, 1.3], base: 'sniper', skin: 'mate' }; });
/** 動作長度與關鍵時刻（秒）：hit 出傷害、release 手榴彈離手、out／in 彈匣離槍與插回。 */
export const ACTIONS = { reload: { dur: 2.3, out: 0.42, in: 1.46 }, throw: { dur: 1.45, release: 0.74 }, melee: { dur: 0.95, hit: 0.4 }, stagger: { dur: 1.15 } };

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t, sat = x => clamp(x, 0, 1);
const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }, ease = t => t * t * (3 - 2 * t);
const wrap = a => a - TAU * Math.round(a / TAU), damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a), x = v.x; v.x = x * c + v.z * s; v.z = v.z * c - x * s; return v; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), a6 = V(), b1 = V(), b2 = V(), b3 = V(), q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q(), m1 = new THREE.Matrix4(), eul = new THREE.Euler();

/** 以骨頭方向與關節轉軸建立正交基底。 */
function basis(dir, hinge, out) {
  a5.copy(hinge).addScaledVector(dir, -hinge.dot(dir)).normalize(); a6.crossVectors(dir, a5);
  return out.setFromRotationMatrix(m1.makeBasis(dir, a5, a6));
}
/** 槍口方向 dir、上方參考 up → 槍的旋轉（槍口在 -Z）。 */
function gunQuat(dir, up, out) {
  a5.copy(dir).negate(); a6.crossVectors(up, a5).normalize(); a4.crossVectors(a5, a6);
  return out.setFromRotationMatrix(m1.makeBasis(a6, a4, a5));
}

/** 有阻尼的三軸彈簧，用來做後座與中彈抽動。 */
class Spring {
  constructor(hz, damping) { this.x = V(); this.v = V(); this.k = (hz * TAU) ** 2; this.c = 2 * damping * hz * TAU; }
  step(dt) { const n = Math.ceil(dt * 120), h = dt / n; for (let i = 0; i < n; i++) { this.v.addScaledVector(this.x, -this.k * h).multiplyScalar(1 / (1 + this.c * h)); this.x.addScaledVector(this.v, h); } }
}

export async function readPack(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`讀不到 ${url}（${r.status}）`);
  const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), T = { Float32Array, Uint16Array, Uint32Array, Uint8Array, Int8Array }, a = {};
  for (const [k, [type, off, len]] of Object.entries(meta.arrays)) a[k] = new T[type](buf, 4 + n + off, len);
  return { meta, a };
}

/** 走跑蹲的動捕資料：每格 35 個數字＝骨盆位移 3、骨盆旋轉 4、左右腳各（前掌位置 3、腳掌旋轉 4、腳趾旋轉 4、著地 1）、胸口旋轉 4。 */
class Moves {
  constructor({ meta, a }) {
    this.n = meta.frames; this.w = meta.width; this.f = a.frames; this.tmp = new Float64Array(meta.width); this.id = {};
    this.clips = meta.clips.map((c, i) => {
      const o = { ...c, dir: c.dir * DEG, base: i * this.n * this.w, mid: [0, 0, 0, 0] }; this.id[c.id] = o;
      for (let k = 0; k < this.n; k++) { const p = o.base + k * this.w; o.mid[0] += this.f[p + 7] / this.n; o.mid[1] += this.f[p + 9] / this.n; o.mid[2] += this.f[p + 19] / this.n; o.mid[3] += this.f[p + 21] / this.n; }
      return o;
    });
    const L = (...ids) => ids.map(i => this.id[i]);
    this.sets = { stand: { F: L('walkF', 'jogF', 'runF', 'sprintF'), B: L('walkB', 'jogB'), L: L('walkL'), R: L('walkR') }, crouch: { F: L('crouchF'), B: L('crouchB'), L: L('crouchL'), R: L('crouchR') } };
  }
  /** 累加一個片段。phi 把片段轉到實際行進方向；骨盆與腳掌只轉一部分，其餘交給腰部扭轉。 */
  add(c, phase, w, phi, k, acc) {
    const { n, f, tmp } = this, W = this.w, x = phase * n, i = Math.floor(x) % n, o = c.base + i * W, p = c.base + ((i + 1) % n) * W, u = x - Math.floor(x);
    for (let j = 0; j < W; j++) tmp[j] = f[o + j] + (f[p + j] - f[o + j]) * u;
    const cs = Math.cos(phi), sn = Math.sin(phi), ch = Math.cos(phi * 0.6), sh = Math.sin(phi * 0.6);
    acc[0] += w * (tmp[0] * cs + tmp[2] * sn); acc[1] += w * tmp[1]; acc[2] += w * (tmp[2] * cs - tmp[0] * sn);
    this.turn(3, phi * 0.3, w, acc);
    for (let s = 0; s < 2; s++) {
      const b = 7 + s * 12, mx = c.mid[s * 2], mz = c.mid[s * 2 + 1], dx = (tmp[b] - mx) * k, dz = (tmp[b + 2] - mz) * k;
      acc[b] += w * (mx * ch + mz * sh + dx * cs + dz * sn); acc[b + 1] += w * tmp[b + 1]; acc[b + 2] += w * (mz * ch - mx * sh + dz * cs - dx * sn);
      this.turn(b + 3, phi * 0.4, w, acc); this.turn(b + 7, phi * 0.4, w, acc); acc[b + 11] += w * tmp[b + 11];
    }
  }
  turn(o, half, w, acc) {
    const t = this.tmp, c = Math.cos(half), s = Math.sin(half), x = t[o], y = t[o + 1], z = t[o + 2], q = t[o + 3];
    acc[o] += w * (c * x + s * z); acc[o + 1] += w * (c * y + s * q); acc[o + 2] += w * (c * z - s * x); acc[o + 3] += w * (c * q - s * y);
  }
}

class PoseSkeleton extends THREE.Skeleton {
  constructor() { super(Array.from({ length: NJ }, () => new THREE.Bone()), Array.from({ length: NJ }, () => new THREE.Matrix4())); this.dirty = true; }
  // 骨矩陣由 Trooper 直接寫入，這裡只負責通知上傳
  update() { if (this.boneTexture !== null && this.dirty) { this.boneTexture.needsUpdate = true; this.dirty = false; } }
}

export async function loadTrooperKit({ base = 'assets/char/', phys = null, makeMaterial = null, size = '2k', anisotropy = 4 } = {}) {
  const tex = async (k, srgb) => { const t = new THREE.Texture(await loadBitmap(`${base}atlas_${k}_${size}.webp`, false)); t.needsUpdate = true; t.flipY = false; t.anisotropy = anisotropy; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const [mesh, moves, map, normalMap, orm] = await Promise.all([readPack(base + 'trooper.bin'), readPack(base + 'moves.bin'), tex('color', true), tex('normal'), tex('orm')]);
  return new TrooperKit(mesh, new Moves(moves), { map, normalMap, orm }, phys, makeMaterial);
}

class TrooperKit {
  constructor({ meta, a }, moves, tex, phys, makeMaterial) {
    this.meta = meta; this.moves = moves; this.tex = tex; this.phys = phys; this.make = makeMaterial; this.pool = {}; this.mats = {};
    this.rest = meta.rest.map(p => V(...p));
    const A = (arr, n, norm = false) => new THREE.BufferAttribute(arr, n, norm);
    this.attr = {
      body: { index: A(a.idx, 1), position: A(a.pos, 3), normal: A(a.nor, 4, true), tangent: A(a.tan, 4, true), uv: A(a.uv, 2, true), color: A(a.ao, 4, true), skinIndex: A(a.ji, 4), skinWeight: A(a.jw, 4, true) },
      gun: { index: A(a.gidx, 1), position: A(a.gpos, 3), normal: A(a.gnor, 4, true), tangent: A(a.gtan, 4, true), uv: A(a.guv, 2, true), color: A(a.gcol, 4, true) },
    };
    this.palm = Object.fromEntries(Object.entries(meta.palm).map(([k, h]) => [k, basis(V(...h.d), V(...h.n), Q()).invert()])); this.limbs = this.#limbs(); this.eyeGeo = this.#eyeGeometry(); this.glow = glowTexture();
    this.guns = Object.fromEntries(Object.entries(meta.guns).map(([k, g]) => [k, { ...g, muzzle: V(...g.muzzle), butt: V(...g.butt), R: { p: V(...g.R.p), q: Q().fromArray(g.R.q) }, L: { p: V(...g.L.p), q: Q().fromArray(g.L.q) } }]));
  }
  #limbs() {
    const r = this.rest, mk = (a, b, c, hinge) => {
      const u = r[b].clone().sub(r[a]), f = r[c].clone().sub(r[b]), l1 = u.length(), l2 = f.length(); u.normalize(); f.normalize(); const h = hinge(u, f).normalize();
      return { a, b, c, l1, l2, f0: f, h0: h, i1: basis(u, h, Q()).invert(), i2: basis(f, h, Q()).invert() };
    };
    const elbow = (u, f) => V().crossVectors(u, f), knee = s => u => V().crossVectors(V(Math.sin(9 * DEG) * s, 0, Math.cos(9 * DEG)), u);
    return { armL: mk(J.armL, J.foreL, J.handL, elbow), armR: mk(J.armR, J.foreR, J.handR, elbow), legL: mk(J.thighL, J.shinL, J.footL, knee(1)), legR: mk(J.thighR, J.shinR, J.footR, knee(-1)) };
  }
  #eyeGeometry() {
    // 光暈是平面，側看會變成一條亮線；備好 EYE_SIZES 種大小，繪製前依視角挑，越側越小
    const g = new THREE.BufferGeometry(), P = [], U = [], I = [], lens = this.meta.lens;
    for (let k = 1; k <= EYE_SIZES; k++) for (const { c: [x, y, z0] } of lens) { const r = lens[0].r * 2.75 * k / EYE_SIZES; const z = z0 + 0.008, b = P.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(x + (u * 2 - 1) * r, y + (v * 2 - 1) * r, z); U.push(u, v); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
  }
  material(role, variant) {
    const v = VARIANTS[variant], key = role + (role === 'gun' ? v.base || variant : v.skin || variant); if (this.mats[key]) return this.mats[key];
    const { map, normalMap, orm } = this.tex, t = v.tint, k = 1 / this.meta.gain;
    const m = new THREE.MeshStandardMaterial({ name: `trooper_${role}_${variant}`, map, normalMap, roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1, vertexColors: true });
    if (role === 'body') m.color.setRGB(t[0] * k, t[1] * k, t[2] * k); else m.color.setScalar(k);
    // 頂點色 alpha 是高光倍率：黑布的漫射只有 0.03，套用介電質標準的 4% 高光會像皮衣
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= vColor.a; material.specularColorBlended *= vColor.a; material.specularF90 *= vColor.a;'); };
    return (this.mats[key] = this.make?.(m, role) ?? m);
  }
  eyeMaterial(rgb) {
    const m = new THREE.MeshBasicMaterial({ name: 'trooper_eyes', map: this.glow, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: true, fog: false }); m.color.setRGB(...rgb);
    return this.make?.(m, 'eyes') ?? m;
  }
  /** 幾何共用同一批緩衝，個別敵兵只是不同的繪製區段；dispose 不能真的釋放，所以回收再用。 */
  rig(variant) {
    const free = this.pool[variant]?.pop(); if (free) return free;
    const geo = k => { const g = new THREE.BufferGeometry(), { index, ...rest } = this.attr[k]; for (const [n, v] of Object.entries(rest)) g.setAttribute(n, v); g.setIndex(index); return g; };
    const skeleton = new PoseSkeleton(), body = new THREE.SkinnedMesh(geo('body'), this.material('body', variant)); body.bindMode = THREE.DetachedBindMode; body.bind(skeleton, new THREE.Matrix4()); skeleton.computeBoneTexture();
    body.boundingSphere = new THREE.Sphere(V(0, 0.95, 0), 1.45);
    const gun = new THREE.Mesh(geo('gun'), this.material('gun', variant)); gun.geometry.boundingSphere = new THREE.Sphere(V(0, 0, 0), 0.95);
    const eyes = new THREE.Mesh(this.eyeGeo, this.eyeMaterial(VARIANTS[variant].eye)); eyes.renderOrder = 5;
    const mid = this.meta.lens.reduce((s, l) => s.add(V(...l.c)), V()).multiplyScalar(0.5);
    eyes.onBeforeRender = (_r, _s, cam) => { const e = eyes.matrixWorld.elements, d = a1.setFromMatrixPosition(cam.matrixWorld).sub(a2.copy(mid).applyMatrix4(eyes.matrixWorld)).normalize(), f = (d.x * e[8] + d.y * e[9] + d.z * e[10]) / Math.hypot(e[8], e[9], e[10]); eyes.geometry.setDrawRange((clamp(Math.ceil(f * 1.15 * EYE_SIZES), 1, EYE_SIZES) - 1) * 12, f > 0 ? 12 : 0); };
    for (const m of [body, gun, eyes]) { m.matrixAutoUpdate = false; m.raycast = () => {}; }
    return { body, gun, eyes, skeleton };
  }
  create({ variant = 'rifle', seed = 1 } = {}) { return new Trooper(this, variant, seed); }
  dispose() { for (const l of Object.values(this.pool)) for (const r of l) { r.body.geometry.dispose(); r.gun.geometry.dispose(); r.skeleton.dispose(); r.eyes.material.dispose(); } this.eyeGeo.dispose(); this.glow.dispose(); for (const t of Object.values(this.tex)) t.dispose(); for (const m of Object.values(this.mats)) m.dispose(); }
}

/** 鏡片：標竿的眼睛是邊緣模糊的飽和亮點，外圈一層淡光暈，不是實心圓片。 */
function glowTexture() {
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = Math.hypot((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1), v = Math.min(1, 0.86 * Math.exp(-((r / 0.2) ** 2.6)) + 0.14 * Math.exp(-((r / 0.42) ** 2))) * (1 - smooth(0.8, 1, r)) * 255, i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

// 持槍待命的姿勢，座標在胸口骨架（綁定姿勢）裡：槍托位置與槍口方向
const CARRY = {
  ready: { butt: V(-0.13, 1.37, 0.1), dir: V(0.3, -0.62, 0.72).normalize() },
  patrol: { butt: V(-0.17, 1.24, 0.12), dir: V(0.6, -0.62, 0.5).normalize() },
  sprint: { butt: V(-0.2, 1.06, 0.14), dir: V(0.6, 0.66, 0.42).normalize() },
};
const POCKET = V(-0.092, 1.508, 0.135);   // 抵在鎖骨下緣、靠近脖子：真人舉槍是把槍抬到眼前，不是把頭留在上面往下看

/** 命中判定：骨頭膠囊。a／b 是骨頭編號，off 是綁定座標裡的位移（跟著 a 旋轉）；pack 只有背著腰包的兵種才有。 */
const HULL = [
  { part: 'head', bone: 'head', a: J.head, off: [0, 0.095, 0.01], off2: [0, 0.14, 0.02], r: 0.122 },
  { part: 'torso', bone: 'chest', a: J.chest, off: [-0.085, 0.0, 0], off2: [0.085, 0.0, 0], r: 0.165 },
  { part: 'torso', bone: 'spine1', a: J.spine1, off: [0, -0.02, 0], off2: [0, 0.27, -0.02], r: 0.155 },
  { part: 'torso', bone: 'hips', a: J.hips, off: [-0.06, 0, 0], off2: [0.06, 0, 0], r: 0.15 },
  { part: 'head', bone: 'head', a: J.head, off: [-0.035, 0.125, 0.17], off2: [0.035, 0.125, 0.17], r: 0.06 },   // 夜視鏡
  { part: 'torso', bone: 'spine', a: J.spine, off: [-0.07, 0.02, 0], off2: [0.07, 0.02, 0], r: 0.165 },   // 腰與彈匣袋
  { part: 'torso', bone: 'chest', a: J.chest, off: [-0.06, 0.04, -0.07], off2: [0.06, 0.04, -0.07], r: 0.13 },   // 背板
  { part: 'torso', bone: 'spine1', a: J.spine1, off: [-0.05, 0.02, 0.07], off2: [0.05, 0.17, 0.07], r: 0.125 },   // 胸前彈匣袋
  { part: 'torso', bone: 'clavL', a: J.clavL, b: J.armL, r: 0.088 }, { part: 'torso', bone: 'clavR', a: J.clavR, b: J.armR, r: 0.088 },
  { part: 'torso', bone: 'spine', a: J.spine, off: [-0.04, 0.02, -0.19], off2: [0.06, 0.02, -0.19], r: 0.11, pack: true },
  { part: 'arm', bone: 'handL', a: J.handL, off: [0, -0.03, 0.01], off2: [0.01, -0.12, 0.02], r: 0.055 }, { part: 'arm', bone: 'handR', a: J.handR, off: [0, -0.03, 0.01], off2: [-0.01, -0.12, 0.03], r: 0.055 },
  { part: 'arm', bone: 'armL', a: J.armL, b: J.foreL, r: 0.068 }, { part: 'arm', bone: 'foreL', a: J.foreL, b: J.handL, r: 0.055 }, { part: 'arm', bone: 'armR', a: J.armR, b: J.foreR, r: 0.068 }, { part: 'arm', bone: 'foreR', a: J.foreR, b: J.handR, r: 0.055 },
  { part: 'leg', bone: 'thighL', a: J.thighL, b: J.shinL, r: 0.106 }, { part: 'leg', bone: 'shinL', a: J.shinL, b: J.footL, r: 0.078 }, { part: 'leg', bone: 'footL', a: J.footL, b: J.toeL, r: 0.066 },
  { part: 'leg', bone: 'thighR', a: J.thighR, b: J.shinR, r: 0.106 }, { part: 'leg', bone: 'shinR', a: J.shinR, b: J.footR, r: 0.078 }, { part: 'leg', bone: 'footR', a: J.footR, b: J.toeR, r: 0.066 },
].map(h => ({ ...h, off: h.off && V(...h.off), off2: h.off2 && V(...h.off2) }));

/** 射線與膠囊（端點 a、b，半徑 r）的最近交點距離，沒打中回傳 -1。 */
function rayCapsule(o, d, a, b, r) {
  const bax = b.x - a.x, bay = b.y - a.y, baz = b.z - a.z, oax = o.x - a.x, oay = o.y - a.y, oaz = o.z - a.z, baba = bax * bax + bay * bay + baz * baz, bard = bax * d.x + bay * d.y + baz * d.z, baoa = bax * oax + bay * oay + baz * oaz, rdoa = d.x * oax + d.y * oay + d.z * oaz, oaoa = oax * oax + oay * oay + oaz * oaz;
  const A = baba - bard * bard, B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba, h = B * B - A * C; if (h < 0) return -1;
  const t = (-B - Math.sqrt(h)) / Math.max(A, 1e-9), y = baoa + t * bard; if (y > 0 && y < baba) return t;
  const e = y <= 0, cx = e ? oax : o.x - b.x, cy = e ? oay : o.y - b.y, cz = e ? oaz : o.z - b.z, b2 = d.x * cx + d.y * cy + d.z * cz, h2 = b2 * b2 - (cx * cx + cy * cy + cz * cz - r * r); return h2 > 0 ? -b2 - Math.sqrt(h2) : -1;
}

/** 關鍵格內插：[時間, 值…]，用 Catmull-Rom 切線，經過中間格時不會停頓。 */
const trackOut = new Float64Array(8);
function track(keys, t) {
  let i = 0; while (i < keys.length - 2 && t >= keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1], z = keys[i - 1] ?? a, c = keys[i + 2] ?? b, dt = b[0] - a[0], u = sat((t - a[0]) / dt), u2 = u * u, u3 = u2 * u;
  for (let k = 1; k < a.length; k++) { const ma = z === a ? 0 : (b[k] - z[k]) / (b[0] - z[0]) * dt, mb = c === b ? 0 : (c[k] - a[k]) / (c[0] - a[0]) * dt; trackOut[k - 1] = (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * mb; }
  return trackOut;
}
/** gun：[時間, 權重, 槍原點 xyz（胸口綁定座標）, 槍口方向 xyz, 繞槍管轉角]；torso：[時間, 前彎, 左轉, 側傾]；L／R：手離開握點後的路徑，欄位見 #actHand。 */
const KEYS = {
  reload: {
    gun: [[0, 0, 0.02, 1.44, 0.36, 0.42, 0.2, 0.86, -10], [0.26, 1, 0.02, 1.42, 0.38, 0.42, 0.36, 0.82, -30], [0.5, 1, 0.03, 1.4, 0.37, 0.42, 0.4, 0.82, -36], [1.3, 1, 0.03, 1.41, 0.37, 0.42, 0.34, 0.82, -32], [1.46, 1, 0.03, 1.45, 0.38, 0.42, 0.4, 0.82, -30], [1.66, 1, 0.02, 1.45, 0.38, 0.42, 0.28, 0.85, -18], [2.12, 0, 0.02, 1.44, 0.36, 0.42, 0.1, 0.88, 0], [2.3, 0, 0.02, 1.44, 0.36, 0.42, 0.1, 0.88, 0]],
    torso: [[0, 0, 0, 0], [0.4, 4, 5, 0], [0.9, 7, 9, 2], [1.45, 4, 4, 0], [2.1, 0, 0, 0], [2.3, 0, 0, 0]],
    L: [[0, 'grip'], [0.3, 'g', -0.055, -0.17, 0.055, 0.25, 0.8, -0.5, 1, -0.2, 0.2], [0.5, 'g', -0.08, -0.31, 0.09, 0.25, 0.8, -0.5, 1, -0.2, 0.2], [0.84, 'c', 0.21, 1.2, 0.2, -0.62, -0.72, 0.1, -0.1, 0.05, -1], [1.02, 'c', 0.2, 1.24, 0.23, -0.62, -0.66, 0.2, -0.1, 0.05, -1], [1.34, 'g', -0.07, -0.27, 0.08, 0.25, 0.8, -0.5, 1, -0.2, 0.2], [1.48, 'g', -0.055, -0.17, 0.055, 0.25, 0.8, -0.5, 1, -0.2, 0.2], [1.6, 'g', -0.055, -0.17, 0.055, 0.25, 0.8, -0.5, 1, -0.2, 0.2], [2.02, 'grip'], [2.3, 'grip']],
  },
  throw: {
    gun: [[0, 0, 0.1, 1.2, 0.28, 0.1, -0.4, 0.9, 0], [0.24, 1, 0.1, 1.17, 0.27, 0.05, -0.6, 0.8, 0], [0.74, 1, 0.12, 1.15, 0.24, 0, -0.7, 0.7, 0], [1, 1, 0.1, 1.17, 0.26, 0.1, -0.55, 0.82, 0], [1.38, 0, 0.05, 1.25, 0.28, 0.2, -0.3, 0.9, 0], [1.45, 0, 0.05, 1.25, 0.28, 0.2, -0.3, 0.9, 0]],
    torso: [[0, 0, 0, 0], [0.3, 2, -6, 0], [0.56, -9, -34, 9], [0.76, 12, 14, -6], [0.94, 17, 24, -5], [1.4, 0, 0, 0], [1.45, 0, 0, 0]],
    R: [[0, 'grip'], [0.2, 'c', -0.14, 1.32, 0.23, 0.75, -0.25, 0.1, 0, 0.1, -1], [0.32, 'c', -0.12, 1.33, 0.26, 0.75, -0.2, 0.15, 0, 0.1, -1], [0.56, 'c', -0.42, 1.62, -0.14, 0.1, 0.9, -0.42, 0.1, 0.4, 0.9], [0.76, 'c', -0.27, 1.86, 0.36, 0.05, 0.75, 0.65, 0.1, -0.65, 0.75], [0.94, 'c', 0, 1.36, 0.5, 0.25, -0.45, 0.85, 0, -0.85, -0.5], [1.36, 'grip'], [1.45, 'grip']], pole: V(-1, 0.05, -0.35),
  },
  melee: {
    gun: [[0, 0, -0.04, 1.3, 0.2, 0.3, 0.4, 0.8, 0], [0.2, 1, -0.05, 1.26, 0.2, 0.3, 0.82, 0.45, 10], [0.4, 1, 0.04, 1.4, 0.27, 0.66, 0.36, -0.64, 30], [0.52, 1, 0.06, 1.39, 0.26, 0.66, 0.24, -0.72, 30], [0.86, 0, 0, 1.34, 0.26, 0.4, 0.3, 0.6, 0], [0.95, 0, 0, 1.34, 0.26, 0.4, 0.3, 0.6, 0]],
    torso: [[0, 0, 0, 0], [0.2, -4, -26, 5], [0.4, 15, 34, -5], [0.52, 17, 36, -5], [0.95, 0, 0, 0]],
  },
};

export class Trooper {
  constructor(kit, variant, seed) {
    const cfg = VARIANTS[variant]; if (!cfg) throw new Error('沒有這種敵兵：' + variant);
    let s = (seed * 2654435761) >>> 0 || 1; this.rand = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    this.kit = kit; this.variant = variant; this.cfg = cfg; this.gun = kit.guns[cfg.gun]; this.rest = kit.rest; this.s = cfg.scale * (0.985 + 0.03 * this.rand());
    this.sway = (seed * 0.618034 % 1) * 40; this.own = [0.618034, 0.754878, 0.569840, 0.324718].map(k => (seed * k + k) % 1 * 2 - 1); /* 每個人的站姿差一點：側身、前傾、腳寬、頭傾 */ this.root = new THREE.Object3D(); this.root.name = 'trooper_' + variant; this.rig = kit.rig(variant); this.eyes = this.rig.eyes; this.eyeBase = new THREE.Color().setRGB(...cfg.eye); this.eyes.material.color?.copy(this.eyeBase); this.eyes.visible = true;
    const { body, gun, eyes } = this.rig; body.matrix.makeScale(this.s, this.s, this.s); body.matrixWorldNeedsUpdate = true; body.castShadow = body.receiveShadow = gun.castShadow = gun.receiveShadow = true; this.root.add(body, gun, eyes);
    this.p = Array.from({ length: NJ }, (_, i) => this.rest[i].clone()); this.q = Array.from({ length: NJ }, Q); this.pp = this.p.map(v => v.clone()); this.pq = this.q.map(q => q.clone()); this.girth = this.#girth(cfg.girth);
    this.gp = V(); this.gq = Q(); this.t = this.rand() * 50; this.phase = 0; this.mv = 0; this.moving = false; this.back = 0; this.speed = 0; this.theta = 0; this.aimW = 0; this.crW = 0; this.alW = 1; this.aimYaw = 0; this.aimPitch = 0; this.acc = new Float64Array(kit.moves.w); this.first = true; this.dead = false; this.asleep = false; this.lastDt = 1 / 60;
    this.kick = new Spring(9, 0.55); this.kickR = new Spring(8, 0.5); this.chestS = new Spring(1.75, 0.5); this.headS = new Spring(2.5, 0.42); this.hipS = new Spring(1.9, 0.6); this.flinch = 0;
    this.feet = [1, -1].map(side => ({ side, w: V(), yaw: 0, tilt: Q(), toe: Q(), on: true, off: V(), offYaw: 0, st: -1, from: V(), fromYaw: 0, loose: false, ball: V(), q: Q(), tq: Q(), ankle: V() }));
    this.act = null; this.stg = null; this.setLod(0);
    body.onBeforeShadow = () => this.#range(2); body.onAfterShadow = () => this.#range(this.lod); gun.onBeforeShadow = body.onBeforeShadow; gun.onAfterShadow = body.onAfterShadow;
  }
  setLod(l) { this.lod = l; this.#range(l); }
  #range(l) { const b = this.kit.meta.ranges[this.cfg.base || this.variant][l], g = this.gun.lod[l]; this.rig.body.geometry.setDrawRange(b[0], b[1]); this.rig.gun.geometry.setDrawRange(g[0], g[1] - (this.magOut ? g[2] : 0)); }
  /** 沿骨軸不變、只放大橫向，讓重裝與輕裝體型不同又不影響骨長。 */
  #girth(g) {
    if (g === 1) return null; const r = this.rest, end = { [J.armL]: J.foreL, [J.foreL]: J.handL, [J.armR]: J.foreR, [J.foreR]: J.handR, [J.thighL]: J.shinL, [J.shinL]: J.footL, [J.thighR]: J.shinR, [J.shinR]: J.footR };
    return this.rest.map((_, j) => { if (j >= J.neck && j <= J.head || j === J.handL || j === J.handR || j >= J.footL && j <= J.toeL || j >= J.footR) return null; const a = end[j] ? V().copy(r[end[j]]).sub(r[j]).normalize() : V(0, 1, 0), k = 1 - g; return [g + k * a.x * a.x, k * a.x * a.y, k * a.x * a.z, k * a.x * a.y, g + k * a.y * a.y, k * a.y * a.z, k * a.x * a.z, k * a.y * a.z, g + k * a.z * a.z]; });
  }

  // ---------------------------------------------------------------- 每幀
  update(dt, { vel, aim, aiming = 1, crouch = 0, alert = 1 } = {}) {
    if (this.dead) { this.#updateDead(dt); return; }
    dt = clamp(dt, 1e-4, 0.1); this.t += dt; this.lastDt = dt;
    const R = this.root, yaw = this.yaw = R.rotation.y, first = this.first;
    for (let i = 0; i < NJ; i++) { this.pp[i].copy(this.p[i]); this.pq[i].copy(this.q[i]); } (this.prevRoot ??= V()).copy(this.rootPos ?? R.position); this.prevYaw = this.rootYaw ?? yaw; (this.rootPos ??= V()).copy(R.position); this.rootYaw = yaw;
    this.aimW = first ? aiming : damp(this.aimW, aiming, 9, dt); this.crW = first ? crouch : damp(this.crW, crouch, 7, dt); this.alW = first ? alert : damp(this.alW, alert, 4, dt);
    this.#actions(dt);
    this.#legsPlan(dt, vel);
    this.#torso(dt, aim);
    this.#gunPose(aim);
    this.#arms();
    this.#legs();
    this.#write(); this.first = false;
  }

  #actions(dt) {
    for (const s of [this.kick, this.kickR, this.chestS, this.headS, this.hipS]) s.step(dt);
    this.flinch = Math.max(0, this.flinch - dt * 2.6);
    if (this.act && (this.act.t += dt) >= this.act.dur) this.act = null;
    const out = this.act?.name === 'reload' && this.act.t > ACTIONS.reload.out && this.act.t < ACTIONS.reload.in; if (out !== !!this.magOut) { this.magOut = out; this.#range(this.lod); }
    const g = this.stg; if (g) { g.t += dt; g.env = smooth(0, 0.14, g.t) * (1 - smooth(0.5, 1.05, g.t)); g.fold = smooth(0.07, 0.34, g.t) * (1 - smooth(0.6, 1.1, g.t)); g.shift = 0.24 * g.k * smooth(0.04, 0.24, g.t) * (1 - smooth(0.62, 1.05, g.t)); if (g.t >= g.dur) this.stg = null; }
  }

  /** 決定步態權重、步頻與兩腳落點。腳著地後鎖在世界座標，離地才追上目標，所以根節點怎麼動都不會滑步。 */
  #legsPlan(dt, vel) {
    const { feet, acc, kit, s } = this, M = kit.moves, yaw = this.yaw, v = a1.set(vel?.x ?? 0, 0, vel?.z ?? 0), sp = v.length();
    this.speed = damp(this.speed, sp, 12, dt); rotY(v, -yaw);
    if (sp > 0.05) { const th = Math.atan2(v.x, v.z); this.theta = this.moving ? wrap(this.theta + wrap(th - this.theta) * (1 - Math.exp(-14 * dt))) : th; }
    const was = this.moving; this.moving = sp > (was ? 0.12 : 0.22);
    this.mv = damp(this.mv, this.moving ? 1 : 0, this.moving ? 9 : 7, dt);
    const c = this.crW, sp1 = Math.max(this.speed, 0.15) / s, th = this.theta, ath = Math.abs(th);
    // 往左跑時若骨盆跟著左轉，腰會擰過頭（右手持槍胸口偏右），所以左側較早換成倒退步
    const lim = th > 0 ? 98 * DEG : 116 * DEG; if (ath > lim + 8 * DEG) this.backT = 1; else if (ath < lim - 8 * DEG) this.backT = 0; this.back = was ? damp(this.back, this.backT ?? 0, 12, dt) : (this.backT ?? 0);
    const side = Math.sin(th) ** 2 * (1 - smooth(0.9, 1.6, sp1)), W = this.gait ??= []; W.length = 0;
    const put = (set, w0) => {
      const S = M.sets[set], ladder = (list, w, dir) => { if (w < 1e-3) return; let i = 0; while (i < list.length - 1 && sp1 > list[i + 1].speed) i++; const a = list[i], b = list[Math.min(i + 1, list.length - 1)], u = a === b ? 0 : sat((sp1 - a.speed) / (b.speed - a.speed)); if (u < 1) W.push([a, w * (1 - u), wrap(th - dir)]); if (u > 0) W.push([b, w * u, wrap(th - dir)]); };
      ladder(S.F, w0 * (1 - side) * (1 - this.back), 0); ladder(S.B, w0 * (1 - side) * this.back, Math.PI); ladder(th > 0 ? S.L : S.R, w0 * side, th > 0 ? Math.PI / 2 : -Math.PI / 2);
    };
    if (c < 0.999) put('stand', 1 - c); if (c > 0.001) put('crouch', c);
    let S0 = 0, T0 = 0; for (const [k, w] of W) { S0 += w * k.stride; T0 += w * k.dur; }
    const k = clamp((sp1 * T0 / S0) ** 0.55, 0.42, 1.65), rate = sp1 / (S0 * k);
    if (this.moving && !was) {
      // 起步：落在行進方向後面的那隻腳先抬
      const d = b1.set(Math.sin(th), 0, Math.cos(th)), l = rotY(b2.copy(feet[0].w).sub(this.root.position), -yaw).dot(d), r = rotY(b3.copy(feet[1].w).sub(this.root.position), -yaw).dot(d);
      this.phase = l < r ? 0.66 : 0.16;
    } else if (this.moving || this.mv > 0.02) this.phase = (this.phase + dt * rate) % 1;
    acc.fill(0); for (const [clip, w, phi] of W) M.add(clip, this.phase, w, phi, k, acc);

    for (const [i, f] of feet.entries()) {
      const o = 7 + i * 12, sd = f.side;
      if (this.moving) {
        const tw = b1.set(acc[o], 0, acc[o + 2]).multiplyScalar(s); rotY(tw, yaw).add(this.root.position); q1.set(acc[o + 3], acc[o + 4], acc[o + 5], acc[o + 6]).normalize(); q2.set(acc[o + 7], acc[o + 8], acc[o + 9], acc[o + 10]).normalize();
        const ly = 2 * Math.atan2(q1.y, q1.w), wy = ly + yaw, down = acc[o + 11] > 0.5; f.st = -1;
        if (this.first) { f.w.copy(tw); f.yaw = wy; f.on = down; }
        if (!down) f.loose = false;
        if (down && !f.on && !f.loose) f.on = true; else if (!down && f.on) { f.on = false; f.off.subVectors(f.w, tw); f.offYaw = wrap(f.yaw - wy); }
        if (f.on) { const dx = f.w.x - tw.x, dz = f.w.z - tw.z; if (dx * dx + dz * dz > 0.09 || Math.abs(wrap(f.yaw - wy)) > 1.1) { f.on = false; f.loose = true; f.off.set(dx, 0, dz); f.offYaw = wrap(f.yaw - wy); } }
        if (!f.on) { const e = Math.exp(-dt * Math.max(9, 5.5 * rate / 0.4)); f.off.multiplyScalar(e); f.offYaw *= e; f.w.addVectors(tw, f.off); f.yaw = wy + f.offYaw; }
        f.h = damp(f.h ?? 0, acc[o + 1] - this.rest[J.toeL].y, 40, dt); const e = 1 - Math.exp(-30 * dt);
        f.tilt.slerp(q3.setFromAxisAngle(UP, -ly).multiply(q1), e); f.toe.slerp(q3.setFromAxisAngle(UP, -2 * Math.atan2(q2.y, q2.w)).multiply(q2), e);
      } else {
        const kn = c, gp = this.stg ? this.stg.shift : 0, wide = 1 + 0.12 * this.own[2], h = b1.set(sd > 0 ? 0.185 * wide : -0.225 * wide, 0, sd > 0 ? lerp(0.25, 0.28, kn) : lerp(-0.20 * wide, -0.27, kn)); if (gp) h.addScaledVector(this.stg.dir, gp);
        rotY(h.multiplyScalar(s), yaw).add(this.root.position); const hy = yaw + (sd > 0 ? -10 : -24) * DEG;
        if (this.first) { f.w.copy(h); f.yaw = hy; f.on = true; f.st = -1; f.h = 0; }
        const ex = f.w.x - h.x, ez = f.w.z - h.z, err = Math.hypot(ex, ez) / 0.13 + Math.abs(wrap(f.yaw - hy)) / 0.42, other = feet[1 - i];
        if (f.st < 0 && (!f.on || (err > 1 && other.on && other.st < 0 && err >= (other.err ?? 0)))) { f.st = 0; f.from.copy(f.w); f.fromYaw = f.yaw; f.fromH = f.h ?? 0; f.on = false; f.T = clamp(0.3 - 0.03 * err, 0.19, 0.3); }
        f.err = f.st >= 0 ? 0 : err;
        if (f.st >= 0) { f.st = Math.min(1, f.st + dt / f.T); const e = ease(f.st); f.w.lerpVectors(f.from, h, e); f.yaw = f.fromYaw + wrap(hy - f.fromYaw) * e; f.h = f.fromH * (1 - e) + 0.075 * Math.sin(Math.PI * f.st) * (1 - sat(f.fromH / 0.12)); if (f.st >= 1) { f.st = -1; f.on = true; f.h = 0; } }
        else f.h = damp(f.h ?? 0, 0, 18, dt);
        const e = 1 - Math.exp(-14 * dt); q1.setFromAxisAngle(b2.set(1, 0, 0), sd < 0 ? 52 * DEG * kn : 0); f.tilt.slerp(q1, e); f.toe.slerp(q2.identity(), e);
      }
      // 世界 → 角色座標
      f.ball.set(f.w.x - this.root.position.x, 0, f.w.z - this.root.position.z); rotY(f.ball, -yaw).multiplyScalar(1 / s); f.ball.y = this.rest[J.toeL].y + (f.h ?? 0);
      q1.setFromAxisAngle(UP, wrap(f.yaw - yaw)); f.q.multiplyQuaternions(q1, f.tilt); f.tq.multiplyQuaternions(q1, f.toe);
      const [ft, te] = sd > 0 ? [J.footL, J.toeL] : [J.footR, J.toeR]; f.ankle.subVectors(this.rest[ft], this.rest[te]).applyQuaternion(f.q).add(f.ball);
    }
  }

  #torso(dt, aim) {
    const { p, q, rest, acc, mv, feet } = this, c = this.crW, aw = this.aimW, sprint = smooth(3, 4.4, this.speed) * mv * (1 - aw), stg = this.stg;
    // 骨盆：靜止時用側身站姿，移動時換成動捕
    const [own0, own1, , own3] = this.own, idleY = lerp(lerp(0.915, 0.875, aw), 0.565, c), hipY = lerp(idleY, acc[1] - 0.24 * c, mv), mid = b1.addVectors(feet[0].ball, feet[1].ball).multiplyScalar(0.5);
    const H = p[J.hips].set(lerp(mid.x * 0.75, acc[0], mv), hipY, lerp(mid.z * 0.75 - 0.045 - 0.03 * aw, acc[2] - 0.02 * this.speed * 0.2, mv)).add(this.hipS.x);
    // 站定時人不會完全靜止：重心在兩腳間慢慢移，骨盆跟著微轉，肩膀反向補回來（槍口由瞄準另外解，不受影響）
    const st = (1 - mv) * (1 - 0.45 * c), t0 = this.t + this.sway, wx = (Math.sin(t0 * 0.71) + 0.55 * Math.sin(t0 * 1.63 + 1.1)) * st, wz = (Math.sin(t0 * 0.53 + 2.2) + 0.5 * Math.sin(t0 * 1.37)) * st; H.x += wx * 0.016; H.z += wz * 0.011; H.y -= Math.abs(wx) * 0.005;
    q2.set(acc[3], acc[4], acc[5], acc[6]).normalize(); q1.setFromEuler(eul.set(3 * DEG, -26 * DEG * (0.35 + 0.65 * aw) + wx * 2.4 * DEG, wx * 1.3 * DEG, 'YXZ')); q[J.hips].slerpQuaternions(q1, q2, mv);
    if (stg) { const e = stg.env; H.addScaledVector(stg.dir, 0.17 * e * stg.k); H.y -= 0.08 * e + 0.12 * stg.fold; }
    // 伸不直的腿會讓腳離地，寧可降低骨盆
    for (const [i, L] of [this.kit.limbs.legL, this.kit.limbs.legR].entries()) {
      const f = feet[i]; b2.subVectors(rest[L.a], rest[0]).applyQuaternion(q[J.hips]); const dx = f.ankle.x - H.x - b2.x, dz = f.ankle.z - H.z - b2.z, m = (L.l1 + L.l2) * (f.on ? 0.992 : 1.03), h = m * m - dx * dx - dz * dz;
      if (h > 0) { const top = f.ankle.y + Math.sqrt(h) - b2.y; if (H.y > top) H.y = top; } else H.y = Math.min(H.y, f.ankle.y + 0.45);
    }
    // 瞄準角（相對角色正面）
    const eyeY = H.y + 0.62; rotY(b3.copy(aim ?? b3.set(0, eyeY, 10)).sub(this.root.position), aim ? -this.yaw : 0).multiplyScalar(1 / this.s); const dist = Math.hypot(b3.x, b3.z);
    const ty = clamp(Math.atan2(b3.x, b3.z), -1.35, 1.35), tp = clamp(Math.atan2(b3.y - eyeY, Math.max(dist, 0.4)), -1.1, 1.1), e = this.first ? 1 : 1 - Math.exp(-dt * 16);
    this.aimYaw += (ty - this.aimYaw) * e; this.aimPitch += (tp - this.aimPitch) * e;
    const look = Math.max(aw, this.alW), run = sat(this.speed / 4.5) * mv, br = Math.sin(this.t * 1.7), step = Math.sin(TAU * this.phase) * mv, hipYaw = 2 * Math.atan2(q[J.hips].y, q[J.hips].w);
    // 中彈先被推得側傾，接著往同側扭身，側傾就成了彎腰護住傷處
    const fold = stg ? stg.fold : 0; let cy = lerp(lerp(hipYaw * 0.35, this.aimYaw * 0.75, look * (1 - sprint)) - 10 * DEG, this.aimYaw - (lerp(28, 22, mv) + 7 * own0) * DEG, aw) + step * 7 * DEG * sprint + fold * Math.sign(stg?.dir.x ?? 0) * 34 * DEG; cy = hipYaw + clamp(wrap(cy - hipYaw), -1.35, 1.35);
    const cx = lerp(5, lerp(16 + 3 * own1, 11, c), aw) * DEG + 7 * DEG * c + 11 * DEG * run + br * 0.35 * DEG - this.aimPitch * 0.5 * aw - 4 * DEG * fold;
    const ch = q[J.chest].setFromEuler(eul.set(cx + wz * 1.1 * DEG, cy - wx * 1.2 * DEG, step * 1.6 * DEG - wx * 1.4 * DEG, 'YXZ')); this.#rotvec(this.chestS.x, q1, 0.62); ch.premultiply(q1);
    if (stg) { const l = b2.set(stg.dir.z * (1 - fold), 0, -stg.dir.x).length(); ch.premultiply(q1.setFromAxisAngle(b2.multiplyScalar(1 / l), stg.env * l * (9 + 15 * stg.k) * DEG)); }
    if (this.act) this.#actTorso(ch);
    const hq = q[J.hips]; q[J.spine].slerpQuaternions(hq, ch, 0.28); q[J.spine1].slerpQuaternions(hq, ch, 0.64);
    for (let j = J.spine; j <= J.neck; j++) p[j].subVectors(rest[j], rest[j - 1]).applyQuaternion(q[j - 1]).add(p[j - 1]);
    // 頭：看向目標；貼腮時往右下傾
    const hy = clamp(wrap(lerp(cy + Math.sin(this.t * 0.6) * 22 * DEG * (1 - this.alW), this.aimYaw, look) - cy), -1.25, 1.25) + cy, hd = q[J.head].setFromEuler(eul.set(-this.aimPitch * 0.92 * look + lerp(4, 3, aw) * DEG + wz * 0.8 * DEG, hy + wx * 0.9 * DEG, (15 + 4 * own3) * DEG * aw + wx * 1.1 * DEG, 'YXZ'));
    this.#rotvec(this.headS.x, q1, 0.8); hd.premultiply(q1); if (stg) hd.slerp(ch, 0.8 * Math.max(stg.env, fold)).premultiply(q1.setFromAxisAngle(b2.set(Math.cos(cy), 0, -Math.sin(cy)), fold * 14 * DEG));
    q[J.neck].slerpQuaternions(ch, hd, 0.45).premultiply(q1.setFromAxisAngle(b2.set(Math.cos(hy), 0, -Math.sin(hy)), lerp(6, 25, aw) * (1 - 0.8 * fold) * DEG)); p[J.head].subVectors(rest[J.head], rest[J.neck]).applyQuaternion(q[J.neck]).add(p[J.neck]);
  }
  #rotvec(v, out, max) { const l = v.length(); return l < 1e-6 ? out.identity() : out.setFromAxisAngle(b2.copy(v).multiplyScalar(1 / l), max * Math.tanh(l / max)); }

  /** 槍的位置：抵肩窩、膛線通過瞄準點；待命與衝刺時改用胸前持槍。 */
  #gunPose(aim) {
    const { p, q, rest, gun, gp, gq } = this, ch = q[J.chest], aw = this.aimW * (1 - 0.55 * this.flinch) * (this.stg ? 1 - 0.55 * this.stg.env : 1), mv = this.mv, sprint = smooth(3, 4.4, this.speed) * mv, step2 = Math.sin(TAU * 2 * this.phase) * mv, step = Math.sin(TAU * this.phase) * mv;
    const at = (v, o) => o.subVectors(v, rest[J.chest]).applyQuaternion(ch).add(p[J.chest]);
    // 待命
    const R = CARRY.ready, P = CARRY.patrol, S = CARRY.sprint, al = this.alW, dir = b1.copy(P.dir).lerp(R.dir, al).lerp(S.dir, sprint).normalize().applyQuaternion(ch), butt = at(b2.copy(P.butt).lerp(R.butt, al).lerp(S.butt, sprint), b2); butt.y += step2 * 0.008 * (1 + 2 * sprint); butt.x += step * 0.01 * (1 + 2 * sprint);
    gunQuat(dir, UP, gq); gp.copy(gun.butt).applyQuaternion(gq).negate().add(butt);
    // 瞄準：槍托固定在肩窩，解出讓膛線通過目標的方向
    if (aw > 0.001) {
      const B = at(POCKET, b2); B.y += step2 * 0.004 + Math.sin(this.t * 1.7) * 0.0015; const T = rotY(b3.copy(aim ?? b3.set(0, 1.5, 10)).sub(this.root.position), aim ? -this.yaw : 0).multiplyScalar(1 / this.s);
      if (a1.subVectors(T, B).length() < 1.6) T.copy(B).addScaledVector(a1.normalize(), 1.6);
      dir.subVectors(T, B).normalize(); for (let i = 0; i < 3; i++) { gunQuat(dir, UP, q2); a1.subVectors(gun.muzzle, gun.butt).applyQuaternion(q2).add(B); dir.subVectors(T, a1).normalize(); } gunQuat(dir, UP, q2);
      a2.copy(gun.butt).applyQuaternion(q2).negate().add(B); gp.lerp(a2, aw); gq.slerp(q2, aw);
    }
    if (this.act) this.#actGun(at);
    // 後座：沿膛線後退並上揚
    q1.setFromEuler(eul.set(this.kickR.x.x, this.kickR.x.y, this.kickR.x.z)); gp.add(a1.copy(this.kick.x).applyQuaternion(gq)); gq.multiply(q1);
  }

  #arms() {
    const { p, q, rest, gun, gp, gq, kit } = this, ch = q[J.chest];
    for (const side of ['R', 'L']) {
      const sg = side === 'L' ? 1 : -1, clav = J['clav' + side], arm = J['arm' + side], hand = J['hand' + side], L = kit.limbs['arm' + side], H = gun[side];
      const T = b1.copy(H.p).applyQuaternion(gq).add(gp), hq = q[hand].multiplyQuaternions(gq, H.q), free = this.act ? this.#actHand(side, T, hq) : null;
      p[clav].subVectors(rest[clav], rest[J.chest]).applyQuaternion(ch).add(p[J.chest]); const c0 = b2.subVectors(rest[arm], rest[clav]).applyQuaternion(ch), len = c0.length(), reach = (L.l1 + L.l2) * 0.93;
      // 鎖骨往目標方向帶，手才搆得到又不用拉長手臂
      const d = a1.subVectors(T, p[clav]).sub(c0).length(), ang = clamp((d - reach * 0.86) / len, 0, 0.5); a2.subVectors(T, p[clav]); const ax = a3.crossVectors(c0, a2); if (ax.lengthSq() > 1e-8) q1.setFromAxisAngle(ax.normalize(), ang); else q1.identity(); q1.multiply(q4.setFromAxisAngle(a3.set(0, 0, 1).applyQuaternion(ch), sg * 13 * DEG * this.aimW));   // 舉槍時肩膀會縮起來護著脖子
      q[clav].multiplyQuaternions(q1, ch); p[arm].copy(c0).applyQuaternion(q1).add(p[clav]);
      // 手臂搆不到時沿護木往槍身滑，像真人換握點，而不是讓手懸在護木外
      if (side === 'L') { const R = (L.l1 + L.l2) * 0.995, w = a1.subVectors(T, p[arm]), b = a2.set(0, 0, 1).applyQuaternion(gq), wb = w.dot(b), out = w.lengthSq() - R * R; this.slide = !free && out > 0 && wb * wb > out ? clamp(-wb - Math.sqrt(wb * wb - out), 0, 0.08) : 0; T.addScaledVector(b, this.slide); }
      const pole = b3.set(sg * (side === 'R' ? 0.62 : 0.3), -0.9, side === 'R' ? -0.15 : 0.05); if (free && this.act.def.pole) pole.lerp(this.act.def.pole, free); pole.applyQuaternion(ch); this.#limb(L, p[arm], T, pole);
      // 手腕的扭轉分一半給前臂，避免腕部擰成糖果紙
      const fq = q[L.b]; q2.copy(fq).invert().multiply(hq); const tw = wrap(2 * Math.atan2(q2.x * L.f0.x + q2.y * L.f0.y + q2.z * L.f0.z, q2.w)); fq.multiply(q3.setFromAxisAngle(L.f0, tw * 0.5));
    }
  }
  #legs() {
    const { p, q, rest, kit, feet } = this, hq = q[J.hips], hipYaw = 2 * Math.atan2(hq.y, hq.w);
    for (const [i, f] of feet.entries()) {
      const L = i ? kit.limbs.legR : kit.limbs.legL, sd = f.side, th = p[L.a].subVectors(rest[L.a], rest[J.hips]).applyQuaternion(hq).add(p[J.hips]), fy = 2 * Math.atan2(f.q.y, f.q.w), a = hipYaw + 0.55 * wrap(fy - hipYaw) + sd * lerp(9, 17, this.aimW) * DEG;
      this.#limb(L, th, f.ankle, b3.set(Math.sin(a), 0, Math.cos(a))); const [ft, te] = i ? [J.footR, J.toeR] : [J.footL, J.toeL];
      q[ft].copy(f.q); q[te].copy(f.tq); p[te].subVectors(rest[te], rest[ft]).applyQuaternion(f.q).add(p[ft]);
    }
  }
  /** 兩骨 IK：pole 是關節突出的方向。 */
  #limb(L, A, T, pole) {
    const { p, q } = this, dir = a1.subVectors(T, A), d = clamp(dir.length(), Math.abs(L.l1 - L.l2) + 0.02, (L.l1 + L.l2) * 0.9995); dir.normalize();
    const e = a2.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(), ca = clamp((L.l1 * L.l1 + d * d - L.l2 * L.l2) / (2 * L.l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca), hinge = a3.crossVectors(e, dir);
    const u = b2.copy(dir).multiplyScalar(ca).addScaledVector(e, sa); p[L.b].copy(u).multiplyScalar(L.l1).add(A); p[L.c].copy(dir).multiplyScalar(d).add(A);
    basis(u, hinge, q[L.a]).multiply(L.i1); const f = u.subVectors(p[L.c], p[L.b]).normalize(); basis(f, hinge, q[L.b]).multiply(L.i2);
  }

  // ---------------------------------------------------------------- 換彈、丟雷、近戰的關鍵格
  #actTorso(ch) { const k = track(this.act.def.torso, this.act.t); ch.multiply(q1.setFromEuler(eul.set(k[0] * DEG, k[1] * DEG, k[2] * DEG, 'YXZ'))); }
  #actGun(at) {
    const k = track(this.act.def.gun, this.act.t), w = sat(k[0]); if (w < 1e-3) return; const { gp, gq } = this, dir = a1.set(k[4], k[5], k[6]).normalize().applyQuaternion(this.q[J.chest]);
    gunQuat(dir, UP, q2).multiply(q3.setFromAxisAngle(b3.set(0, 0, 1), k[7] * DEG)); gq.slerp(q2, w); gp.lerp(at(a1.set(k[1], k[2], k[3]), a2), w);
  }
  /** 離開握把的那隻手：關鍵格＝[時間, 座標系（g 槍、c 胸口）, 手腕位置, 手指方向, 掌心朝向]。 */
  #actHand(side, T, hq) {
    const keys = this.act.def[side]; if (!keys) return null; const t = this.act.t; let i = 0; while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
    const A = keys[i], B = keys[i + 1], u = ease(sat((t - A[0]) / (B[0] - A[0]))), ch = this.q[J.chest], grip = b2.copy(T), gripQ = q4.copy(hq), pose = (K, P, R) => {
      if (K[1] === 'grip') { P.copy(grip); return R.copy(gripQ); }
      P.set(K[2], K[3], K[4]); basis(a3.set(K[5], K[6], K[7]).normalize(), a4.set(K[8], K[9], K[10]), R).multiply(this.kit.palm[side]);
      if (K[1] === 'g') { P.applyQuaternion(this.gq).add(this.gp); return R.premultiply(this.gq); }
      P.sub(this.rest[J.chest]).applyQuaternion(ch).add(this.p[J.chest]); return R.premultiply(ch);
    };
    pose(A, a1, q1); pose(B, a2, q2); T.lerpVectors(a1, a2, u); hq.slerpQuaternions(q1, q2, u); return A[1] === 'grip' ? u : B[1] === 'grip' ? 1 - u : 1;
  }


  #write() {
    const { p, q, rest, girth, rig, s } = this, M = rig.skeleton.boneMatrices;
    for (let j = 0, o = 0; j < NJ; j++, o += 16) {
      const { x, y, z, w } = q[j], r = rest[j], t = p[j], x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
      let m0 = 1 - yy - zz, m1 = xy + wz, m2 = xz - wy, m4 = xy - wz, m5 = 1 - xx - zz, m6 = yz + wx, m8 = xz + wy, m9 = yz - wx, m10 = 1 - xx - yy; const g = girth?.[j];
      if (g) { const a = m0, b = m4, c = m8, d = m1, e = m5, f = m9, h = m2, i = m6, k = m10; m0 = a * g[0] + b * g[3] + c * g[6]; m4 = a * g[1] + b * g[4] + c * g[7]; m8 = a * g[2] + b * g[5] + c * g[8]; m1 = d * g[0] + e * g[3] + f * g[6]; m5 = d * g[1] + e * g[4] + f * g[7]; m9 = d * g[2] + e * g[5] + f * g[8]; m2 = h * g[0] + i * g[3] + k * g[6]; m6 = h * g[1] + i * g[4] + k * g[7]; m10 = h * g[2] + i * g[5] + k * g[8]; }
      M[o] = m0; M[o + 1] = m1; M[o + 2] = m2; M[o + 3] = 0; M[o + 4] = m4; M[o + 5] = m5; M[o + 6] = m6; M[o + 7] = 0; M[o + 8] = m8; M[o + 9] = m9; M[o + 10] = m10; M[o + 11] = 0;
      M[o + 12] = t.x - (m0 * r.x + m4 * r.y + m8 * r.z); M[o + 13] = t.y - (m1 * r.x + m5 * r.y + m9 * r.z); M[o + 14] = t.z - (m2 * r.x + m6 * r.y + m10 * r.z); M[o + 15] = 1;
    }
    rig.skeleton.dirty = true;
    const k = a1.setScalar(s); rig.gun.matrix.compose(a2.copy(this.gp).multiplyScalar(s), this.gq, k); rig.gun.matrixWorldNeedsUpdate = true;
    a2.copy(rest[J.head]).applyQuaternion(q[J.head]).negate().add(p[J.head]).multiplyScalar(s); rig.eyes.matrix.compose(a2, q[J.head], k); rig.eyes.matrixWorldNeedsUpdate = true;
    rig.body.boundingSphere.center.copy(p[J.hips]);
  }
  #updateDead(dt) {
    if (this.asleep) return; this.ragdoll.update(dt); this.asleep = this.ragdoll.done; this.deadT += dt;
    // 夜視鏡斷電：閃兩下再熄
    const k = this.deadT > 0.75 ? 0 : (1 - this.deadT / 0.75) * (Math.sin(this.deadT * 61) > -0.35 ? 1 : 0.15); this.eyes.material.color?.copy(this.eyeBase).multiplyScalar(k); this.eyes.visible = k > 0; this.#write();
  }

  // ---------------------------------------------------------------- 對外
  /** 角色座標 → 世界座標 */
  toWorld(v) { return rotY(v.multiplyScalar(this.s), this.root.rotation.y).add(this.root.position); }
  muzzle(outPos, outDir) { outPos.copy(this.gun.muzzle).applyQuaternion(this.gq).add(this.gp); this.toWorld(outPos); if (outDir) rotY(outDir.set(0, 0, -1).applyQuaternion(this.gq), this.root.rotation.y); return outPos; }
  joint(name, out) { return this.toWorld(out.copy(this.p[J[name]])); }
  fire() { const r = this.rand; this.kick.v.z += 1.7; this.kickR.v.x += 2.1 + 0.9 * r(); this.kickR.v.y += (r() - 0.5) * 1.6; this.chestS.v.x -= 0.95; this.headS.v.x -= 0.6; this.hipS.v.z -= 0.05; }
  /** 回傳動作長度（秒）；throw 的 release、melee 的 hit 見 ACTIONS。stagger 可帶子彈的世界方向，不帶就隨機往一側。 */
  play(name, dirWorld) {
    if (this.dead) return 0; const c = Math.cos(this.root.rotation.y), s = Math.sin(this.root.rotation.y), r = this.rand;
    if (name.startsWith('hit_')) { const [x, z] = { f: [0, -1], b: [0, 1], l: [-1, 0], r: [1, 0] }[name[4]]; this.hit(b1.set(x * c + z * s, 0, z * c - x * s), 'torso', 1.3); return 0.5; }
    if (name === 'stagger') { const d = dirWorld ? rotY(b1.set(dirWorld.x, 0, dirWorld.z), -this.root.rotation.y).normalize() : b1.set(0, 0, -0.55); if (Math.abs(d.x) < 0.5) d.x = (d.x || r() - 0.5) < 0 ? -0.85 : 0.85; this.#stagger(d.normalize()); return ACTIONS.stagger.dur; }
    const def = KEYS[name]; if (!def) throw new Error('沒有這個動作：' + name); this.act = { name, t: 0, dur: ACTIONS[name].dur, def }; return this.act.dur;
  }
  /** 踉蹌時頭會離開根節點約半公尺；那個方向有牆就縮小位移，免得插進牆裡。 */
  #room(dir) {
    const { phys } = this.kit; if (!phys) return 1;
    const hit = phys.world.castRay(new phys.RAPIER.Ray(this.joint('chest', V()), rotY(V().copy(dir), this.root.rotation.y)), 1, true, undefined, phys.GROUP.PLAYER); return hit ? sat((hit.timeOfImpact - 0.3) / 0.6) : 1;
  }
  #stagger(dir) { this.act = null; this.stg = { k: this.#room(dir), t: 0, dur: ACTIONS.stagger.dur, dir: dir.clone(), env: 0, fold: 0, shift: 0 }; this.headS.v.set(dir.z * 5, 0, -dir.x * 5); this.flinch = 1; }
  /** dirWorld 是子彈行進方向；strength 1 約等於一發步槍彈打在護甲上。 */
  hit(dirWorld, part = 'torso', strength = 1) {
    if (this.dead) return; const d = rotY(a1.set(dirWorld.x, 0, dirWorld.z), -this.root.rotation.y); if (d.lengthSq() < 1e-6) d.set(0, 0, -1); d.normalize(); const ax = a2.set(d.z, 0, -d.x), k = Math.min(strength, 3), side = this.rand() < 0.5 ? -1 : 1;
    if (part === 'head') { this.headS.v.addScaledVector(ax, 13 * k); this.chestS.v.addScaledVector(ax, 2.8 * k); }
    else if (part === 'arm') { this.chestS.v.addScaledVector(ax, 3.2 * k); this.chestS.v.y += side * 6.5 * k; this.kickR.v.y += side * 5 * k; this.kickR.v.x -= 3 * k; }
    else if (part === 'leg') { this.hipS.v.y -= 1.7 * k; this.hipS.v.addScaledVector(d, 0.55 * k); this.chestS.v.addScaledVector(ax, -3 * k); }
    else { this.chestS.v.addScaledVector(ax, 7.2 * k); this.chestS.v.y += side * 6.4 * k; this.chestS.v.z += side * 4.6 * k; this.headS.v.addScaledVector(ax, -5.5 * k); this.headS.v.z -= side * 4 * k; this.hipS.v.addScaledVector(d, 1.15 * k); this.hipS.v.x += side * 0.35 * k; this.kickR.v.x += 2.4 * k; }
    this.flinch = Math.min(1, this.flinch + 0.42 * k);
  }
  /** impulse 單位是公斤·公尺／秒，步槍致死約 60～120，霰彈或爆炸約 200～350。 */
  die(impulse, part = 'torso') {
    if (this.dead) return; this.dead = true; this.deadT = 0; this.act = this.stg = null; if (!this.kit.phys) { this.asleep = true; this.eyes.visible = false; return; }
    this.ragdoll = new Ragdoll(this, impulse ?? V(), part);
  }
  raycast(origin, dir, maxDist = 100) {
    const yaw = this.root.rotation.y, o = rotY(a1.copy(origin).sub(this.root.position), -yaw).multiplyScalar(1 / this.s), d = rotY(a2.copy(dir), -yaw).normalize(), { p, q, rest } = this; let best = maxDist / this.s, hit = null;
    // 先用一顆大球剔除，大多數子彈不必逐根骨頭算
    const c = p[J.hips], bx = o.x - c.x, by = o.y - c.y, bz = o.z - c.z, bb = bx * d.x + by * d.y + bz * d.z; if (bx * bx + by * by + bz * bz - bb * bb > 1.7) return null;
    const pack = /rifle|heavy/.test(this.cfg.base || this.variant); for (const h of HULL) { if (h.pack && !pack) continue;
      const g = h.a === J.head ? 1 : this.cfg.girth; if (h.off) { a3.copy(h.off).applyQuaternion(q[h.a]).add(p[h.a]); a4.copy(h.off2).applyQuaternion(q[h.a]).add(p[h.a]); } else { a3.copy(p[h.a]); a4.copy(p[h.b]); }
      const t = rayCapsule(o, d, a3, a4, h.r * g); if (t >= 0 && t < best) { best = t; hit = h; b1.copy(a3); b2.copy(a4); }
    }
    if (!hit) return null; const pt = V().copy(d).multiplyScalar(best).add(o), ab = b2.sub(b1), k = sat(b3.subVectors(pt, b1).dot(ab) / Math.max(ab.lengthSq(), 1e-9)), n = V().copy(pt).sub(b1.addScaledVector(ab, k)).normalize();
    return { dist: best * this.s, point: this.toWorld(pt), normal: rotY(n, yaw), part: hit.part, bone: hit.bone };
  }
  dispose() { this.ragdoll?.dispose(); this.root.removeFromParent(); this.root.clear(); this.rig.gun.visible = true; (this.kit.pool[this.variant] ??= []).push(this.rig); }
}
