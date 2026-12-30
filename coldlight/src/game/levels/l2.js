import * as THREE from 'three';
import { HQ, tip, regroup } from './common.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), any = a => a[Math.random() * a.length | 0], clamp = THREE.MathUtils.clamp;
const GY = 2.6, SWITCH = [3.4, 1.42, 11.9], CALL = [10.62, GY + 1.36, -15.28], HOOK = [0, 9, 3.6], DROP = 5.05;
/** 中繼器：at 本體、tip 天線頂的綠燈、back 拔掉之後檢查點的出生位置 */
const RELAY = {
  r1: { at: [-13.08, 1.05, -2.45], tip: [-13.0, 2.79, -1.35], back: [-14.6, -1.0, 200] },
  r2: { at: [15.62, 1.25, 1.35], tip: [15.75, 2.99, 2.35], back: [14.2, .4, 60] },
  r3: { at: [-8.12, GY + 1.4, -15.02], tip: [-6.75, GY + 3.49, -15.35], back: [-8.5, -13.1, 180] },
};
/** 狙擊位：上排在迴廊欄杆後面，背後是亮窗；下排在大廳南側，隔著櫃台往上打 */
const HIGH = [[-10.2, -5.2], [-7.3, -5.0], [-2.9, -4.9], [2.9, -4.9], [7.3, -5.0], [10.2, -5.2]], LOW = [[3.4, 9.6], [-1.8, 10.25], [7.9, 9.4], [-7.2, 9.6]];
const EMI = { relay: [.12, 7, 2.4], go: [.10, 3.4, .5], stop: [4.6, .24, .06], amber: [7.5, 3.1, .25], off: [.012, .018, .015] };

// ------------------------------------------------------------ 小工具
const later = p => p.catch(() => {}), after = (m, s, fn) => later(m.sleep(s).then(fn));
/** 每格做一件事，fn 回傳 true 就停；換檢查點自動作廢。 */
const each = (m, fn) => { let a = 0; later(m.until(t => { const r = fn(t - a, t); a = t; return r; })); };
const emi = (g, gate, c, k = 1) => { for (const o of g.level.gates.get(gate)?.meshes || []) if (o.userData.mat.startsWith('emi_')) { o.material.uniforms.uEmi.value.set(c[0] * k, c[1] * k, c[2] * k); if (o.userData.mat === 'emi_relay') { o.userData.mask ??= o.layers.mask; o.layers.mask = c === EMI.off ? 0 : o.userData.mask; } } };   // 燈條熄了就不畫，不然會留下幾條白色的塑膠片
const turn = (M, ax, a, [x, y, z]) => { M.makeRotationAxis(ax, a); const q = V(x, y, z).applyMatrix4(M); return M.setPosition(x - q.x, y - q.y, z - q.z); };
/** 出生點：挑沒有玩家看得到、又不會太近的第一個。 */
const unseen = (m, list, far = 7) => { const g = m.g, P = m.party, d = ([x, z]) => Math.min(...P.map(p => Math.hypot(x - p.pos.x, z - p.pos.z))), hid = list.filter(([x, z]) => !P.some(p => g.world.sees(p.cam, V(x, g.nav.height(x, z) + 1.4, z)))); return hid.find(q => d(q) > far) || [...(hid.length ? hid : list)].sort((a, b) => d(b) - d(a))[0]; };
/** 把圓圈或方塊裡的導航格封起來，敵兵就不會走進去；換檢查點時還原。 */
const fence = (g, x0, z0, x1, z1) => { const N = g.nav, cut = []; for (let x = x0; x <= x1; x += .2) for (let z = z0; z <= z1; z += .2) { const k = N.id(x, z); if (k >= 0 && N.free[k]) { N.free[k] = 0; cut.push(k); } } g.mission.items.push({ off: () => { for (const k of cut) N.free[k] = 1; cut.length = 0; } }); };
/** 從門外衝進來的一隻；from 是候選出生點，to 是要守的位置（近戰兵不用給）。 */
export const come = (m, group, kind, from, to, o) => { const [x, z] = unseen(m, from), { pos: p } = m.near(x, z); tip(m); return m.spawn({ kind, group, x, z, yaw: Math.atan2(p.x - x, p.z - z) * 57.3, awake: true, ...(to ? { post: to } : {}), ...o }); };

/** 上一場交火留下的彈孔：從哪、打向哪、幾發、散多開。 */
const OLD = [[[1.4, 1.5, 16.2], [-1.75, 1.75, 12.2], 7, .34], [[-1, 1.4, 14.5], [4, 1.5, 14.0], 6, .5], [[2.6, 4.1, -4.6], [-1.4, .8, 12], 8, .7], [[-2, 1.4, 8], [-5.2, 1.6, 5.2], 7, .45], [[2.4, 1.4, 3], [5.2, 1.5, 5.0], 8, .5], [[7, 1.4, 8], [12, 1.8, 9.4], 9, .6], [[-8, 1.4, 6], [-12, 1.9, 8.2], 8, .55], [[0, 1.2, 6], [-3.4, 1.9, -4], 9, .7], [[1, 1.2, 7], [2.2, 4.9, -9], 9, .8], [[-14, 1.4, 8], [-16.2, 1.7, 11.6], 6, .4], [[15.6, 1.4, 8], [18.4, 1.5, 6.2], 7, .5], [[14.4, 1.4, 3], [14.0, 2.4, -3], 5, .4], [[-8.6, 4, -10], [-6.9, 4.4, -16.4], 5, .4], [[8.4, 4, -10.5], [11.9, 4.5, -12.4], 9, .55], [[8.4, 4, -10], [6.2, 4.6, -15.4], 7, .5], [[-4, 4, -6], [-10.4, 4.6, -9], 7, .6]];
const scars = g => { if (g.fx.di) return; for (const [a, b, n, s] of OLD) for (let i = 0; i < n; i++) { const o = V(...a), d = V(b[0] + rnd(-s, s), b[1] + rnd(-s, s) * .7, b[2] + rnd(-s, s)).sub(o).normalize(), h = g.world.bullet(o, d, 40).hit; if (h && h.decal && Math.abs(h.normal.y) < .5) g.fx.decal(h.point, h.normal, rnd(.08, .15), Math.random() * 4 | 0, rnd(.75, 1)); } };

// ------------------------------------------------------------ 狙擊手
/** 紅外線：從槍口畫到 to，打到東西就停在上面留一個紅點。兩個人玩時隊友照 sweep、aimK 畫同一條。 */
function laser(g, f, to, b) {
  f.sweep = to; f.aimK = Math.max(.01, Math.sqrt(Math.max(0, (b - .25) / .75)));
  const a = f.t.muzzle(V(), V()), d = V().subVectors(to, a), L = d.length() + 6, k = g.e.S.uInvEv.value; d.normalize(); const h = g.world.cast(a, d, L), e = a.clone().addScaledVector(d, h ? h.dist : L);
  g.fx.beam(a, e, [26 * k, 2.2 * k, .9 * k], .007, b); if (h) g.fx.add({ x: e.x - d.x * .02, y: e.y - d.y * .02, z: e.z - d.z * .02, life: .02, s0: .03, s1: .03, c: [40 * k, 4 * k, k], add: 1, f: 14, a: 1, soft: .01, hold: .99 });
}
/** 換位：開兩槍、挨子彈、或太久看不到人就換一個射擊位，同一根柱子躲不久。看不到人的時候，紅外線停在玩家最後露臉的地方掃。 */
export function sniper(m, f, posts, every = 2) {
  const g = m.g, to = V(), ph = rnd(0, 6); let at = null, shots = f.fired || 0, cool = rnd(3, 5), flee = 0;
  each(m, (dt, t) => {
    if (f.dead) return true; if (!f.awake) return false; const p = f.tp; cool -= dt; flee -= dt; const close = f.d < 6.5 && f.los; if (f.mode === 'post') { if (f.d < 2) f.path = null; f.aimT = 0; return false; }   // 走動時只瞄不打；被貼身就站住，不然會跟玩家擠在走道裡
    if (close && flee <= 0) { flee = 9; const away = posts.filter(q => Math.hypot(q[0] - p.pos.x, q[1] - p.pos.z) > 9).sort((a, b) => Math.hypot(b[0] - p.pos.x, b[1] - p.pos.z) - Math.hypot(a[0] - p.pos.x, a[1] - p.pos.z))[0]; if (away && f.go(...away) && f.path.every(q => Math.hypot(q[0] - p.pos.x, q[1] - p.pos.z) > 2.5)) { at = away; f.mode = 'post'; f.release(); shots = f.fired || 0; return false; } f.path = null; }
    if (!close && cool <= 0 && ((f.fired || 0) - shots >= every || f.recent > 30 || f.lostT > 5)) {
      const free = posts.filter(p => p !== at && Math.hypot(p[0] - f.pos.x, p[1] - f.pos.z) > 1.5 && !g.dir.list.some(o => o !== f && !o.dead && Math.hypot(o.pos.x - p[0], o.pos.z - p[1]) < 1.6)), see = free.filter(p => g.world.sees(V(p[0], g.nav.height(...p) + 1.56, p[1]), f.tp.cam)), n = any(see.length ? see : free);
      cool = rnd(3.5, 6); shots = f.fired || 0; if (n && f.go(...n)) { at = n; f.mode = 'post'; f.release(); m.flags.moved?.(); }
    }
    if (!f.los && f.lostT > .15 && f.lostT < 9 && f.mode === 'fight') { const q = f.lk; laser(g, f, to.set(q.x + Math.sin(t * 1.3 + ph) * .8, q.y + 1.15 + Math.sin(t * .9) * .3, q.z + Math.cos(t * 1.1 + ph) * .3), .34); }
    return false;
  });
  return f;
}
/** 第一槍只嚇人：真的從槍口 a 打一條線到 to，打到什麼就碎什麼，但不算玩家的傷。 */
function warn(m, a, to) {
  const g = m.g, d = V().subVectors(to = V(...to), a = V(...a)).normalize(), r = g.world.bullet(a, d, 80), e = a.clone().addScaledVector(d, r.hit?.dist ?? 40); g.fx.muzzle(a, d); g.audio.gun('sniper', { pos: a }); g.fx.tracer(a, e, 190, false);
  for (const q of r.glass) g.fx.impact(q.point, q.normal, 'glass'); if (r.hit) { g.fx.impact(r.hit.point, r.hit.normal, r.hit.surf, { size: 1.8, decal: r.hit.decal }); g.audio.impact(r.hit.surf === 'brick' ? 'concrete' : r.hit.surf, { pos: r.hit.point, gain: 1.2 }); } g.audio.play('whiz', { pos: g.player.cam }); g.player.shake(.24);
}

// ------------------------------------------------------------ 整關共用的機關
/** 牆上的直射光壓得低，日光斑才看得到漆面；敵人身上的要補回來，站進光束才看得出布料和槍。 */
const litFoes = m => { const g = m.g, lit = new Map(); let n = 0; const add = () => { n = g.foeMats.length; for (const q of g.foeMats) if (!lit.has(q)) { const u = q.uniforms; lit.set(q, [u.uSunK.value, u.uAmb.value]); u.uSunK.value = 2.4; u.uAmb.value = 1.4; u.uTint.value.copy(q.userData.tint0).multiplyScalar(g.def.foe); } }; add(); each(m, () => { if (g.foeMats.length !== n) add(); return false; }); g.mission.items.push({ off: () => { for (const [q, [s, a]] of lit) { q.uniforms.uSunK.value = s; q.uniforms.uAmb.value = a; } } }); };   // 兵種第一次出場才建材質，從第一關接過來時狙擊手與重裝兵的還不存在
/** 每個檢查點開頭都呼叫：第一次把機關接上，之後只把進度存進檢查點。n＝用網址直接進來時，當作已經拔掉幾個中繼器。 */
function open(m, n = 0) {
  const F = m.flags, cp = m.cp; if (!F.cut) { m.show('hall', cp?.cut || ['r1', 'r2', 'r3'].slice(0, n), !!cp?.down, m.g.mission.stage > 5); lampHits(m); }
  if (cp) Object.assign(cp, { cut: [...F.cut], down: F.down }); return F;
}
/** 大廳的機關接上：斜坡、敵人的光、中繼器、吊燈、信號燈。cut 已經拔掉的中繼器，down 吊燈掉了沒，live 貨梯有電沒 */
function hall(m, cut, down, live) { const g = m.g, F = m.flags; g.player.climb = 1; g.mission.items.push({ off: () => { g.player.climb = 0; } }); F.cut = new Set(cut); F.down = down; litFoes(m); relays(m); lamp(m); scars(g); emi(g, 'pwr', live ? EMI.go : EMI.stop); emi(g, 'call', live ? EMI.go : EMI.off); emi(g, 'beacon', EMI.off); }
/** 中繼器還活著：天線燈一閃一閃、把旁邊照綠、低鳴。走近才開燈，免得三盞即時光一直佔著。 */
function relays(m) {
  const g = m.g, F = m.flags; for (const [n, r] of Object.entries(RELAY)) {
    const l = { p: V(...r.tip), c: [.10, 1, .42], k: 0, r: 5.5, d: 0, t: 0, keep: true }, ph = rnd(0, 1); let hum = null, last = -1; const off = () => { l.d = 0; hum?.stop(.3); hum = null; }; g.mission.items.push({ off });
    each(m, (dt, t) => {
      const live = !F.cut.has(n), d = Math.hypot(g.player.pos.x - r.tip[0], g.player.pos.z - r.tip[2]), near = live && d < (hum ? 15 : 13), b = !live ? 0 : (t * .8 + ph) % 1 < .55 ? 1 : .25; if (b !== last) { last = b; emi(g, n, live ? EMI.relay : EMI.off, live ? b : 1); }
      if (near && !hum) { l.d = 1e9; l.t = 0; g.fx.lights.push(l); hum = g.audio.loop('eye_hum', { pos: r.at, gain: .9 }); } else if (!near && hum) off(); if (hum) l.k = 1.7 * b * g.e.S.uInvEv.value; return !live && !hum;
    });
  }
}
let shade = false;   // 目前的靜態陰影是不是「吊燈已經掉了」那一版
/** 吊燈的樣子：被打會晃（F.sway）、鐵鍊斷了掉下來（F.fall）。算傷害的在 lampHits */
function lamp(m) {
  const g = m.g, F = m.flags, L = g.level, M = new THREE.Matrix4(), ax = V(1, 0, 0), top = L.gates.get('lamp'), rope = L.gates.get('chain'); if (!top || !rope) return; const all = [...top.meshes, ...rope.meshes], rest = new Map(all.map(o => { o.updateMatrix(); return [o, o.matrix.clone()]; })), pose = os => { for (const o of os) { o.matrix.multiplyMatrices(M, rest.get(o)); o.matrixWorldNeedsUpdate = true; } };
  const shadow = () => { shade = F.down; g.e.setSun(L.meta.sun, L.bounds, L.casters()); }; let a = 0, w = 0, said = -9;
  /** 落地後燈身歪向一邊、鐵鍊倒下來掛在燈圈外；直挺挺站著很假。順便補上碰撞，不然人會從燈圈中間穿過去。 */
  const slump = s => {
    for (const o of all) { o.updateMatrix(); o.userData.fell = o.matrix.clone(); } const X = V(.55, 0, .83), Y = V(.8, 0, -.6), K = new THREE.Matrix4(), set = (os, Q) => { for (const o of os) { o.matrix.multiplyMatrices(Q, o.userData.fell); o.updateMatrixWorld(true); } };
    each(m, (dt, t) => { const k = clamp(t / s, 0, 1), q = clamp(t / s / .45, 0, 1); turn(M, Y, q * q * .13, [0, .15, HOOK[2]]); set(top.meshes, M); turn(K, X, k * k * 2.5, [0, 1.98, HOOK[2]]); set(rope.meshes, K.premultiply(M)); return k >= 1; });
    const c = L.phys.addStaticBox({ c: [0, .5, HOOK[2]], h: [.62, .5, .62], surface: 'metal' }); g.mission.items.push({ off: () => L.phys.removeStatic(c) }); fence(g, -.95, HOOK[2] - .95, .95, HOOK[2] + .95);
  };
  const lie = () => { M.identity(); pose(all); g.openGate('lamp', { dy: -DROP, sec: .01 }); g.openGate('chain', { dy: -DROP - .2, sec: .01 }); after(m.now, .1, () => { slump(.02); shadow(); }); }; if (F.down) return lie(); if (shade) shadow();
  F.fall = (q, dmg) => { if (F.down) return; F.down = true; if (q.late) return lie(); M.identity(); pose(all); const s = Math.sqrt(2 * DROP / 9.8); q.drop('lamp', { dy: -DROP, r: 1.95, dmg, snd: 'rubble' }); g.openGate('chain', { dy: -DROP - .2, sec: s * 1.02, fall: true }); q.sound('spark', { pos: [0, 8.4, 3.6] }); after(q, s, () => { q.sound('glass_break', { pos: [0, .4, 3.6] }); q.sound('impact_metal', { pos: [.6, .3, 3.2], gain: 1.3 }); slump(.55); after(q, .6, shadow); }); };
  F.sway = (k, x, z) => { w += k; if (x || z) ax.set(-z, 0, x).normalize(); if (g.time - said > .35) { said = g.time; g.audio.play('groan_metal', { pos: [0, 7, 3.6], gain: .45 }); } };
  each(m, dt => { if (F.down) return true; if (Math.abs(a) + Math.abs(w) < 4e-4) return false; w += (-a * 3.3 - w * .4) * dt; a += w * dt; turn(M, ax, a, HOOK); pose(all); return false; });
}
/** 鐵鍊累積挨兩槍就斷；打燈體也算，但折成三分之一。兩個人玩時重裝兵的血比較厚，砸下來也要夠重 */
function lampHits(m) {
  const g = m.g, F = m.flags; let hp = 0, w = 0, at = -9; const hit = k => (dmg, p, d) => { if (F.down) return; hp += dmg * k; w += Math.min(.09, dmg * .0015); if (g.time - at > .1) { at = g.time; m.flash('sway', w, d?.x ?? 0, d?.z ?? 0); w = 0; } if (hp >= 64) { m.show('fall', 2600 * (m.pair ? 1.5 : 1)); after(m, Math.sqrt(2 * DROP / 9.8), () => F.fell?.()); } }; m.onHit('chain', hit(1)); m.onHit('lamp', hit(.34));
}
// ------------------------------------------------------------ 拔掉中繼器後的反擊：地點不同，打法不同
const HALL_S = [[-10.8, 10.9], [-6.2, 10.7], [6.5, 9.25]], HALL_E = [[10.9, -2.7], [9.6, 1.0], [6.6, 3.0]], STAIR = [[-1.2, 3.0], [1.4, 3.4], [0, 7.4]];
const COUNTER = {
  /** 檔案室：近戰兵從兩頭灌進架子中間 */
  async r1(m, k) { m.say(HQ, '檔案室的斷了。牠們衝著你去了，兩頭都有。', 2.8); await m.sleep(1.5); come(m, 'c', 'rusher', HALL_S); await m.sleep(.7); come(m, 'c', 'rusher', HALL_S); await m.sleep(2.6); m.sound('door_kick', { pos: [-17.2, 1.2, -4.1] }); come(m, 'c', 'rusher', [[-17.6, -7.6], [-17.2, -5.6]]); if (k > 1) { await m.sleep(2); come(m, 'c', 'rifle', HALL_S, [-14.4, 8.9]); } },
  /** 藥局：兩道門同時進來，窗口再架一把 */
  async r2(m, k) { m.say(HQ, '藥局的斷了。兩邊的門都有腳步聲，別站在中間。', 3); await m.sleep(1.6); come(m, 'c', 'rifle', HALL_S.slice(1), [14.2, 9.4]); await m.sleep(1.2); come(m, 'c', 'rifle', HALL_E, [13.3, -1.9]); await m.sleep(2.4); come(m, 'c', 'rifle', HALL_E, [11.3, 4.0], { hold: true }); if (k > 0) { await m.sleep(2); come(m, 'c', 'rusher', HALL_S.slice(1)); } },
  /** 音樂室：長槍換到樓下往上打，步槍兵從大樓梯上來 */
  async r3(m, k) { m.say(HQ, '音樂室的斷了。', 1.6); await m.sleep(1.2); const f = m.spawn({ kind: 'sniper', group: 'c', x: LOW[0][0], z: LOW[0][1], yaw: 180, awake: true, hold: true }); sniper(m, f, LOW); m.say(HQ, '有一把長槍換到樓下了。出門先找紅光。', 3); await m.sleep(1.4); come(m, 'c', 'rifle', STAIR, [-3.3, -7.0]); await m.sleep(1.2); if (k > 0) come(m, 'c', 'rusher', STAIR); await m.sleep(3); come(m, 'c', 'rifle', STAIR, [-5.6, -5.4]); },
};
/** 離自己走路最近的中繼器 */
const closest = (g, left) => { const p = g.player.pos; return left.map(n => [g.nav.path(p.x, p.z, RELAY[n].at[0], RELAY[n].at[2])?.length_ ?? 99, n]).sort((a, b) => a[0] - b[0])[0][1]; };
/** 三個中繼器一次開放，順序自由，目標標記指向走路最近的那個。 */
const pull = k => ({ name: `中繼器 ${k + 1}`, spawn: [[-.6, 10.2, 0], RELAY.r1.back, RELAY.r2.back][k], async run(m, { fresh }) {
  const g = m.g, F = open(m, k), left = Object.keys(RELAY).filter(n => !F.cut.has(n)), r0 = RELAY[closest(g, left)]; let hit = null; m.music('calm', 4);
  if (k === 0) { if (fresh) await m.sleep(.9); m.say(HQ, '清乾淨了。有東西在往外送訊號，三個，亮綠燈的。', 3.4); m.say(HQ, '檔案室、藥局、樓上的音樂室。全部拔掉，順序你決定。', 3.6); } else if (fresh) { await m.sleep(.7); m.say(HQ, k === 1 ? '還有兩個。' : '剩最後一個。', 1.6); }
  m.objective(`拔掉中繼器　${k + 1}／3`, [r0.at[0], r0.at[2], r0.at[1]]); m.scene('guide', left); const uses = left.map(n => m.use({ at: RELAY[n].at, r: 1.8, label: '拔掉中繼器', hold: 1.3, on: () => { hit = n; } }));
  await m.until(() => hit); uses.forEach(u => u.off()); m.show('cut', hit); m.objective('擋住反擊', null); await m.sleep(.5); await COUNTER[hit](m, k); await m.dead('c');
  m.show('spot', g.mission.stage + 1, RELAY[hit].back); m.music('calm', 4); await m.sleep(.6); } });

// ------------------------------------------------------------ 大廳的步槍兵：關燈站著，槍響才睜眼
const guards = m => { if (m.flags.h) return; m.flags.h = true; m.group('h', [{ kind: 'rifle', x: -3.3, z: 1.6, yaw: 14, dormant: true }, { kind: 'rifle', x: 6.5, z: 2.6, yaw: -24, dormant: true }]); };

/** 畫面上的事，兩邊各演一次（common.js 的 SHOW 說明） */
const show = {
  hall, warn, sway: (m, ...a) => m.flags.sway?.(...a), fall: (m, dmg) => m.flags.fall?.(m, dmg), emi: (m, n, c) => emi(m.g, n, EMI[c]),
  /** 拔掉一個中繼器 */
  cut: (m, n) => { const g = m.g, { at } = RELAY[n]; m.flags.cut.add(n); if (m.late) return; m.sound('spark', { pos: at }); m.sound('eye_off', { pos: at }); g.fx.emit('spark', at, { sec: 1.6, next: 0 }); g.fx.emit('smoke', at, { r: .08, k: .5, sec: 5 }); g.player.shake(.1); },
  /** 目標標記指向離自己最近的中繼器，換房間時重算；目標換掉就停 */
  guide: (m, left) => { const g = m.g; let room = 0; each(m, () => { if (!g.goal) return true; const r = g.level.roomAt(g.player.pos); if (r !== room) { room = r; m.mark(RELAY[closest(g, left)].at); } return false; }); },
  /** 接電的火花；吊燈閃一下就滅，讓玩家抬頭看見它 */
  power: m => { const g = m.g, k = g.e.S.uInvEv.value; g.fx.emit('spark', [9.5, 5.95, 8.2], { dir: [0, -1, 0] }); for (const [t, s] of [[0, .16], [.3, .1], [.55, .7]]) after(m, t, () => g.fx.light(V(0, 5.9, 3.6), [1, .80, .50], 26 * k, 15, s, true)); },
  /** 貨梯上來時的信號燈與機械聲；F.up 之後長亮 */
  beacon: m => { const g = m.g, F = m.flags, l = { p: V(10.55, GY + 3.05, -15.0), c: [1, .5, .08], k: 0, r: 6, d: 1e9, t: 0, keep: true }; g.fx.lights.push(l); let hum = g.audio.loop('steam_loop', { pos: [8.5, GY, -17], gain: .35, rate: .6 }); g.mission.items.push({ off: () => { l.d = 0; hum?.stop(.3); } }); each(m, (dt, t) => { const b = F.up || t * 1.7 % 1 < .5 ? 1 : 0; emi(g, 'beacon', b ? EMI.amber : EMI.off); l.k = b * 3 * g.e.S.uInvEv.value; if (F.up && hum) { hum.stop(.6); hum = null; } return false; }); },
  up: m => { m.flags.up = true; },
  /** 貨梯往下時一直輕輕晃 */
  ride: m => each(m, () => { const p = m.g.player; p.trauma = Math.max(p.trauma, .09); return false; }),
};

/** 第二章：日光大廳。門廳 → 大廳（狙擊）→ 三個中繼器（檔案室、藥局、音樂室）→ 掛號處接電 → 重裝兵與吊燈 → 貨梯。 */
export default {
  id: 'l2', ready: true, title: '日光大廳', chapter: '第二章', place: '第七療養院，大廳', music: 'calm', start: [.6, 16.3, 4], par: 510, exposure: 10.5, exposureAt: [0, 1.4, 8], foe: 1.5, look: { shaft: 28, shaftGun: .25, shaftLen: 24, shaftGunLen: 2 },
  menu: { cam: [-1.7, 1.35, 10.3, -9, 9, 52], foes: [{ kind: 'sniper', x: 2.4, z: -4.8, yaw: -6, aim: 1 }, { kind: 'rifle', x: -1.2, z: 2.0, yaw: 8, aim: .1 }] },
  emit: [{ kind: 'drip', at: [8.9, 8.8, 7.4] }, { kind: 'drip', at: [-15.4, 3.1, 6.6] }, { kind: 'drip', at: [15.1, 3.3, 8.9] }],
  pickups: [['ammo', 3.35, 15.0], ['ammo', -10.9, 3.6], ['ammo', 4.0, 10.7], ['nade', 9.6, 10.8], ['ammo', -17.9, 5.0], ['nade', -13.5, 6.3], ['ammo', -13.6, -5.9], ['ammo', 17.8, -.6], ['nade', 13.2, 10.8], ['ammo', -11.2, -8.4], ['ammo', 11.2, -5.2], ['ammo', -11.2, -15.6], ['nade', 5.7, -13.2], ['ammo', 11.4, -11.8],
    ['intel', -11.6, -9.7, '術後評估：冷光一號至六號，反應良好，皆自認為是人。准予列裝。'], ['intel', -14.2, 10.1, '調閱單：第七區病歷全數調走，用印單位不是衛生局。歸還日期空白。'], ['intel', 18.0, 10.2, '領料紀錄：鎮靜劑停用。改領冷卻液，每床每日二公升。']],
  show, stages: [
    { name: '門廳', spawn: [.6, 16.3, 4], async run(m, { fresh }) {
      const g = m.g, to = V(), aim = V(); open(m); guards(m); m.objective('進入日光大廳', [0, 11.0]);
      const s = m.flags.s = g.dir.spawn({ kind: 'sniper', group: 's', x: 2.7, z: -4.9, yaw: -8, idle: 'pose', aim: 1, deaf: true, hold: true });
      if (fresh) after(m, 1.3, () => { m.say(HQ, '冷光一號，門後就是日光大廳。', 2.4); m.say(HQ, '迴廊上有一把長槍。紅光掃過去之前，先別露頭。', 3.4); });
      // 雷射在門口來回掃，玩家靠近門、或拖太久就開第一槍
      await m.until(t => { if (s.dead) return true; s.sense = 0; to.set(Math.sin(t * .85) * 1.5, 1.0 + Math.sin(t * .51) * .35, 14.4); laser(g, s, to, .42); return m.any(p => (t > 4.2 && p.pos.z < 15.1) || p.pos.z < 12.9) || t > 17; });
      if (!s.dead) { const p = m.near(0, 8), door = p.pos.z > 12.4; aim.copy(to); await m.until(t => { s.sense = 0; const k = clamp(t / .75, 0, 1), q = door ? V(-1.12, clamp(p.cam.y, 1.1, 1.7), 12.62) : V(p.cam.x - .75, p.cam.y - .05, p.cam.z); laser(g, s, to.lerpVectors(aim, q, k * k), .42 + .7 * k); aim.copy(q); return s.dead || k >= 1; }); if (!s.dead) { s.t.fire(); m.flash('warn', s.t.muzzle(V(), V()).toArray(), to.toArray()); g.dir.alert('h'); s.deaf = false; s.wake(0); s.aimT = -1.4; sniper(m, s, HIGH.slice(1, 5), 1); await m.sleep(.7); m.say(HQ, '牠看到你了。紅光變亮就是要開槍，躲到柱子後面。', 3.6); after(m, .3, () => m.toast('紅光變亮時躲進掩體', 3.4)); } }
      m.objective('穿過大廳，解決狙擊手', [0, 6.6]); await m.until(() => s.dead || m.any(p => p.pos.z < 11.8)); } },
    { name: '日光大廳', spawn: [2.5, 14.5, 44], async run(m, { resumed }) {
      const g = m.g, F = open(m); guards(m); let s = F.s; const early = s?.dead;
      if (resumed) { m.objective('穿過大廳，解決狙擊手', [0, 11.4]); s = sniper(m, m.spawn({ kind: 'sniper', group: 's', x: 2.9, z: -4.9, yaw: 0, hold: true, awake: true }), HIGH.slice(1, 5), 1); await m.until(() => m.any(p => p.pos.z < 11.8)); } m.objective('穿過大廳，解決狙擊手', null);
      g.dir.alert('h'); if (early) { m.say(HQ, '好槍法。上面不只一把，下一把從音樂室出來。', 3); await m.sleep(5); s = sniper(m, come(m, 's', 'sniper', [[-8.5, -11.2], [-10.6, -15]], [-7.3, -5.0], { hold: true }), HIGH.slice(1, 5), 1); }
      F.moved = () => { F.moved = null; m.say(HQ, '牠會換位。別在同一根柱子待太久。', 2.8); }; 
      // 標記等眼前的步槍兵倒了才亮：一開始就指著狙擊手，等於叫人直衝大樓梯
      later(m.until(() => m.alive('h') === 0).then(() => { if (s.dead) return; const at = () => m.mark([s.pos.x, s.pos.y + 2.35, s.pos.z]); at(); each(m, () => { if (s.dead || !g.goal) { if (s.dead) m.mark(null); return true; } at(); return false; }); }));
      after(m, 26, () => { if (!s.dead && m.party.every(p => p.pos.x > -12)) m.say(HQ, '過不去就走左邊檔案室，後面的樓梯通到牠旁邊。', 3.4); });
      const by = Object.values(RELAY), touch = () => by.some(r => m.any(p => Math.hypot(p.pos.x - r.at[0], p.pos.z - r.at[2]) < 2.4));
      // 第二批從藥局出來：玩家推過中線、或前兩隻倒了
      after(m, 1, async () => { await m.until(() => m.alive('h') === 0 || s.dead, 50); await m.sleep(1.5); come(m, 'h2', 'rifle', [[13.6, -2.2], [14.4, .2]], [8.7, -2.6]); await m.until(() => s.dead); await m.sleep(1); come(m, 'h2', 'rifle', [[-13.4, -7.9], [-15.4, -8.0], [-8.5, -11.2]], [-9.6, -5.0]); F.h2 = true; });
      await m.until(() => s.dead || touch()); if (s.dead) { m.objective('肅清大廳', null); m.say(HQ, '長槍倒了。', 1.6); } await m.until(() => (F.h2 && m.alive() === 0) || touch()); m.music('calm', 4); } },
    pull(0), pull(1), pull(2),
    { name: '掛號處', spawn: [-.6, 9.9, 0], async run(m, { fresh }) {
      const g = m.g; open(m, 3); m.music('calm', 4); if (fresh) await m.sleep(.6); m.say(HQ, '三個都斷了。往地下的貨梯在迴廊後面，沒有電。', 3.4); m.say(HQ, '電閘在掛號處的牆上。接通以後牠們會醒，先看好柱子。', 3.6);
      m.objective('到掛號處接通貨梯電源', [SWITCH[0], SWITCH[2], SWITCH[1]]); await m.used({ at: SWITCH, r: 1.8, label: '接通電源', hold: 1.3 }); m.show('emi', 'pwr', 'go'); m.show('emi', 'call', 'go'); m.sound('door_metal_close', { pos: SWITCH, gain: .8 }); m.sound('spark', { pos: SWITCH }); m.flash('power'); m.sound('lamp_buzz', { pos: [0, 6, 3.6] }); m.music(null, .6); await m.sleep(1.5); m.sound('st_scare');
      const a = m.spawn({ kind: 'sniper', group: 's', x: HIGH[1][0], z: HIGH[1][1], yaw: 0, hold: true, dormant: true }), b = m.spawn({ kind: 'sniper', group: 's', x: HIGH[3][0], z: HIGH[3][1], yaw: 0, hold: true, dormant: true }); a.wake(.6); b.wake(1.3); tip(m); sniper(m, a, HIGH.slice(0, 3), 1); sniper(m, b, HIGH.slice(3), 1);
      m.music('combat', .5); m.objective('解決兩名狙擊手', null); m.say(HQ, '兩把長槍，一左一右。一根柱子擋不住兩邊。', 3.2); after(m, 11, () => { if (m.alive('s')) come(m, 'p', 'rifle', [[13.6, -2.2], [14.4, .2]], [7.4, 1.6]); }); after(m, 19, () => { if (m.alive('s')) come(m, 'p', 'rusher', [[-13.6, 9.2], [-14.5, 6.7]]); });
      await m.dead('s'); m.say(HQ, '上面乾淨了。', 1.5); await m.dead('p', 0); m.music(null, 2); await m.sleep(1.4); } },
    { name: '大樓梯', spawn: [6.3, 10.0, 30], async run(m, { fresh }) {
      const F = open(m, 3); m.objective('小心大樓梯', [0, 1.4, 1.6]); if (!fresh) await m.sleep(1); for (let i = 0; i < 3; i++) { m.sound('impact_concrete', { pos: [0, GY, -7.5], gain: .9 }); m.flash('shake', .10 + i * .04); await m.sleep(.62); }
      const h = m.spawn({ kind: 'heavy', group: 'boss', x: 0, z: -8.0, yaw: 0, hp: 2000, awake: true, post: [0, 3.3] }); m.music('boss', .8); m.objective('擊倒重裝兵', null); m.say(HQ, '重裝型。整梭子打身體沒用。', 2.2); let home = 0;
      each(m, (dt, t) => { if (h.dead) { m.boss(null); return true; } m.boss('重裝兵', h.hp / h.max); if (!F.down && h.mode === 'fight' && !h.path && t - home > 8 && Math.hypot(h.pos.x, h.pos.z - 3.6) > 2.6) { home = t; if (h.go(rnd(-.7, .7), 3.6 + rnd(-.5, .5))) h.mode = 'post'; } return false; });   // 走遠了會回到大廳中央，吊燈一直用得上
      F.fell = () => { if (h.dead) after(m, .8, () => m.say(HQ, '……很好。', 1.6)); else m.say(HQ, '沒壓到。瞄準頭。', 1.8); }; await m.until(() => h.dead || h.pos.z > -4.2, 12); if (!h.dead) m.say(HQ, F.down ? '燈已經用掉了，那就瞄準頭。' : '上面那盞燈，鐵鍊鏽得差不多了。', 3);
      after(m, 14, () => { if (!h.dead) come(m, 'q', 'rusher', [[13.6, -2.2], [14.4, .2], [-13.6, 9.2]]); }); after(m, 24, () => { if (!h.dead) come(m, 'q', 'rifle', [[-13.6, 9.2], [-14.5, 6.7], [13.6, -2.2]], [-7.0, 5.4]); });
      await m.dead('boss'); m.boss(null); m.music('calm', 4); await m.until(() => m.alive() === 0, 45); await m.sleep(1.2); m.say(HQ, '貨梯在迴廊後面，右手邊。', 2.2); } },
    { name: '貨梯', spawn: [4.6, -5.6, -62], async run(m, { resumed }) {
      const g = m.g, F = open(m, 3); m.music('calm', 4); m.objective('叫貨梯上來', [CALL[0], CALL[2], CALL[1]]); m.group('x', [{ kind: 'rusher', x: 7.7, z: -10.0, yaw: 170, dormant: true }, { kind: 'rifle', x: 8.3, z: -14.2, yaw: 14, dormant: true }]); after(m, 0, async () => { await m.until(() => m.zone(5, -15.4, 12, -10.2)); g.dir.alert('x'); });
      await m.used({ at: CALL, r: 1.7, label: '呼叫貨梯', hold: .8 }); m.sound('ui_confirm'); m.sound('door_metal_close', { pos: [8.5, GY, -17] }); m.sound('groan_metal', { pos: [8.5, GY - 2, -17] }); m.say(HQ, '它動了。三十秒，守住那個房間。', 2.8); m.objective('守到貨梯上來', null); m.music('combat', .8);
      m.scene('beacon'); each(m, (dt, t) => { if (!F.up) m.boss('貨梯上升中', clamp(t / 30, 0, 1)); return !!F.up; });
      const W = [[1.4, 'rusher', 0], [3.4, 'rifle', 1, [9.2, -10.6]], [9, 'rusher', 1], [10.2, 'rifle', 0, [6.4, -10.4]], [17, 'rifle', 1, [10.2, -10.9]], [18.4, 'rusher', 0], [23.5, 'rusher', 1]], IN = [[[.4, -8.2], [-3.4, -8.3], [0, -1.0]], [[11.5, -4.9], [3.6, -5.0], [0, -1.0]]];
      for (const [t, kind, i, to] of W) after(m, t, () => come(m, 'w', kind, IN[i], to)); after(m, 12, () => m.say(HQ, '再撐一下。看好牆上那個洞。', 2.2)); await m.sleep(30); m.scene('up'); m.boss(null); m.sound('impact_metal', { pos: [8.5, GY, -16], gain: 1.3 }); m.flash('shake', .3); m.sound('door_metal_open', { pos: [8.5, GY + 1, -15.5] }); m.gate('lift', { dy: 2.55, sec: 2.2 });
      m.say(HQ, '到了，進去。別管剩下的。', 2.2); m.objective('進貨梯', [8.5, -17.0]); await m.until(() => m.zone(6.6, -18.4, 10.4, -16.1)); await regroup(m, [8.5, -17.2, 180], [6.6, -18.6, 10.4, -16.1]); fence(g, 6.7, -16.1, 10.3, -14.9);   // 門口封起來，才不會有一隻跟進來一起關在裡面
      const inside = () => g.dir.list.filter(f => !f.dead && f.pos.z < -14.8 && Math.abs(f.pos.x - 8.5) < 2.4); await m.until(() => !inside().length, 8); for (const f of inside()) f.damage(999, 'torso', V(0, 0, 1), 60);
      g.dir.grace = 20; m.sound('door_metal_close', { pos: [8.5, GY + 1, -15.5] }); await m.gate('lift', { shut: 1.5 }); g.dir.blind = true; m.music(null, 2.5); m.sound('impact_metal', { pos: [8.5, GY, -15.6] }); m.flash('shake', .35); m.objective('往下', null); m.sound('rumble_far'); m.scene('ride');
      await m.sleep(1.4); m.say(HQ, '訊號弱下去了，但沒有斷。', 2.6); m.say(HQ, '源頭還在下面。', 2.2); await m.sleep(5.6); } },
  ],
};
