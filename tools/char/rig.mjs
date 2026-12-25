import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..').replace(/\\/g, '/');
export const SRC = {
  body: `${ROOT}/assets_src/obja/9e82fabf.glb`,
  m4: `${ROOT}/assets_src/glb/models_fp_m4a1.glb`,
  ak: `${ROOT}/assets_src/glb/models_fp_ak47.glb`,
  optics: `${ROOT}/assets_src/glb/models_weapons_optics.glb`,
  bamen: `${ROOT}/assets_src/glb/models_characters_soldier.glb`,
  ual1: `${ROOT}/assets_src/anim/UAL1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb`,
  ual1rm: `${ROOT}/assets_src/anim/UAL1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard_RM.glb`,
};
export const OUT = `${ROOT}/public/assets/char`;
export const JOINTS = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
export const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
export const J = Object.fromEntries(JOINTS.map((n, i) => [n, i]));

export async function readGLB(file) {
  await MeshoptDecoder.ready;
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(file);
}

const V = a => new THREE.Vector3(...a);
export const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];

/** 綁定姿勢（公尺、Y 朝上），原點移到骨盆正下方。 */
export function bodyRig(doc) {
  const skin = doc.getRoot().listSkins()[0], ibm = skin.getInverseBindMatrices(), names = skin.listJoints().map(j => j.getName().replace(/^mixamorig:/, '').replace(/_\d+$/, '')), pos = {}, e = [];
  names.forEach((n, i) => { pos[n] = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(ibm.getElement(i, e)).invert()); });
  const shift = new THREE.Vector3(pos.Hips.x, 0, pos.Hips.z);
  for (const n in pos) pos[n].sub(shift);
  const map = names.map(n => {
    if (n in J) return { j: J[n] };
    const f = /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)(\d)$/.exec(n);
    if (f) return { j: J[f[1] + 'Hand'], finger: n };
    if (n.startsWith('Head')) return { j: J.Head };
    if (n.includes('Toe_End')) return { j: J[n.startsWith('Left') ? 'LeftToeBase' : 'RightToeBase'] };
    return { j: 0 };
  });
  return { pos, shift, map, ...lengthenArms(pos) };
}

/** 來源模型肩到腕只有 0.41 m，抵肩舉槍時左手搆不到護木，所以把上臂和前臂沿骨軸拉長。
 *  stretch(v, sw) 用同一組蒙皮權重位移頂點，關節處不會裂開。 */
const ARM_K = 0.25;
function lengthenArms(pos) {
  const side = ['Left', 'Right'].map(s => {
    const S = pos[s + 'Arm'], E = pos[s + 'ForeArm'], W = pos[s + 'Hand'], u = E.clone().sub(S), f = W.clone().sub(E), Lu = u.length(), Lf = f.length(); u.normalize(); f.normalize();
    const du = u.clone().multiplyScalar(ARM_K * Lu), df = f.clone().multiplyScalar(ARM_K * Lf);
    return { arm: J[s + 'Arm'], fore: J[s + 'ForeArm'], hand: J[s + 'Hand'], S, E, u, f, du, dw: du.clone().add(df) };
  });
  const rest = JOINTS.map(n => pos[n].clone()), t = new THREE.Vector3();
  for (const a of side) { rest[a.fore].add(a.du); rest[a.hand].add(a.dw); }
  const stretch = (v, sw) => {
    const o = v.clone();
    for (const a of side) {
      if (sw[a.arm]) o.addScaledVector(a.u, sw[a.arm] * ARM_K * Math.max(0, t.copy(v).sub(a.S).dot(a.u)));
      if (sw[a.fore]) o.addScaledVector(a.du, sw[a.fore]).addScaledVector(a.f, sw[a.fore] * ARM_K * t.copy(v).sub(a.E).dot(a.f));
      if (sw[a.hand]) o.addScaledVector(a.dw, sw[a.hand]);
    }
    return v.copy(o);
  };
  return { rest, stretch };
}

/** 第一人稱手臂模型的預設姿勢就是握槍姿勢；取各指節位置，換成實際尺寸的槍座標。 */
export async function gripFrom(file, scale) {
  const doc = await readGLB(file), at = {};
  for (const n of doc.getRoot().listNodes()) at[n.getName()] = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(n.getWorldMatrix())).multiplyScalar(scale);
  const side = s => {
    const c = k => at[`Bone_${s}.${String(k).padStart(3, '0')}`], end = k => at[`Bone_${s}.${String(k).padStart(3, '0')}_end`];
    return { wrist: at[`Hand_${s}`], Index: [c(5), c(6), c(7), end(7)], Middle: [c(9), c(10), c(11), end(11)], Ring: [c(13), c(14), c(15), end(15)], Pinky: [c(17), c(18), c(19), end(19)], Thumb: [c(20), c(21), c(22), end(22)] };
  };
  return { L: side('L'), R: side('R'), at, doc };
}

const basis = (f, a) => { const x = f.clone().normalize(), y = a.clone().addScaledVector(x, -a.dot(x)).normalize(), z = new THREE.Vector3().crossVectors(x, y); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };

/** 手在槍座標中的位置與旋轉（相對綁定姿勢的世界差量）；fingers 是手座標內各指節的差量變換。 */
export function fitHand(rig, side, grip) {
  const N = side === 'L' ? 'Left' : 'Right', p = n => rig.pos[`${N}Hand${n}`], w = rig.pos[`${N}Hand`], g = grip[side];
  const q0 = basis(p('Middle1').clone().sub(w), p('Pinky1').clone().sub(p('Index1'))), q1 = basis(g.Middle[0].clone().sub(g.wrist), g.Pinky[0].clone().sub(g.Index[0]));
  const q = q1.multiply(q0.invert()), pos = g.Middle[0].clone().sub(p('Middle1').clone().sub(w).applyQuaternion(q));
  const fingers = {}, qi = q.clone().invert();
  for (const f of FINGERS) {
    let D = new THREE.Quaternion(), at = p(f + '1').clone();
    for (let k = 1; k <= 3; k++) {
      const r = p(f + (k + 1)).clone().sub(p(f + k)), cur = r.clone().applyQuaternion(D).normalize(), want = g[f][k].clone().sub(g[f][k - 1]).applyQuaternion(qi).normalize();
      D = new THREE.Quaternion().setFromUnitVectors(cur, want).multiply(D);
      fingers[`${N}Hand${f}${k}`] = { q: D.clone(), at: at.clone(), rest: p(f + k).clone() };
      at = at.clone().add(r.applyQuaternion(D));
    }
    fingers[`${N}Hand${f}4`] = { q: D.clone(), at: at.clone(), rest: p(f + '4').clone() };
  }
  return { pos, q, fingers };
}

/** 一個檔案＝[u32 json 長度][json][4 位元組對齊][資料]，少一次請求。 */
export function pack(file, meta, arrays) {
  const chunks = []; let off = 0; meta.arrays = {};
  for (const [k, a] of Object.entries(arrays)) { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; meta.arrays[k] = [a.constructor.name, off, a.length]; chunks.push(b, Buffer.alloc(pad)); off += b.length + pad; }
  let j = Buffer.from(JSON.stringify(meta)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]);
  const h = Buffer.alloc(4); h.writeUInt32LE(j.length); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.concat([h, j, ...chunks]));
  return 4 + j.length + off;
}
export const round = (a, n = 5) => [...a].map(v => +v.toFixed(n));
export { V };
