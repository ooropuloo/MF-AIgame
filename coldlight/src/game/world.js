import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PROP = { bed: 'metal', gurney: 'metal', stretcher: 'metal', wheelchair: 'metal', radiator: 'metal', sink: 'tile', toilet: 'tile', locker: 'metal', filing: 'metal', optable: 'metal', powerbox: 'metal', trolley: 'metal', desk: 'metal', cabinet: 'wood', wardrobe: 'wood', chair: 'wood', schoolchair: 'metal', shelf: 'metal', medbox: 'metal', crate: 'wood', carton: 'cloth', barrel: 'metal' };
const FLAT = new Set(['locker', 'filing', 'desk', 'cabinet', 'wardrobe', 'crate', 'barrel', 'carton', 'powerbox', 'optable']);   // 夠大塊、貼得住彈孔的道具
const MAT = { wall: 'plaster', walltile: 'tile', ceil: 'plaster', floor_tile: 'concrete', floor_conc: 'concrete', woodpaint: 'wood', metalpaint: 'metal', metal: 'metal', concrete: 'concrete', brickloose: 'brick', brickjag: 'brick', tube: 'glass', tube_on: 'glass', exit: 'glass', glass: 'glass', ground: 'dirt', water: 'water' };

/** 子彈打的是看得見的三角形，不是碰撞盒，所以彈孔不會浮在床架的空隙裡。BVH 第一次被瞄到才建。 */
export class World {
  constructor(level, phys) {
    this.level = level; this.phys = phys; this.ray = new phys.RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }); this.r = new THREE.Ray(); this.box = V(); this.inv = V(); this.list = level.meshes.filter(o => !['paper', 'plasterloose'].includes(o.userData.mat));
    for (const o of this.list) { const m = o.userData.mat, p = m.startsWith('p_') ? m.slice(2) : null, M = level.meta; o.userData.surf = p ? PROP[p] || M.surf?.[p] || 'metal' : MAT[m] || M.matSurf?.[m] || (m.startsWith('emi_') ? 'glass' : 'concrete'); o.userData.decal = p ? FLAT.has(p) || !!M.flat?.includes(p) : !['brickloose', 'tube', 'tube_on'].includes(m); }
  }
  prepare(budget = 1e9) { const t = performance.now(); for (const o of this.list) { if (!o.userData.bvh) { o.userData.bvh = new MeshBVH(o.geometry, { maxLeafTris: 12 }); if (performance.now() - t > budget) return false; } } return true; }
  /** 回傳最近的實心命中；沿途穿過的玻璃放在 glass 陣列。 */
  bullet(o, d, max = 90) {
    let best = max, hit = null; const glass = [], r = this.r;
    for (const m of this.list) {
      const u = m.userData, b = u.box; if (u.ghost) continue; r.origin.copy(o); r.direction.copy(d); if (!b.containsPoint(o)) { if (!r.intersectBox(b, this.box) || this.box.distanceTo(o) > best) continue; }
      u.bvh ??= new MeshBVH(m.geometry, { maxLeafTris: 12 }); r.origin.sub(m.position).divide(m.scale); r.direction.divide(m.scale); const l = r.direction.length(); r.direction.multiplyScalar(1 / l); const h = u.bvh.raycastFirst(r, u.mat === 'glass' || m.material.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.FrontSide); if (!h) continue;
      const p = h.point.multiply(m.scale).add(m.position), t = p.distanceTo(o); if (t >= best && u.mat !== 'glass') continue; const n = h.face.normal.divide(m.scale).normalize(); if (n.dot(d) > 0) n.negate(); let s = u.surf; if (s === 'tile' && u.mat === 'walltile' && p.y > 1.8) s = 'plaster';
      const e = { dist: t, point: p, normal: n, surf: s, decal: u.decal, mesh: m }; if (u.mat === 'glass') { if (t < best) glass.push(e); } else { best = t; hit = e; }
    }
    const t = this.level.trees?.raycast(o, d, best); if (t) { best = t.dist; hit = t; } return { hit, glass: glass.filter(g => g.dist < best) };
  }
  /** 看得見的地面高度。碰撞地形在活動範圍外會抬高當隱形牆，戰車從林子裡開出來時要用這個。 */
  ground(x, z) {
    const r = this.r, H = this.hg ??= new Map(), at = (i, l) => {
      const q = i * 8192 + l; let h = H.get(q); if (h !== undefined) return h; h = -1e9;
      for (const m of this.soil ??= this.list.filter(o => o.userData.mat === 'ground')) { r.origin.set(i / 2, 9, l / 2).sub(m.position).divide(m.scale); r.direction.set(0, -1, 0); const t = (m.userData.bvh ??= new MeshBVH(m.geometry, { maxLeafTris: 12 })).raycastFirst(r, THREE.DoubleSide); if (t) h = Math.max(h, t.point.y * m.scale.y + m.position.y); }
      if (h < -1e8) h = 0; H.set(q, h); return h;
    };
    const u = Math.floor(x * 2), v = Math.floor(z * 2), a = x * 2 - u, b = z * 2 - v; return (at(u, v) * (1 - a) + at(u + 1, v) * a) * (1 - b) + (at(u, v + 1) * (1 - a) + at(u + 1, v + 1) * a) * b;
  }
  /** 視線與腳步用碰撞盒就夠，比三角形便宜很多；預設看得穿玻璃。 */
  cast(o, d, max, skipGlass = true) {
    const y = this.ray; y.origin.x = o.x; y.origin.y = o.y; y.origin.z = o.z; y.dir.x = d.x; y.dir.y = d.y; y.dir.z = d.z; const S = this.phys.surfaceOf; const h = this.phys.world.castRay(y, max, true, undefined, this.phys.GROUP.PLAYER, undefined, undefined, skipGlass ? c => { const s = S.get(c.handle); return s !== 'glass' && s !== 'clear'; } : undefined); return h ? { dist: h.timeOfImpact ?? h.toi, surf: S.get(h.collider.handle) || 'concrete' } : null;
  }
  sees(a, b, slack = .05) { const d = this.dv ??= V(); d.subVectors(b, a); const L = d.length(); if (L < .05) return true; d.multiplyScalar(1 / L); return !this.cast(a, d, L - slack); }
}
