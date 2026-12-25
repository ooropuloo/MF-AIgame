// 在主線引擎（view.html?foe=…）裡把敵兵擺到跟標竿同一格的位置與大小；由 side.mjs 載入
import * as THREE from 'three';
import { SETS } from './sets.js';
const FOCAL = 1236, W = 1206, H = 900, D = Math.PI / 180, V = (x, y, z) => new THREE.Vector3(x, y, z);
/** 標竿裁切格左上角（原圖像素）與站位：前兩格站門口，其餘站牆前；踉蹌三格離牆遠一點才不會退進牆裡，又不能太遠，否則鏡頭會站進光束。 */
export const CROP = { s_00: [640, 300], s_01: [560, 260], s_06: [560, 400], s_07: [540, 400], s_08: [520, 400], s_09: [500, 400], s_10: [590, 400] };
const DOOR = [-14.3, 1], WALL = [-16.6, 1.75], CLEAR = [-15.7, 2.0], cells = Object.fromEntries(SETS.ref.cells().map(c => [c.label, c]));
const t = foes[0], shoot0 = window.shoot; let cam = '', cfg = null;
E.onBefore = dt => { t.update(dt, cfg); const p = t.root.position; E.S.uNO.value = 2; E.S.uOcc.value[0].set(p.x, 0.12, p.z, 0.24); E.S.uOcc.value[1].set(p.x, 1.05, p.z, 0.3); };
window.shoot = () => shoot0(cam);
window.pose = k => {
  t.stg = null; const c = cells[k], { dens, px, look, stag } = c.ref, [x, z] = stag ? CLEAR : c.wall ? WALL : DOOR; t.root.position.set(x, 0, z); t.root.rotation.y = c.yaw; const f = V(0, 0, 1).applyAxisAngle(V(0, 1, 0), c.yaw), aim = V(x, 1.5, z).addScaledVector(f, 8);
  cfg = { vel: V(0, 0, 0), aim, aiming: 1, crouch: 0, alert: 1 }; const u = CROP[k][0] + px[0] - W / 2, v = CROP[k][1] + px[1] - H / 2; let e;
  for (let i = 0; i < 90; i++) {
    t.update(1 / 60, cfg); t.root.updateMatrixWorld(true); if (stag && i === 89 - Math.round(stag * 60)) t.play('stagger', V(-0.6, 0, -0.8));
    e = look === 'head' ? t.joint('head', V()).add(V(0, 0.12, 0)) : t.kit.meta.lens.reduce((s, l) => s.add(V(...l.c)), V(0, 0, 0)).multiplyScalar(0.5).applyMatrix4(t.eyes.matrix).applyMatrix4(t.root.matrixWorld);
    if (!c.yaw) aim.set(e.x - u / dens, 1.6, e.z + FOCAL / dens);
  }
  cam = [e.x - u / dens, e.y + v / dens, e.z + FOCAL / dens, 0, 0, 2 * Math.atan(H / 2 / FOCAL) / D].map(n => n.toFixed(4)).join();
};
