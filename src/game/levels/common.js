import * as THREE from 'three';
/** 無線電呼號，各關共用 */
export const HQ = '燈塔';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** 等待途中換檢查點會丟出 Cancelled，不需要處理的就用這個吞掉。 */
export const later = p => p.catch(() => {});
/** 等 s 秒後做一件事，不擋住腳本；換檢查點自動作廢。 */
export const after = (m, s, fn) => later(m.sleep(s).then(fn));
/** 每格呼叫 fn(dt, 經過秒數)，走到下一個檢查點或重來就停。 */
export const each = (m, fn) => { const M = m.g.mission, s = M.stage; let t0 = 0; later(m.until(t => { if (M.stage !== s) return true; fn(t - t0, t); t0 = t; return false; })); };
/** 插隊講一句：還沒講完的字幕清掉，打起來字幕才不會慢半拍。 */
export const cut = (m, text, s) => { const h = m.g.hud; h.q.length = 0; if (h.cur) h.cur.s = Math.min(h.cur.s, .05); m.say(HQ, text, s); };
/** 讓可動件照 pose(k, M) 擺姿勢（k 0→1）。重來時引擎的 resetGates 會放回原位。 */
export function animate(m, name, sec, pose) {
  const L = m.g.level, g = L.gates.get(name), M = new THREE.Matrix4(); if (!g || g.open) return Promise.resolve();
  g.open = true; g.k = 1; g.off ??= V(); L.unblock(g); for (const o of g.meshes) { const u = o.userData; u.home ??= o.position.clone(); u.home0 ??= u.box.clone(); u.ghost = true; o.updateMatrix(); u.rest = o.matrix.clone(); }
  return m.until(t => { pose(sec ? Math.min(1, t / sec) : t, M); for (const o of g.meshes) { const u = o.userData; o.matrix.multiplyMatrices(M, u.rest); o.updateMatrixWorld(true); u.box.copy(u.home0).applyMatrix4(M); } return sec && t >= sec; });
}
/** 繞著 p 點轉，再平移 d */
export const about = (M, R, p, d) => { M.copy(R); const q = V(...p).applyMatrix4(R); M.setPosition(p[0] - q.x + d[0], p[1] - q.y + d[1], p[2] - q.z + d[2]); };
