// 多人地圖的點位與平衡檢查：node tools/test/mpmap.mjs m1 [--as=m0] [--spots]
// 視線用實際看得到的三角形算（玻璃、紙張不算），走路用遊戲的導航格，站不站得直用碰撞盒對膠囊。
import fs from 'node:fs'; import zlib from 'node:zlib'; import * as THREE from 'three'; import { MeshBVH } from 'three-mesh-bvh'; import { Nav } from '../../src/game/nav.js';
const id = 'm1', as = process.argv.find(a => a.startsWith('--as='))?.slice(5) || id, dir = new URL(`../../public/assets/levels/${as}/`, import.meta.url);
const M = JSON.parse(fs.readFileSync(new URL('level.json', dir), 'utf8')), L = (await import(`../../src/game/levels/${id}.js`)).default, N = new Nav(M); let bad = 0;
const say = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ✓' : '  ✗', ...a); }, f1 = v => v.toFixed(1), pct = v => (v * 100).toFixed(0) + '%';
// ---- 可見三角形
const raw = zlib.gunzipSync(fs.readFileSync(new URL('geo.bin.gz', dir))), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), pos = [], idx = []; let nv = 0;
for (const g of M.geo) {
  if (['glass', 'paper', 'tube', 'tube_on', 'plasterloose'].includes(g.mat)) continue; const q = new Uint16Array(buf, g.p, g.nv * 4), I = g.i32 ? new Uint32Array(buf, g.i, g.ni) : new Uint16Array(buf, g.i, g.ni), b = g.box;
  for (let k = 0; k < g.nv; k++) for (let a = 0; a < 3; a++) pos.push(b[a] + q[k * 4 + a] / 65535 * (b[a + 3] - b[a])); for (const i of I) idx.push(i + nv); nv += g.nv;
}
const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); G.setIndex(idx); const bvh = new MeshBVH(G), ray = new THREE.Ray();
const sees = (a, b) => { ray.origin.set(...a); ray.direction.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const d = ray.direction.length(); ray.direction.divideScalar(d); const h = bvh.raycastFirst(ray, THREE.DoubleSide); return !h || h.distance > d - .02; };
const cast = (x, z, yaw, y = 1.6) => { ray.origin.set(x, (N.height(x, z) || 0) + y, z); ray.direction.set(-Math.sin(yaw * Math.PI / 180), 0, -Math.cos(yaw * Math.PI / 180)); const h = bvh.raycastFirst(ray, THREE.DoubleSide); return h ? h.distance : 99; };
for (const i of process.argv.slice(2).map(Number)) { const [x, z, y0] = L.spawns[i - 1]; const row = [];
  for (let a = -180; a < 180; a += 10) { let near = 99, sum = 0; for (let d = -25; d <= 25; d += 5) { const q = Math.min(cast(x, z, a + d), cast(x, z, a + d, 1.1)); near = Math.min(near, q); sum += Math.min(q, 9); } row.push([a, +near.toFixed(1), +(sum / 11).toFixed(1), +cast(x, z, a).toFixed(1), +cast(x, z, a + 180).toFixed(1)]); }
  row.sort((p, q) => (Math.min(q[1], 2) + q[2]) - (Math.min(p[1], 2) + p[2])); console.log(`重生點 ${i} (${x},${z}) 目前 ${y0}｜角度 [五十度內最近, 平均, 正前, 背後]`, row.slice(0, 7).map(r => `${r[0]}:[${r.slice(1)}]`).join('  ')); }
