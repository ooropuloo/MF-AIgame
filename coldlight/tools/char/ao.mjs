import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const MAX = 0.12, N = 40;
/** 逐頂點遮蔽。limb 用來忽略「別的肢體」：綁定姿勢手臂貼著身體，動起來就分開了，不能烤進去。 */
function run({ occ, jobs }) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(occ.pos, 3)); g.setIndex(new THREE.BufferAttribute(occ.idx, 1)); const bvh = new MeshBVH(g, { indirect: true });
  const dirs = Array.from({ length: N }, (_, i) => { const u = (i + 0.5) / N, r = Math.sqrt(u), a = i * 2.39996; return new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)); }), ray = new THREE.Ray(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3();
  return jobs.map(({ pos, nor, limb }) => Uint8Array.from(limb, (L, i) => {
    n.fromArray(nor, i * 3).normalize(); q.setFromUnitVectors(Z, n); let vis = 0;
    for (const d of dirs) { ray.direction.copy(d).applyQuaternion(q); ray.origin.fromArray(pos, i * 3).addScaledVector(n, 0.0015); const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, MAX), T = h && occ.limb[h.faceIndex]; vis += !h || (T !== L && (L || T)) ? 1 : h.distance / MAX; }
    return Math.round(255 * Math.min(1, 0.12 + 0.98 * (vis / N) ** 1.25));
  }));
}
if (!isMainThread) parentPort.postMessage(run(workerData));

/** 切成幾段平行算；回傳與輸入同順序的 Uint8Array。 */
export async function bakeAO(occ, { pos, nor, limb }, parts) {
  const n = limb.length, step = Math.ceil(n / parts), out = await Promise.all(Array.from({ length: parts }, (_, k) => {
    const a = k * step, b = Math.min(n, a + step); if (a >= b) return new Uint8Array(0);
    return new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { occ, jobs: [{ pos: pos.slice(a * 3, b * 3), nor: nor.slice(a * 3, b * 3), limb: limb.slice(a, b) }] } }); w.once('message', m => { ok(m[0]); w.terminate(); }); w.once('error', no); });
  })), r = new Uint8Array(n); let o = 0; for (const x of out) { r.set(x, o); o += x.length; } return r;
}
