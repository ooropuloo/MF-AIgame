import * as THREE from 'three';
/** 無線電呼號，各關共用 */
export const HQ = '燈塔';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
/** 等待途中換檢查點會丟出 Cancelled，不需要處理的就用這個吞掉。 */
export const later = p => p.catch(() => {});
/** 等 s 秒後做一件事，不擋住腳本；換檢查點自動作廢。 */
export const after = (m, s, fn) => later(m.sleep(s).then(fn));
/** 每格呼叫 fn(dt, 經過秒數)，走到下一個檢查點或重來就停。 */
export const each = (m, fn) => { const M = m.g.mission, s = M.stage; let t0 = 0; later(m.until(t => { if (M.stage !== s) return true; fn(t - t0, t); t0 = t; return false; })); };
/** 插隊講一句：還沒講完的字幕清掉，打起來字幕才不會慢半拍。 */
export const cut = (m, text, s) => m.say(HQ, text, s, true);
/** 讓可動件照 pose(k, M) 擺姿勢（k 0→1）。重來時引擎的 resetGates 會放回原位。 */
export function animate(m, name, sec, pose) {
  const L = m.g.level, g = L.gates.get(name), M = new THREE.Matrix4(); if (!g || g.open) return Promise.resolve(); if (sec && m.late) sec = .01;
  g.open = true; g.k = 1; g.off ??= V(); L.unblock(g); for (const o of g.meshes) { const u = o.userData; u.home ??= o.position.clone(); u.home0 ??= u.box.clone(); u.ghost = true; o.updateMatrix(); u.rest = o.matrix.clone(); }
  return m.until(t => { pose(sec ? Math.min(1, t / sec) : t, M); for (const o of g.meshes) { const u = o.userData; o.matrix.multiplyMatrices(M, u.rest); o.updateMatrixWorld(true); u.box.copy(u.home0).applyMatrix4(M); } return sec && t >= sec; });
}
/** 繞著 p 點轉，再平移 d */
export const about = (M, R, p, d) => { M.copy(R); const q = V(...p).applyMatrix4(R); M.setPosition(p[0] - q.x + d[0], p[1] - q.y + d[1], p[2] - q.z + d[2]); };
/** 關上已經升起的門（引擎只有開門）。pow：越大越像重重落下 */
export function shut(m, n, sec, pow = 1) {
  const L = m.g.level, g = L.gates.get(n); if (!g?.open) return Promise.resolve(); if (m.late) sec = .01;
  return m.until(t => { const k = clamp(1 - t / sec, 0, 1); g.k = 1; L.moveGate(g, 1 - (1 - k) ** pow); return k <= 0; }).then(() => { g.open = false; g.k = 0; L.moveGate(g, 0); if (!g.cols.length) for (const c of g.defs || []) g.cols.push(L.phys.addStaticBox(c)); });
}
/** 告訴敵兵玩家現在在哪 */
export const tip = m => { const g = m.g; g.dir.last.copy(m.near(g.dir.last.x, g.dir.last.z).pos); for (const p of m.party) p.last?.copy(p.pos); };
/** 每一章都會用到的畫面（m.show／scene／flash 找得到的名字）；各章自己的寫在關卡的 show 裡 */
export const SHOW = {
  /** 開門，或給 { shut: 秒數, pow } 關門 */
  gate: (m, n, o) => o.shut ? shut(m, n, o.shut, o.pow) : m.g.openGate(n, m.late ? { ...o, sec: .01 } : o),
  pickup: (m, o) => m.g.addPickup(o),
  /** 掉下來砸人：敵兵的傷只在房主算，自己的各自算 */
  drop: (m, n, o) => m.late ? m.g.openGate(n, { dy: o.dy, sec: .01 }) : m.g.dropGate(n, m.own ? o : { ...o, dmg: 0 }),
  /** 換檢查點的出生位置 */
  spot: (m, i, at) => { m.g.def.stages[i].spawn = at; },
  /** 電腦隊友的手電筒（bodies.js 的 beam） */
  lamp: (m, id, on) => { const L = m.g.match?.lamps; if (on) L?.add(id); else L?.delete(id); if (!m.late) m.sound('flashlight', { pos: m.g.dir.byId?.get(id)?.eye(), gain: .6 }); },
  /** 震動；給 at 就隨距離減弱，r 是感覺得到的範圍 */
  shake: (m, k, at, r = 14) => { const p = m.g.player; p.shake(at ? k * clamp(1 - Math.hypot(p.pos.x - at[0], p.pos.z - at[1]) / r, 0, 1) : k); },
  /** 坡道多：上坡補償開著，離開這一段自動還原 */
  climb: m => { const p = m.g.player; p.climb = 1; m.g.mission.items.push({ off: () => { p.climb = 0; } }); },
  /** 還在 box＝[x0, z0, x1, z1] 外面的人帶到 at＝[x, z, 朝向]；單人用不到 */
  gather: (m, at, box) => m.g.match?.join(at, box),
};
/** 關門、換場之前等另一個人進到 box＝[x0, z0, x1, z1]，等不到就帶到 at */
export const regroup = async (m, at, box, sec = 10) => { if (!m.pair) return; await m.until(() => m.party.every(({ pos: p }) => p.x > box[0] && p.x < box[2] && p.z > box[1] && p.z < box[3]), sec); m.flash('gather', at, box); await m.sleep(.6); };
