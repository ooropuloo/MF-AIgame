import * as THREE from 'three';
import { toCreasedNormals, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { J, JOINTS } from './rig.mjs';

const V = (x, y, z) => new THREE.Vector3(x, y, z), DEG = Math.PI / 180;

/** 多項式最小平方：板件要的是順著身體的平滑曲面，不是布料的每一道摺痕。 */
const TERMS = [() => 1, (u, v) => v, (u, v) => v * v, u => u * u, u => u ** 4, u => u, (u, v) => u * v];
function fit(samples) {
  const n = TERMS.length, A = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === j ? 1e-4 * samples.length : 0)));
  for (const [u, v, r] of samples) { const t = TERMS.map(f => f(u, v)); for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += t[i] * t[j]; A[i][n] += t[i] * r; } }
  for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; for (let k = 0; k < n; k++) if (k !== i) { const m = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= m * A[i][j]; } }
  const c = A.map((r, i) => r[n] / r[i]); return (u, v) => TERMS.reduce((s, f, i) => s + c[i] * f(u, v), 0);
}

/** 重裝護甲（armor）與狙擊手配件（scout）。hit(起點, 方向) 回傳到身體表面的距離，板件照量到的外形長出來，所以會貼身；bare 只量背心本體。 */
export function armorParts(rig, TILES, mapUV, hit, bare) {
  const P = n => rig.rest[J[n]], out = { armor: [], scout: [] }; let plateNo = 0;
  const part = (pos, idx, uv, joint, tile, crease = 0.5) => {
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flatMap(([a, b]) => mapUV(TILES[tile], a, b)), 2)); g.setIndex(idx);
    g = mergeVertices(toCreasedNormals(g, crease), 1e-5); g.computeTangents(); const n = g.attributes.position.count, w = new Float32Array(JOINTS.length); for (const [k, x] of typeof joint === 'string' ? [[joint, 1]] : Object.entries(joint)) w[J[k]] = x;
    return { pos: [...g.attributes.position.array], nor: [...g.attributes.normal.array], tan: [...g.attributes.tangent.array], uv: [...g.attributes.uv.array], sw: Array.from({ length: n }, () => w), sp: Array(n).fill(TILES[tile].spec ?? 1), idx: [...g.index.array] };
  };
  /** 沿骨頭 a→b 的圓柱面取樣。out0 是板件正中央朝外的方向，half 是左右各幾度，h 是沿軸的範圍（公尺）。 */
  const wrap = ({ a, b, face, half, h, R = 0.3 }) => {
    const ax = b.clone().sub(a).normalize(), f = face.clone().addScaledVector(ax, -face.dot(ax)).normalize(), s = new THREE.Vector3().crossVectors(ax, f);
    return (u, v) => { const t = u * half * DEG, d = f.clone().multiplyScalar(Math.cos(t)).addScaledVector(s, Math.sin(t)); return { c: a.clone().addScaledVector(ax, h[0] + (h[1] - h[0]) * v), d, R }; };
  };
  /** us／vs：格線（-1..1、0..1），us 最外一格是倒角；taper(v) 收窄輪廓；raise(u,v) 額外浮起高度，做出階梯面。 */
  const plate = (map, joint, { us = [-1, -0.9, -0.45, 0, 0.45, 0.9, 1], vs = [0, 0.08, 0.5, 0.92, 1], gap = 0.004, thick = 0.009, taper = () => 1, raise = () => 0, tile = 'armor', group = 'armor', slope = 0, uvScale = 1.7, pct = 0.93 }) => {
    const S = []; for (let i = -6; i <= 6; i++) for (let j = 0; j <= 8; j++) { const v = j / 8, u = i / 6 * taper(v), m = map(u, v), h = hit(m.c.clone().addScaledVector(m.d, m.R), m.d.clone().negate()); if (h !== null && h < m.R) S.push([u, v, m.R - h]); }
    const base = fit(S), over = S.map(([u, v, r]) => r - base(u, v)).sort((x, y) => x - y), lift = Math.max(0, over[Math.min(over.length - 1, Math.floor(over.length * pct))]) + gap;
    const pos = [], uv = [], idx = [], nu = us.length, nv = vs.length, U0 = (plateNo * 0.37) % 0.5, V0 = (plateNo * 0.61) % 0.5; plateNo++;
    const add = (u, v, h) => { const k = u * taper(v), m = map(k, v), r = base(k, v) + lift + h + slope * v; const p = m.c.clone().addScaledVector(m.d, r); pos.push(p.x, p.y, p.z); const w = map(0, 0).c.distanceTo(map(0, 1).c); uv.push([U0 + (k + 1) * 0.5 * Math.min(0.5, 0.3 * uvScale), V0 + v * Math.min(0.5, w * uvScale)]); return pos.length / 3 - 1; };
    const edge = (i, j) => i === 0 || j === 0 || i === nu - 1 || j === nv - 1, top = vs.map((v, j) => us.map((u, i) => add(u, v, edge(i, j) ? thick * 0.35 : thick + raise(u, v))));
    // 板件的正反面取決於取樣軸的手性，量第一格的法線來決定
    const at = i => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), A = at(top[1][1]), n = at(top[1][2]).sub(A).cross(at(top[2][1]).sub(A)), flip = n.dot(map(0, 0.5).d) < 0, tri = (a, b, c) => (flip ? idx.push(a, c, b) : idx.push(a, b, c)), quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) quad(top[j][i], top[j][i + 1], top[j + 1][i + 1], top[j + 1][i]);
    const ring = [...us.keys()].map(i => [i, 0]).concat([...vs.keys()].slice(1).map(j => [nu - 1, j]), [...us.keys()].slice(0, -1).reverse().map(i => [i, nv - 1]), [...vs.keys()].slice(1, -1).reverse().map(j => [0, j])), low = ring.map(([i, j]) => add(us[i], vs[j], -lift - 0.004));
    ring.forEach(([i, j], k) => { const m = (k + 1) % ring.length, [i2, j2] = ring[m]; quad(low[k], low[m], top[j2][i2], top[j][i]); });
    out[group].push(part(pos, idx, uv, joint, tile)); return { base, lift };
  };
  /** 倒角盒 */
  const box = (c, size, joint, { tile = 'armor', bevel = 0.006, rot = new THREE.Euler(), group = 'scout' } = {}) => {
    const h = size.map(x => x / 2), q = new THREE.Quaternion().setFromEuler(rot), pos = [], uv = [], idx = [], id = {}, U0 = (plateNo++ * 0.29) % 0.6;
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let k = 0; k < 3; k++) { const p = [x, y, z].map((s, i) => s * (h[i] - (i === k ? 0 : bevel))); id[[x, y, z, k]] = pos.length / 3; const w = V(...p).applyQuaternion(q).add(c); pos.push(w.x, w.y, w.z); uv.push([U0 + 0.2 + p[(k + 1) % 3] * 1.7, 0.4 + p[(k + 2) % 3] * 1.7]); }
    const tri = (a, b, d) => { const A = V(...pos.slice(a * 3, a * 3 + 3)), n = V(...pos.slice(b * 3, b * 3 + 3)).sub(A).cross(V(...pos.slice(d * 3, d * 3 + 3)).sub(A)); n.dot(A.clone().sub(c)) > 0 ? idx.push(a, b, d) : idx.push(a, d, b); }, quad = (a, b, d, e) => { tri(a, b, d); tri(a, d, e); };
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { const f = (a, b) => { const v = []; v[k] = s; v[(k + 1) % 3] = a; v[(k + 2) % 3] = b; return id[[...v, k]]; }; quad(f(-1, -1), f(1, -1), f(1, 1), f(-1, 1)); }
    for (let k = 0; k < 3; k++) { const a = (k + 1) % 3, b = (k + 2) % 3; for (const s of [-1, 1]) for (const t of [-1, 1]) { const f = (e, w) => { const v = []; v[k] = e; v[a] = s; v[b] = t; return id[[...v, w]]; }; quad(f(-1, a), f(1, a), f(1, b), f(-1, b)); } }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(id[[x, y, z, 0]], id[[x, y, z, 1]], id[[x, y, z, 2]]);
    out[group].push(part(pos, idx, uv, joint, tile, 0.3));
  };

  // ---------- 重裝 ----------
  const step = (u, v) => (Math.abs(u) < 0.62 && v > 0.2 && v < 0.8 ? 0.005 : 0), stepU = [-1, -0.92, -0.66, -0.6, 0, 0.6, 0.66, 0.92, 1], stepV = [0, 0.06, 0.18, 0.23, 0.77, 0.82, 0.94, 1];
  const torso = (y0, y1, half, z) => wrap({ a: V(0, y0, -0.02), b: V(0, y0 + 1, -0.02), face: V(0, 0, z), half, h: [0, y1 - y0], R: 0.45 });
  plate(torso(1.215, 1.455, 46, 1), 'Spine2', { us: stepU, vs: stepV, raise: step, thick: 0.016, gap: 0.002, taper: v => 0.92 + 0.08 * Math.sin(Math.PI * Math.min(1, v * 1.2)) - 0.3 * Math.max(0, v - 0.72) / 0.28 });
  plate(torso(1.2, 1.46, 44, -1), 'Spine2', { us: stepU, vs: stepV, raise: step, thick: 0.014, gap: 0.002, taper: v => 1 - 0.28 * Math.max(0, v - 0.7) / 0.3 });
  const neck = (yaw, half) => wrap({ a: V(0, 1.462, -0.035), b: V(0, 2.462, -0.02), face: V(Math.sin(yaw * DEG), 0, Math.cos(yaw * DEG)), half, h: [0, 0.088], R: 0.3 });
  plate(neck(0, 44), 'Spine2', { vs: [0, 0.14, 0.86, 1], thick: 0.01, gap: 0.008, slope: 0.012 }); for (const s of [1, -1]) plate(neck(92 * s, 46), 'Spine2', { us: [-1, -0.92, -0.6, -0.3, 0, 0.3, 0.6, 0.92, 1], vs: [0, 0.14, 0.86, 1], thick: 0.01, gap: 0.004, slope: 0.012 });
  plate(wrap({ a: V(0, 1.572, 0.02), b: V(0, 2.572, 0.02), face: V(0, 0, 1), half: 64, h: [0, 0.092], R: 0.3 }), 'Head', { us: [-1, -0.94, -0.5, -0.42, 0, 0.42, 0.5, 0.94, 1], vs: [0, 0.12, 0.88, 1], raise: u => (Math.abs(u) < 0.46 ? 0.006 : 0), thick: 0.008, gap: 0.003, taper: v => 0.8 + 0.2 * v });
  for (const [N, s] of [['Left', 1], ['Right', -1]]) {
    const arm = P(N + 'Arm'), fore = P(N + 'ForeArm'), hand = P(N + 'Hand'), thigh = P(N + 'UpLeg'), knee = P(N + 'Leg'), foot = P(N + 'Foot'), side = V(s, 0.15, 0);
    // 肩甲三片疊瓦，由下往上外擴，抬手時像鱗片一樣蓋住肩窩
    [[-0.072, 0.012, 74, 0.011], [-0.008, 0.066, 70, 0.005], [0.052, 0.122, 62, 0]].forEach(([h0, h1, half, lift]) => plate(wrap({ a: arm, b: fore, face: side, half, h: [h0, h1], R: 0.24 }), h0 < 0 ? { [N + 'Arm']: 0.72, [N + 'Shoulder']: 0.28 } : N + 'Arm', { us: [-1, -0.92, -0.6, -0.3, 0, 0.3, 0.6, 0.92, 1], vs: [0, 0.12, 0.88, 1], thick: 0.009, gap: 0.004 + lift }));
    plate(wrap({ a: fore, b: hand, face: V(s, 0.1, -0.35), half: 68, h: [0.035, 0.205], R: 0.2 }), N + 'ForeArm', { thick: 0.008, gap: 0.003, taper: v => 1 - 0.22 * v });
    plate(wrap({ a: thigh, b: knee, face: V(0.36 * s, 0, 1), half: 45, h: [0.145, 0.335], R: 0.26 }), N + 'UpLeg', { us: stepU, vs: stepV, raise: step, thick: 0.01, gap: 0.004, pct: 1, taper: v => 1 - 0.2 * v });
    plate(wrap({ a: knee, b: foot, face: V(0.12 * s, 0, 1), half: 62, h: [-0.062, 0.062], R: 0.24 }), { [N + 'Leg']: 0.55, [N + 'UpLeg']: 0.45 }, { us: [-1, -0.9, -0.5, -0.4, 0, 0.4, 0.5, 0.9, 1], vs: [0, 0.12, 0.3, 0.7, 0.88, 1], raise: (u, v) => (Math.abs(u) < 0.45 && v > 0.2 && v < 0.8 ? 0.008 : 0), thick: 0.011, gap: 0.004, taper: v => 1 - 0.35 * Math.abs(v - 0.5) });
    plate(wrap({ a: knee, b: foot, face: V(0.12 * s, 0, 1), half: 58, h: [0.075, 0.285], R: 0.22 }), N + 'Leg', { thick: 0.009, gap: 0.004, taper: v => 1 - 0.18 * v, us: [-1, -0.9, -0.12, 0, 0.12, 0.9, 1], raise: u => (Math.abs(u) < 0.05 ? 0.007 : 0) });
    // 狙擊手只有護膝
    plate(wrap({ a: knee, b: foot, face: V(0.12 * s, 0, 1), half: 50, h: [-0.055, 0.075], R: 0.24 }), { [N + 'Leg']: 0.55, [N + 'UpLeg']: 0.45 }, { group: 'scout', thick: 0.01, gap: 0.004, taper: v => 1 - 0.5 * Math.abs(v - 0.45) });
  }

  // ---------- 狙擊手：背負無線電與天線、左前臂顯示器 ----------
  const zb = Math.min(...[-0.04, 0.03, 0.1].flatMap(x => [1.2, 1.3, 1.4].map(y => -0.6 + bare(V(x, y, -0.6), V(0, 0, 1))))) - 0.016;
  box(V(0.035, 1.3, zb), [0.17, 0.25, 0.066], 'Spine2'); box(V(0.035, 1.395, zb - 0.004), [0.12, 0.05, 0.075], 'Spine2'); box(V(-0.075, 1.27, zb + 0.004), [0.04, 0.17, 0.05], 'Spine2');
  const rod = (x, y0, len, r) => { const pos = [], uv = [], idx = []; for (let k = 0; k < 2; k++) for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI * 2, R = r * (k ? 0.55 : 1); pos.push(x + Math.cos(a) * R - k * len * 0.06, y0 + k * len, zb + Math.sin(a) * R - k * len * 0.12); uv.push([0.2 + i * 0.05, 0.2 + k * 0.5]); } for (let i = 0; i < 5; i++) idx.push(i, i + 6, i + 1, i + 1, i + 6, i + 7); out.scout.push(part(pos, idx, uv, 'Spine2', 'plain', 1.2)); };
  rod(0.1, 1.42, 0.5, 0.0045); rod(-0.02, 1.42, 0.16, 0.009);
  plate(wrap({ a: P('LeftForeArm'), b: P('LeftHand'), face: V(1, 0.2, -0.2), half: 34, h: [0.075, 0.185], R: 0.2 }), 'LeftForeArm', { group: 'scout', us: [-1, -0.88, 0, 0.88, 1], vs: [0, 0.08, 0.92, 1], thick: 0.014, gap: 0.002, tile: 'plain' });
  return out;
}
