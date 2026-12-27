import * as THREE from 'three';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { readGLB, SRC, OUT, bodyRig, gripFrom, fitHand, pack, round, J, JOINTS, PARENT } from './rig.mjs';
import { TILES, mapUV, GAIN } from './atlas.mjs';
import { armorParts } from './armor.mjs';
import { bakeAO } from './ao.mjs';
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
MeshoptSimplifier.useExperimentalFeatures = true;
const t0 = performance.now(), log = (...a) => console.log(((performance.now() - t0) / 1000).toFixed(1) + 's', ...a);
const [body, m4, ak, optics] = await Promise.all([readGLB(SRC.body), gripFrom(SRC.m4, 0.5), gripFrom(SRC.ak, 0.495), readGLB(SRC.optics)]);
const rig = bodyRig(body), NJ = JOINTS.length;

// 群組：common 每個變體都有；其餘由變體挑選
const G = { common: 0, front: 1, side: 2, back: 3, armor: 4, scout: 5 };
const PART = {
  7: ['boots', 'common', 1050], 9: ['boots', 'common', 1050], 11: ['helmet', 'common', 3300], 13: ['face', 'common', 420], 15: ['eyes', 'common', 60], 25: ['mask', 'common', 850], 27: ['nvg', 'common', 1900],
  17: ['mags', 'side', 170], 21: ['mags', 'side', 170], 19: ['mags', 'front', 170], 23: ['mags', 'front', 170], 29: ['pouch', 'front', 480], 33: ['pouch', 'front', 480], 31: ['pouch', 'side', 480], 35: ['pouch', 'side', 480],
  37: ['uniform', 'common', 940, 1], 63: ['uniform', 'common', 992, 1], 75: ['uniform', 'common', 1900, 1], 71: ['gloves', 'common', 1000, 1], 73: ['gloves', 'common', 1000, 1],
  39: ['uniform', 'back', 24], 41: ['uniform', 'back', 284], 53: ['uniform', 'back', 238], 57: ['uniform', 'back', 300],
  43: ['uniform', 'common', 337], 45: ['uniform', 'common', 100], 47: ['uniform', 'common', 204], 49: ['uniform', 'common', 168], 51: ['uniform', 'common', 238], 55: ['uniform', 'common', 238], 59: ['uniform', 'common', 2300], 61: ['uniform', 'common', 148], 65: ['uniform', 'common', 102], 67: ['uniform', 'common', 102], 69: ['uniform', 'common', 66],
};
const fingers = { ...fitHand(rig, 'L', m4).fingers, ...fitHand(rig, 'R', m4).fingers };

/** 標竿的兩顆眼點隔得比這副夜視鏡開，把左右鏡筒各往外移，中間的橋架跟著拉寬。 */
const NVG_X = -0.0034, widen = x => { const d = x - NVG_X, t = Math.min(1, Math.abs(d) / 0.008); return x + Math.sign(d) * 0.017 * t * t * (3 - 2 * t); };
/** 展開成 {pos,nor,tan,uv,sw(NJ 權重),idx}；手指在這裡就烤成握槍姿勢，執行期只剩手骨。 */
function readPart(node, tileName) {
  const p = node.getMesh().listPrimitives()[0], A = n => p.getAttribute(n), P = A('POSITION'), N = A('NORMAL'), T = A('TANGENT'), U = A('TEXCOORD_0'), JA = A('JOINTS_0'), W = A('WEIGHTS_0'), I = p.getIndices().getArray(), tile = TILES[tileName];
  const n = P.getCount(), o = { pos: [], nor: [], tan: [], uv: [], sw: [], sp: [], idx: [] }, v = new THREE.Vector3(), nn = new THREE.Vector3(), tt = new THREE.Vector3(), a = new THREE.Vector3(), s = new THREE.Vector3(), e = [], j = [], w = [];
  const verts = [];
  for (let i = 0; i < n; i++) {
    P.getElement(i, e); v.fromArray(e).sub(rig.shift); N.getElement(i, e); nn.fromArray(e); if (T) T.getElement(i, e); else e.splice(0, 4, 1, 0, 0, 1); tt.set(e[0], e[1], e[2]); const h = e[3];
    JA.getElement(i, j); W.getElement(i, w); const sw = new Float32Array(NJ), np = new THREE.Vector3(), nN = new THREE.Vector3(), nT = new THREE.Vector3(); let sum = 0;
    for (let k = 0; k < 4; k++) {
      if (!w[k]) continue; const m = rig.map[j[k]], f = m.finger && fingers[m.finger]; sw[m.j] += w[k]; sum += w[k];
      if (f) { np.addScaledVector(a.copy(v).sub(f.rest).applyQuaternion(f.q).add(f.at), w[k]); nN.addScaledVector(s.copy(nn).applyQuaternion(f.q), w[k]); nT.addScaledVector(s.copy(tt).applyQuaternion(f.q), w[k]); }
      else { np.addScaledVector(v, w[k]); nN.addScaledVector(nn, w[k]); nT.addScaledVector(tt, w[k]); }
    }
    np.divideScalar(sum); for (let k = 0; k < NJ; k++) sw[k] /= sum; rig.stretch(np, sw);
    if (tileName === 'nvg') np.x = widen(np.x);
    U.getElement(i, e); verts.push({ p: np.toArray(), n: nN.normalize().toArray(), t: [...nT.normalize().toArray(), h], u: [e[0], e[1]], sw });
  }
  emit(o, verts, I, tile); return o;
}
/** 來源 uv 有些超出 0..1（重複貼圖），逐面移回同一格。 */
function emit(o, verts, I, tile) {
  const key = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const q = [verts[I[t]], verts[I[t + 1]], verts[I[t + 2]]], fu = Math.floor((q[0].u[0] + q[1].u[0] + q[2].u[0]) / 3), fv = Math.floor((q[0].u[1] + q[1].u[1] + q[2].u[1]) / 3);
    for (let c = 0; c < 3; c++) {
      const k = I[t + c] + '_' + fu + '_' + fv; let id = key.get(k);
      if (id === undefined) { id = o.pos.length / 3; key.set(k, id); const x = q[c]; o.pos.push(...x.p); o.nor.push(...x.n); o.tan.push(...x.t); o.uv.push(...mapUV(tile, x.u[0] - fu, x.u[1] - fv)); if (x.sw) { o.sw.push(x.sw); o.sp.push(tile.spec ?? 1); } }
      o.idx.push(id);
    }
  }
}
/** Phong 細分一級：邊中點投影到兩端切平面再取平均，四肢輪廓變圓。 */
function tessellate(o) {
  const n = o.pos.length / 3, K = i => [0, 1, 2].map(k => Math.round(o.pos[i * 3 + k] * 2e4)).join(), sm = new Map();
  for (let i = 0; i < n; i++) { const k = K(i), s = sm.get(k) ?? [0, 0, 0]; for (let c = 0; c < 3; c++) s[c] += o.nor[i * 3 + c]; sm.set(k, s); }
  const S = Array.from({ length: n }, (_, i) => { const s = sm.get(K(i)), l = Math.hypot(...s) || 1; return s.map(x => x / l); }), mid = new Map(), out = [];
  const m = (a, b) => {
    const k = a < b ? a * 1e6 + b : b * 1e6 + a; let id = mid.get(k); if (id !== undefined) return id;
    id = o.pos.length / 3; mid.set(k, id);
    const A = o.pos.slice(a * 3, a * 3 + 3), B = o.pos.slice(b * 3, b * 3 + 3), M = A.map((x, c) => (x + B[c]) / 2), da = M.reduce((s, x, c) => s + (x - A[c]) * S[a][c], 0), db = M.reduce((s, x, c) => s + (x - B[c]) * S[b][c], 0);
    o.pos.push(...M.map((x, c) => x - 0.75 * (da * S[a][c] + db * S[b][c]) / 2));
    const N = [0, 1, 2].map(c => o.nor[a * 3 + c] + o.nor[b * 3 + c]), l = Math.hypot(...N) || 1; o.nor.push(...N.map(x => x / l));
    const T = [0, 1, 2].map(c => o.tan[a * 4 + c] + o.tan[b * 4 + c]), lt = Math.hypot(...T) || 1; o.tan.push(...T.map(x => x / lt), o.tan[a * 4 + 3]);
    o.uv.push((o.uv[a * 2] + o.uv[b * 2]) / 2, (o.uv[a * 2 + 1] + o.uv[b * 2 + 1]) / 2); o.sw.push(Float32Array.from(o.sw[a], (x, c) => (x + o.sw[b][c]) / 2)); o.sp.push(o.sp[a]); return id;
  };
  for (let t = 0; t < o.idx.length; t += 3) { const [a, b, c] = o.idx.slice(t, t + 3), x = m(a, b), y = m(b, c), z = m(c, a); out.push(a, x, z, x, b, y, z, y, c, x, y, z); }
  o.idx = out; return o;
}
const smp = MeshoptSimplifier;
function simplify(o, idx, tris, err = 0.05, flags = ['Prune']) {
  if (idx.length / 3 <= tris) return Uint32Array.from(idx);
  const n = o.pos.length / 3, at = new Float32Array(n * 5); for (let i = 0; i < n; i++) { at.set(o.nor.slice ? o.nor.slice(i * 3, i * 3 + 3) : [], i * 5); at[i * 5 + 3] = o.uv[i * 2] * 4; at[i * 5 + 4] = o.uv[i * 2 + 1] * 4; }
  const I = Uint32Array.from(idx), P = Float32Array.from(o.pos);
  let [r] = smp.simplifyWithAttributes(I, P, 3, at, 5, [0.35, 0.35, 0.35, 0.6, 0.6], null, tris * 3, err, flags);
  if (r.length / 3 > tris * 1.15) [r] = smp.simplifyWithAttributes(I, P, 3, at, 5, [0.08, 0.08, 0.08, 0.1, 0.1], null, tris * 3, err * 4, [...flags, 'Permissive']);
  return r;
}
/** 槍由許多不相連的小零件組成，遠景版若開 Prune 會整把被剪光，改用叢集式減面保住輪廓。 */
const farGun = (o, tris) => {
  const idx = smp.simplifySloppy(Uint32Array.from(o.idx), Float32Array.from(o.pos), 3, null, tris * 3, 0.5)[0], id = new Map(), pos = []; const I = [...idx].map(i => { if (!id.has(i)) { id.set(i, pos.length / 3); pos.push(...o.pos.slice(i * 3, i * 3 + 3)); } return id.get(i); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(I); g.computeVertexNormals(); const n = pos.length / 3, uv = mapUV(TILES.plain, 0.5, 0.5);
  // 切線沒有意義（素色磚的法線是平的），但不能是零向量，所以給每個頂點一點點不同的 uv
  return { pos, nor: [...g.attributes.normal.array], tan: Array.from({ length: n }, () => [1, 0, 0, 1]).flat(), uv: Array.from({ length: n }, (_, i) => [uv[0] + pos[i * 3 + 2] * 0.01, uv[1] + pos[i * 3 + 1] * 0.01]).flat(), sw: [], sp: [], idx: I };
};
const cat = (list) => { const o = { pos: [], nor: [], tan: [], uv: [], sw: [], sp: [], idx: [] }; for (const p of list) { const b = o.pos.length / 3; for (const k of ['pos', 'nor', 'tan', 'uv', 'sw', 'sp']) for (const x of p[k]) o[k].push(x); for (const i of p.idx) o.idx.push(i + b); } return o; };

// ---------- 身體 ----------
const nodes = Object.fromEntries(body.getRoot().listNodes().filter(n => n.getSkin()).map(n => [+n.getName().split('_')[1], n]));
const full = [], groups = {};
/** 依連通塊把三角形分成兩堆；test 收到每塊的面數與範圍。 */
function split(o, test) {
  const n = o.pos.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map(), box = new Map(), a = [], b = [];
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(c => Math.round(o.pos[i * 3 + c] * 1e4)).join(); if (seen.has(k)) up[root(i)] = root(seen.get(k)); else seen.set(k, i); }
  for (let t = 0; t < o.idx.length; t += 3) { up[root(o.idx[t])] = root(o.idx[t + 1]); up[root(o.idx[t + 1])] = root(o.idx[t + 2]); }
  for (let i = 0; i < n; i++) { const r = root(i), q = box.get(r) ?? box.set(r, { n: 0, lo: [9, 9, 9], hi: [-9, -9, -9] }).get(r); for (let c = 0; c < 3; c++) { q.lo[c] = Math.min(q.lo[c], o.pos[i * 3 + c]); q.hi[c] = Math.max(q.hi[c], o.pos[i * 3 + c]); } }
  for (let t = 0; t < o.idx.length; t += 3) box.get(root(o.idx[t])).n++;
  for (let t = 0; t < o.idx.length; t += 3) (test(box.get(root(o.idx[t]))) ? a : b).push(o.idx[t], o.idx[t + 1], o.idx[t + 2]); return [a, b];
}
/** 背心零件裡混了後腰包的垂帶；沒有後腰包的變體會看到帶子懸空，所以分到 back。 */
const loose = ({ lo, hi }) => hi[2] < -0.17 || (hi[2] < -0.12 && Math.max(lo[0], -hi[0]) > 0.17);
for (const [id, [tile, grp, budget, tess]] of Object.entries(PART)) {
  const o = readPart(nodes[id], tile), body0 = { ...o, grp, idx: [...o.idx] }; full.push(body0); if (tess) tessellate(o);
  if (id === '59') { const [b, a] = split(o, loose); o.idx = a; body0.idx = [...a]; full.push({ ...body0, grp: 'back', idx: [...b] }); (groups.back ??= []).push({ ...o, idx: b }); log('straps', b.length / 3); }
  // 盔殼決定頭的輪廓，保留原面數，只減導軌、耳機這些小零件
  if (id === '11') { const [shell, rest] = split(o, q => q.n > 1000); o.idx = [...shell, ...simplify(o, rest, budget - shell.length / 3)]; }
  o.idx = [...simplify(o, o.idx, budget)]; o.tile = tile; (groups[grp] ??= []).push(o);
}
const hr = new THREE.Ray();
const probe = list => { const o = cat(list), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setIndex(o.idx); const b = new MeshBVH(g, { indirect: true }); return (o, d) => { hr.origin.copy(o); hr.direction.copy(d); return b.raycastFirst(hr, THREE.DoubleSide)?.distance ?? null; }; };
// 狙擊手沒有後腰包與背帶，背負裝備要貼著背心本體量
const extra = armorParts(rig, TILES, mapUV, probe(full), probe(full.filter(o => o.grp === 'common'))); for (const [grp, list] of Object.entries(extra)) for (const o of list) (groups[grp] ??= []).push(o);
log('parts', Object.entries(groups).map(([k, l]) => k + ' ' + l.reduce((s, o) => s + o.idx.length / 3, 0)).join(', '));
const merged = Object.fromEntries(Object.entries(groups).map(([k, l]) => [k, cat(l)])), lods = {};
/** 重裝多了護甲，袋子又大多被護甲蓋住，近景改用減半版，總面數才壓得在 2.2 萬內。 */
const HALF = ['front', 'side', 'back'];
/** 遠景版逐零件減面：整體一起減時，誤差小的零件會先被剪光，頭盔會塌、背包會消失。沒列到的零件用預設比例。 */
const FAR = { helmet: 0.13, nvg: 0.1, face: 0, eyes: 0, mask: 0.13, boots: 0.085, gloves: 0.07 };
for (const [k, o] of Object.entries(merged)) {
  let base = 0; const far = []; for (const p of groups[k]) { const n = p.idx.length / 3, r = FAR[p.tile] ?? (n > 900 ? 0.15 : 0.2); if (r) for (const i of simplify(p, p.idx, Math.max(8, Math.round(n * r)), 0.2, [])) far.push(i + base); base += p.pos.length / 3; }
  const n0 = o.idx.length / 3; if (HALF.includes(k)) lods[k + '½'] = [simplify(o, o.idx, Math.round(n0 / 2), 0.02, ['Prune'])];
  lods[k] = [Uint32Array.from(o.idx), simplify(o, o.idx, Math.round(o.idx.length / 3 * (k === 'scout' || k === 'armor' ? 0.6 : 0.36)), 0.03, k === 'scout' || k === 'armor' ? [] : ['Prune']), Uint32Array.from(far)];
}
log('lods', Object.entries(lods).map(([k, l]) => k + ' ' + l.map(i => i.length / 3).join('/')).join(', '));

// ---------- 逐頂點遮蔽 ----------
// 護甲只存在於重裝，不能把陰影烤到其他變體的衣服上，所以各群組用各自的遮蔽物
const limbOf = sw => { let b = 0; for (let k = 1; k < NJ; k++) if (sw[k] > sw[b]) b = k; return b >= J.LeftArm && b <= J.LeftHand ? 1 : b >= J.RightArm && b <= J.RightHand ? 2 : b >= J.LeftUpLeg && b <= J.LeftToeBase ? 3 : b >= J.RightUpLeg ? 4 : 0; };
const occluder = list => { const o = cat(list), idx = Uint32Array.from(o.idx); return { pos: Float32Array.from(o.pos), idx, limb: Uint8Array.from({ length: idx.length / 3 }, (_, t) => limbOf(o.sw[idx[t * 3]])) }; }, aos = {};
const sets = { base: [occluder(full), ['common', 'front', 'side', 'back'], 4], armor: [occluder([...full, ...extra.armor]), ['armor'], 1], scout: [occluder([...full, ...extra.scout]), ['scout'], 1] };
await Promise.all(Object.values(sets).map(async ([occ, names, parts]) => {
  const list = names.filter(k => merged[k]), all = cat(list.map(k => merged[k])), r = await bakeAO(occ, { pos: Float32Array.from(all.pos), nor: Float32Array.from(all.nor), limb: Uint8Array.from(all.sw, limbOf) }, parts); let o = 0;
  for (const k of list) { const n = merged[k].pos.length / 3; aos[k] = r.subarray(o, o + n); o += n; }
})); log('ao');

// ---------- 輸出身體 ----------
const s8 = (a, w) => Int8Array.from(a, x => Math.max(-127, Math.min(127, Math.round(x * 127))));
const VARIANTS = { rifle: ['common', 'front', 'side', 'back'], rusher: ['common', 'front'], heavy: ['common', 'front', 'side', 'back', 'armor'], sniper: ['common', 'side', 'scout'] };
const base = {}; let nv = 0; const all = { pos: [], nor: [], tan: [], uv: [], ao: [], ji: [], jw: [] };
for (const [k, o] of Object.entries(merged)) {
  base[k] = nv; const n = o.pos.length / 3; nv += n;
  for (let i = 0; i < n; i++) {
    all.pos.push(o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2]); all.nor.push(o.nor[i * 3], o.nor[i * 3 + 1], o.nor[i * 3 + 2], 0); all.tan.push(...[0, 1, 2, 3].map(c => o.tan[i * 4 + c])); all.uv.push(o.uv[i * 2], o.uv[i * 2 + 1]); const a = aos[k][i]; all.ao.push(a, a, a, Math.round(o.sp[i] * 255));
    const top = [...o.sw[i]].map((w, j) => [w, j]).sort((x, y) => y[0] - x[0]).slice(0, 4), s = top.reduce((x, y) => x + y[0], 0); let q = top.map(x => Math.round(x[0] / s * 255)); q[0] += 255 - q.reduce((x, y) => x + y, 0); all.ji.push(...top.map(x => x[1])); all.jw.push(...q);
  }
}
// 只留有用到的頂點，並依使用順序重排，GPU 頂點快取較好
const remapAll = (lists, count) => { const map = new Int32Array(count).fill(-1); let n = 0; for (const l of lists) for (const i of l) if (map[i] < 0) map[i] = n++; return [map, n]; };
const bodyIdx = {}, seq = [];
for (const [k, l] of Object.entries(lods)) { bodyIdx[k] = l.map(a => { const x = Uint32Array.from(a, i => i + base[k.replace('½', '')]); seq.push(x); return x; }); }
const [bm, bn] = remapAll(seq, nv), take = (a, w, T, f = x => x) => { const o = new T(bn * w); for (let i = 0; i < nv; i++) if (bm[i] >= 0) for (let c = 0; c < w; c++) o[bm[i] * w + c] = f(a[i * w + c]); return o; };
const A = { pos: take(all.pos, 3, Float32Array), nor: s8(take(all.nor, 4, Float32Array)), tan: s8(take(all.tan, 4, Float32Array)), uv: take(all.uv, 2, Uint16Array, x => Math.round(Math.min(1, Math.max(0, x)) * 65535)), ao: take(all.ao, 4, Uint8Array), ji: take(all.ji, 4, Uint8Array), jw: take(all.jw, 4, Uint8Array) };
const ranges = {}, bi = [];
for (const [v, gs] of Object.entries(VARIANTS)) ranges[v] = [0, 1, 2].map(l => { const start = bi.length; for (const g of gs) { const half = v === 'heavy' && !l && bodyIdx[g + '½']; for (const i of (half || bodyIdx[g])[l]) bi.push(bm[i]); } return [start, bi.length - start]; });
A.idx = bn < 65536 ? Uint16Array.from(bi) : Uint32Array.from(bi);
log('body', bn, 'verts', JSON.stringify(Object.fromEntries(Object.entries(ranges).map(([k, r]) => [k, r.map(x => x[1] / 3)]))));

// ---------- 槍 ----------
function gunPart(doc, name, tile, m) {
  const n = doc.getRoot().listNodes().find(x => x.getName() === name), p = n.getMesh().listPrimitives()[0], M = new THREE.Matrix4().fromArray(n.getWorldMatrix()).premultiply(m), NM = new THREE.Matrix3().getNormalMatrix(M), P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), v = new THREE.Vector3(), e = [], verts = [];
  for (let i = 0; i < P.getCount(); i++) { P.getElement(i, e); const a = v.fromArray(e).applyMatrix4(M).toArray(); N.getElement(i, e); const b = v.fromArray(e).applyMatrix3(NM).normalize().toArray(); U.getElement(i, e); verts.push({ p: a, n: b, t: [1, 0, 0, 1], u: [e[0], e[1]] }); }
  const o = { pos: [], nor: [], tan: [], uv: [], sw: [], sp: [], idx: [] }; emit(o, verts, p.getIndices().getArray(), TILES[tile]); return o;
}
function lathe(profile, seg, z, tileName, at = [0, 0, 0], axis = 'z') {
  const o = { pos: [], nor: [], tan: [], uv: [], sw: [], sp: [], idx: [] }, tile = TILES[tileName];
  for (let i = 0; i < profile.length - 1; i++) {
    const [z0, r0] = profile[i], [z1, r1] = profile[i + 1], l = Math.hypot(z1 - z0, r1 - r0) || 1, nr = (z1 - z0) / l, nz = -(r1 - r0) / l, b = o.pos.length / 3;
    for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); for (const [zz, r] of [[z0, r0], [z1, r1]]) { const P = [c * r, d * r, -zz], N = [c * nr, d * nr, -nz]; const R = axis === 'z' ? x => x : x => [x[2], x[1], -x[0]]; o.pos.push(...R(P).map((x, k) => x + at[k])); o.nor.push(...R(N)); o.tan.push(1, 0, 0, 1); o.uv.push(...mapUV(tile, 0.1 + 0.8 * s / seg, 0.1 + 0.8 * zz % 1)); } }
    for (let s = 0; s < seg; s++) { const q = b + s * 2; if (r0 > 1e-6) o.idx.push(q, q + 1, q + 2); if (r1 > 1e-6) o.idx.push(q + 1, q + 3, q + 2); }
  }
  return o;
}
const S = s => new THREE.Matrix4().makeScale(s, s, s), at = (x, y, z, s) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(S(s));
const [M4mag, ...M4] = ['MagazineGeometry', 'Body', 'ChargingHandleGeometry', 'RearIronSightGeometry'].map(n => gunPart(m4.doc, n, 'm4', S(0.5)));
const AK = [['WeaponBodyGeometry', 'akBody'], ['ReceiverGeometry', 'akRecv'], ['BoltHardwareGeometry', 'akBolt'], ['ChargingHandleGeometry', 'akBolt'], ['FrontIronGeometry', 'akBody'], ['RearIronGeometry', 'akBody'], ['FurnitureGeometry', 'akWood'], ['StockWoodGeometry', 'akWood'], ['StockButtpadGeometry', 'plain'], ['MagazineGeometry', 'akMag']].map(([n, t]) => gunPart(ak.doc, n, t, S(0.495)));
// 角色手臂短，AK 原廠托太長會讓左手搆不到護木，托桿縮短成短托
for (const o of AK) for (let i = 2; i < o.pos.length; i += 3) if (o.pos[i] > -0.1) o.pos[i] = -0.1 + (o.pos[i] + 0.1) * 0.62;
const micro = gunPart(optics, 'MicroGeometry', 'micro', at(0, 0, 0, 0.42)), scope = gunPart(optics, 'SniperGeometry', 'scope', at(-0.001, 0.139, 0.005, 0.33));
const can = lathe([[0.4, 0], [0.4, 0.0185], [0.404, 0.0205], [0.59, 0.0205], [0.594, 0.0185], [0.594, 0.006], [0.58, 0.006]], 16, 0, 'plain', [0, 0.055, 0]);
const drum = lathe([[-0.03, 0], [-0.03, 0.058], [-0.026, 0.064], [0.026, 0.064], [0.03, 0.058], [0.03, 0]], 22, 0, 'plain', [0, -0.118, -0.262], 'x');
const lmgBarrel = lathe([[0.62, 0.0125], [0.86, 0.0115], [0.862, 0.016], [0.92, 0.016], [0.922, 0.007], [0.9, 0.007]], 12, 0, 'plain', [0, 0.0035, 0]);
/** 把瞄具底面放到導軌頂面上。 */
const railTop = Math.max(...Array.from({ length: M4[0].pos.length / 3 }, (_, i) => (Math.abs(M4[0].pos[i * 3 + 2] - 0.02) < 0.05 ? M4[0].pos[i * 3 + 1] : -1)));
for (const [o, sink] of [[micro, 0.004], [scope, 0.004]]) { let lo = 9; for (let i = 1; i < o.pos.length; i += 3) lo = Math.min(lo, o.pos[i]); for (let i = 1; i < o.pos.length; i += 3) o.pos[i] += railTop - sink - lo; }
log('rail', railTop.toFixed(4));
const GUNS = {
  m4: { parts: [[M4, 2500], [[micro], 380]], mag: [[M4mag], 170], muzzle: [0, 0.055, -0.425], butt: [0, 0.03, 0.405], slide: 0.02, bore: [0, 0.055], sight: 0.128, grip: m4 },
  ak: { parts: [[AK.slice(0, 9), 2800]], mag: [[AK[9]], 200], muzzle: [0, 0.0035, -0.706], butt: [0, -0.055, 0.062], slide: 0.035, bore: [0, 0.0035], sight: 0.055, grip: ak },
  lmg: { parts: [[AK.slice(0, 9), 2700], [[lmgBarrel], 130]], mag: [[drum], 200], muzzle: [0, 0.0035, -0.922], butt: [0, -0.055, 0.062], slide: 0.035, bore: [0, 0.0035], sight: 0.055, grip: ak },
  sniper: { parts: [[M4, 2300], [[scope], 900], [[can], 130]], mag: [[M4mag], 170], muzzle: [0, 0.055, -0.594], butt: [0, 0.03, 0.405], slide: 0.02, bore: [0, 0.055], sight: 0.139, grip: m4 },
};
const ga = { pos: [], nor: [], tan: [], uv: [], col: [] }, gi = [], guns = {};
for (const [k, g] of Object.entries(GUNS)) {
  const lean = ([l, b]) => { const o = cat(l); o.idx = [...simplify(o, o.idx, b, 0.04)]; return o; }, gunO = cat(g.parts.map(lean)), magO = lean(g.mag), list = [gunO, magO, farGun(gunO, 270), farGun(magO, 24)], o = cat(list), off = list.map((_, i) => list.slice(0, i).reduce((s, p) => s + p.pos.length / 3, 0)), S3 = (a, k) => Array.from(a, i => i + off[k]), M3 = [S3(magO.idx, 1), S3(simplify(magO, magO.idx, 60, 0.1), 1), S3(list[3].idx, 3)];
  const L = [S3(gunO.idx, 0), S3(simplify(gunO, gunO.idx, 890, 0.08), 0), S3(list[2].idx, 2)].map((a, i) => [...a, ...M3[i]]), [m, n] = remapAll(L, o.pos.length / 3), geo = new THREE.BufferGeometry();
  const T = (a, w) => { const r = new Float32Array(n * w); for (let i = 0; i < m.length; i++) if (m[i] >= 0) for (let c = 0; c < w; c++) r[m[i] * w + c] = a[i * w + c]; return r; };
  geo.setAttribute('position', new THREE.BufferAttribute(T(o.pos, 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(T(o.nor, 3), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(T(o.uv, 2), 2)); geo.setIndex([...L[0], ...L[2]].map(i => m[i])); geo.computeTangents();
  // uv 退化的面算不出切線，留著零向量會讓著色器正規化出 NaN（整片發白）
  { const t = geo.attributes.tangent.array, N = geo.attributes.normal.array; for (let i = 0; i < n; i++) if (Math.hypot(t[i * 4], t[i * 4 + 1], t[i * 4 + 2]) < 0.5) { const v = new THREE.Vector3(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]), u = Math.abs(v.y) < 0.8 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); u.cross(v).normalize(); t.set([u.x, u.y, u.z, 1], i * 4); } }
  const b = ga.pos.length / 3; ga.pos.push(...geo.attributes.position.array); for (let i = 0; i < n; i++) { ga.nor.push(...geo.attributes.normal.array.subarray(i * 3, i * 3 + 3), 0); ga.tan.push(...geo.attributes.tangent.array.subarray(i * 4, i * 4 + 4)); } ga.uv.push(...geo.attributes.uv.array);
  // 遠景版是素色面，沒有貼圖的暗縫可看，壓低明暗與高光才會跟近景版一樣黑
  { const far = i => i >= off[2]; const c = new Uint8Array(n * 4); for (let i = 0; i < m.length; i++) if (m[i] >= 0) c.set(far(i) ? [120, 120, 120, 90] : [255, 255, 255, 255], m[i] * 4); ga.col.push(...c); }
  const lod = L.map((a, i) => { const s = gi.length; for (const x of a) gi.push(m[x] + b); return [s, a.length, M3[i].length]; }), H = side => { const h = fitHand(rig, side, g.grip); if (side === 'L') h.pos.z += g.slide; return { p: round(h.pos.toArray()), q: round(h.q.toArray()) }; };
  guns[k] = { lod, muzzle: g.muzzle, butt: g.butt, bore: g.bore, sight: g.sight, R: H('R'), L: H('L') };
}
const u16 = a => Uint16Array.from(a, x => Math.round(Math.min(1, Math.max(0, x)) * 65535));
log('guns', JSON.stringify(Object.fromEntries(Object.entries(guns).map(([k, g]) => [k, g.lod.map(x => x[1] / 3)]))), ga.pos.length / 3, 'verts');

// ---------- 夜視鏡鏡片中心：取鏡筒最前端兩圈頂點 ----------
const nv0 = readPart(nodes[27], 'nvg'), tip = [[], []]; let zmax = -9; for (let i = 0; i < nv0.pos.length; i += 3) if (nv0.pos[i + 1] < 1.745) zmax = Math.max(zmax, nv0.pos[i + 2]);
for (let i = 0; i < nv0.pos.length; i += 3) if (nv0.pos[i + 1] < 1.745 && nv0.pos[i + 2] > zmax - 0.012) tip[nv0.pos[i] > -0.002 ? 0 : 1].push(nv0.pos.slice(i, i + 3));
const lens = tip.map(l => { const c = [0, 1, 2].map(k => (Math.min(...l.map(p => p[k])) + Math.max(...l.map(p => p[k]))) / 2); return { c: round(c, 4), r: +((Math.max(...l.map(p => p[0])) - Math.min(...l.map(p => p[0]))) / 2).toFixed(4) }; });
/** 手掌的綁定方向：手腕→中指根，以及掌心朝向。執行期靠它把手擺成指定手勢。 */
const palm = Object.fromEntries([['L', 'Left', -1], ['R', 'Right', 1]].map(([k, n, s]) => { const p = x => rig.pos[`${n}Hand${x}`], d = p('Middle1').clone().sub(rig.pos[n + 'Hand']).normalize(), N = d.clone().cross(p('Pinky1').clone().sub(p('Index1'))).multiplyScalar(s).normalize(); return [k, { d: round(d.toArray()), n: round(N.toArray()) }]; }));
log('palm', JSON.stringify(palm));
const bytes = pack(`${OUT}/trooper.bin`, { v: 1, gain: GAIN, joints: JOINTS, parent: PARENT, rest: rig.rest.map(p => round(p.toArray())), ranges, guns, lens, palm }, { ...A, gpos: Float32Array.from(ga.pos), gnor: s8(ga.nor), gtan: s8(ga.tan), guv: u16(ga.uv), gcol: Uint8Array.from(ga.col), gidx: ga.pos.length / 3 < 65536 ? Uint16Array.from(gi) : Uint32Array.from(gi) });
log('trooper.bin', (bytes / 1024 | 0) + 'KB', 'lens', JSON.stringify(lens));
