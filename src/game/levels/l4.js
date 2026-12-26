import * as THREE from 'three';
import { HQ, after, animate, about, cut, each, later } from './common.js';
import { Mirror } from '../mirror.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), { clamp, damp, lerp } = THREE.MathUtils, PI = Math.PI;
/** 主壕溝的中心線（遊戲座標 x, z），跟場景產生器同一份 */
const TR = [[-20, 10.6], [-14.5, 5], [-8.5, 5], [-6, 2.5], [.5, 2.5], [3, 5], [9, 5], [11.5, 2.5], [17.7, 2.5]], CUM = TR.reduce((a, p, i) => (a.push(i ? a[i - 1] + Math.hypot(p[0] - TR[i - 1][0], p[1] - TR[i - 1][1]) : 0), a), []);
/** 走到壕溝第幾公尺 */
const along = p => { let b = 1e9, s = 0; for (let i = 0; i < TR.length - 1; i++) { const [x0, z0] = TR[i], [x1, z1] = TR[i + 1], L = CUM[i + 1] - CUM[i], t = clamp(((p.x - x0) * (x1 - x0) + (p.z - z0) * (z1 - z0)) / L / L, 0, 1), d = Math.hypot(p.x - x0 - (x1 - x0) * t, p.z - z0 - (z1 - z0) * t); if (d < b) { b = d; s = CUM[i] + t * L; } } return s; };
/** 壕溝第 s 公尺處、往北（戰車那側）偏 k 公尺的點 */
const lip = (s, k) => { let i = 0; while (i < TR.length - 2 && CUM[i + 1] < s) i++; const [x0, z0] = TR[i], [x1, z1] = TR[i + 1], L = CUM[i + 1] - CUM[i], t = clamp((s - CUM[i]) / L, 0, 1), dx = (x1 - x0) / L, dz = (z1 - z0) / L; return [x0 + (x1 - x0) * t + dz * k, z0 + (z1 - z0) * t - dx * k]; };
const POND = [3.4, -21.4, -.66], CRATES = [[-5.6, -6.9], [23.6, -5.6], [18.4, 4.0]];
/** 戰車登場走的路：從空地爬上土坡，壓過樹林，停在坡邊俯瞰小徑盡頭；接著倒車，沿著壕溝邊開回空地 */
const COME = [[-16.8, -17], [-17.4, -12.5], [-18.4, -8], [-19.2, -3.6], [-19.6, 1], [-19.7, 6.6]], LEAVE = [[-19.1, -4.2], [-19.2, -1.6], [-17.7, .7], [-14.6, 1.1], [-11.2, .3], [-8.2, -1.9], [-6.6, -5.4], [-5.9, -9.4], [-5.7, -12]];
const near = (b, x, z) => b.S[b.P.reduce((a, q, i) => Math.hypot(q[0] - x, q[1] - z) < Math.hypot(b.P[a][0] - x, b.P[a][1] - z) ? i : a, 0)];

/** 霧散開或合起來：n 公尺內留白、濃度 k，花 sec 秒；離開這一段自動還原 */
function haze(m, n, k, sec) { const S = m.g.e.S, a = S.uFogN.value, b = S.uFogK.value, F = m.g.level.meta.fog; let t = m.late ? 1 : 0; if (m.late) { S.uFogN.value = n; S.uFogK.value = k; } m.g.mission.items.push({ off: () => { S.uFogN.value = F.near; S.uFogK.value = F.k; } }); each(m, dt => { if (t >= 1) return; t = Math.min(1, t + dt / sec); const s = t * t * (3 - 2 * t); S.uFogN.value = lerp(a, n, s); S.uFogK.value = lerp(b, k, s); }); }
/** 戰車路線上第 i 個點是第幾公尺 */
const S = (g, i) => g.boss.S[((i % 140) + 140) % 140] + Math.floor(i / 140) * g.boss.L;
/** 走得最前面的人在壕溝第幾公尺；離戰車最近的那個人 */
const front = m => Math.max(...m.party.map(p => along(p.pos))), prey = m => m.near(m.g.boss.pos.x, m.g.boss.pos.z);
const park = (m, i, to, v) => { const b = m.g.boss; b.reset(); b.place(S(m.g, i)); if (to !== undefined) b.driveTo(S(m.g, to), v); return b; };

/** 霧裡的綠眼：只有兩點光。靠近，或舉槍對準，就熄掉。 */
function glints(m, list) {
  const g = m.g, p = g.player, d = V(), E = list.map(([x, z, t]) => ({ p: V(x, g.level.terrain(x, z) + 1.62, z), t, k: 0, lit: false, off: false, seen: 0, blink: rnd(2, 6) })); let w = 0;
  each(m, (dt, t) => {
    const c = p.cam, f = g.e.S.uInvEv.value, draw = (w += dt) > .033; if (draw) w = 0;
    for (const e of E) {
      const L = d.subVectors(e.p, c).length(); d.multiplyScalar(1 / L); if (!e.lit && t > e.t) { e.lit = true; m.sound('eye_on', { pos: e.p, gain: .8 }); }
      if (e.lit && !e.off) { e.seen = L < 9.5 || (p.ads > .7 && d.dot(p.fwd) > .9985) ? e.seen + dt : 0; if (e.seen > .3) { e.off = true; m.sound('eye_off', { pos: e.p, gain: .8 }); } }
      e.blink -= dt; if (e.blink < -.13) e.blink = rnd(2.5, 7); e.k = damp(e.k, e.lit && !e.off && e.blink > 0 ? 1 : 0, e.blink > 0 ? 8 : 40, dt); if (!draw || e.k < .03) continue;
      const s = .014 + L * .0016, b = e.k * Math.exp(-L * .035), q = { life: .036, add: 1, f: 14, a: .95, soft: .02, hold: .98 }; for (const o of [-.034, .034]) g.fx.add({ ...q, x: e.p.x + d.z * o, y: e.p.y, z: e.p.z - d.x * o, s0: s, s1: s, c: [.8 * f * b, 30 * f * b, 15 * f * b] }); g.fx.add({ ...q, x: e.p.x, y: e.p.y, z: e.p.z, s0: s * 6, s1: s * 6, c: [0, 1.5 * f * b, .75 * f * b] });
    }
  });
  m.flags.dark = () => { for (const e of E) e.off = true; };
}
/** 溝外的戰車聽得到、看不到：每隔一陣往玩家前方的溝沿砲擊，不準，但催人往前走。兩個人就挑走在前面的那個 */
function harass(m, first = 6) {
  const g = m.g, b = g.boss; let t = first;
  each(m, dt => { if (b.fight || b.state !== 'idle' || b.v > .05 || (t -= dt) > 0) return; t = rnd(9, 13); const L = m.party.filter(p => p.pos.z >= .2).map(p => along(p.pos)); if (!L.length) return; const [x, z] = lip(Math.max(...L) + rnd(3.5, 7), rnd(2.0, 2.8)); b.shell([x, g.level.terrain(x, z) + .15, z], 1.3, .35); });
}
/** 還沒拿到火箭筒就跑上空地：戰車真的會開火。退回溝裡幾秒就收手。追打途中劇情也會叫它開砲，打完是停著的（idle）：有人在外面就接著追，沒有就收手。 */
function caught(m) {
  const b = m.g.boss; let hid = 0, told = -20; b.armor = true;
  each(m, (dt, t) => { if (b.T) return; const open = m.any(({ pos: p }) => p.z < -1.2 && p.y > -.75 && p.x > -22); if (!b.on) return; const idle = b.state === 'idle'; if (open && (!b.fight || idle)) { b.fight = true; b.state = 'drive'; b.t = 0; b.next = 2.2; b.stop = undefined; hid = 0; if (t - told > 14) { told = t; cut(m, '退回溝裡，它看得到你。', 2.2); } } else if (b.fight && !open) { hid += dt; if (hid > 3.2 && (idle || b.state === 'drive')) { b.fight = false; b.state = 'idle'; b.want = 0; b.look = null; } } else hid = 0; });
}
/** 溝頂的大原木被震斷：翻下來貼著南側溝壁，底下的人遭殃 */
async function timber(m, n, x) {
  const g = m.g, c = [x, .25, 2.5], end = [x + .35, -1.86, 3.22], R = new THREE.Matrix4(), E = new THREE.Euler(), A = 1.47, sec = .62; if (g.level.gates.get(n)?.open !== false) return;
  m.sound('groan_metal', { pos: c, gain: .6 }); m.sound('branch', { pos: c, gain: 1.5 }); if (!m.late) g.drops.push({ t: sec, c: V(x, -1.8, 2.6), r: 1.5, dmg: m.own ? 420 : 0, snd: 'rubble' });
  await animate(m, n, sec, (k, M) => { const f = k * k; R.makeRotationFromEuler(E.set(.16 * Math.sin(k * PI), A * f, 0, 'YXZ')); about(M, R, c, [(end[0] - x) * k, (end[1] - c[1]) * f, (end[2] - c[2]) * f]); });
  const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), PI / 2 + A), k = g.phys.addStaticBox({ c: end, h: [1.72, .14, .14], q: [q.x, q.y, q.z, q.w], surface: 'wood' }); g.mission.items.push({ off: () => g.phys.removeStatic(k) });
}
/** 從離大家最遠、又沒有人看得到的地方叫人進來 */
function reinforce(m, group, kinds) {
  const g = m.g, P = [[-17.5, -30.5], [-1, -33], [13, -33], [21.5, -30], [23, -21], [-18, -13]].map(([x, z]) => ({ x, z, d: Math.min(...m.party.map(p => Math.hypot(x - p.pos.x, z - p.pos.z))), v: m.any(p => g.world.sees(V(x, g.level.terrain(x, z) + 1.5, z), p.cam)) })).sort((a, b) => (a.v - b.v) || b.d - a.d).filter(q => q.d > 17);
  kinds.forEach((kind, i) => after(m, i * .7, () => { const q = P[i % Math.min(2, P.length)] || P[0], to = lerp(.45, .75, Math.random()), p = m.near(q.x, q.z); m.spawn({ kind, group, x: q.x + rnd(-1, 1), z: q.z + rnd(-1, 1), awake: true, post: [lerp(q.x, p.pos.x, to), clamp(lerp(q.z, p.pos.z, to), -32, -6)] }); }));
}

/** 沒彈了：每個人看自己的火箭彈，標出最近的一箱；兩邊各跑各的 */
function supply(m) {
  const g = m.g, p = g.player, b = g.boss; m = m.now; for (const [x, z] of CRATES) m.pickup({ type: 'rocket', x, z, n: 2 });
  let dry = 0, k = 0, told = 0; each(m, dt => { if (b.dead || g.rpg.total) { if (dry > 90) { dry = 0; m.objective('擊毀 07 號戰車', null); } dry = Math.min(dry, 0); return; } if (dry > 90 || !g.rpg.own || p.dead) return; dry += dt; if (dry < 3) return; dry = 99; let q = g.items.list.filter(i => i.type === 'rocket').sort((a, c) => Math.hypot(a.x - p.pos.x, a.z - p.pos.z) - Math.hypot(c.x - p.pos.x, c.z - p.pos.z))[0]; if (!q) { const [x, z] = CRATES[k++ % 2]; q = m.pickup({ type: 'rocket', x, z, n: 2 }); } m.objective('補充火箭彈', [q.x, q.z]); if (told++ < 2) cut(m, '沒彈了？標記的木箱裡還有。', 2.4); });
}
/** 水面：走近才映出天空和樹 */
function pond(m) {
  const g = m.g, p = g.player; g.mirror ??= new Mirror(g, POND[2]); g.mirror.show(true, false); each(m, () => { if (!g.mirror.lean.visible) g.level.mir.uMir.value.x = clamp((15 - flat(p.pos)) / 4, 0, 1); });
}
const flat = p => Math.hypot(p.x - POND[0], p.z - POND[1]);

export default {
  id: 'l4', ready: true, title: '枯林', chapter: '第四章', place: '療養院後山，碉堡', music: 'calm', start: [-35.5, 27.5, -60], par: 480, exposure: 15, soil: [.085, .072, .056], view: .72, arms: [1.7, 1.7, 1.15], exposureAt: [4, 1.6, -9], boss: 'tank', menu: { cam: [-3, 1.4, -9.5, -40, 2, 50], foes: [], boss: 14 },
  pickups: [['ammo', -26.6, 21.4], ['ammo', -9.9, 5.4], ['nade', .3, 2.0], ['ammo', 13.6, 3.0], ['ammo', 18.6, 3.9], ['nade', 23.0, 4.0], ['ammo', -4.6, -6.2], ['nade', -3.3, -7.9], ['ammo', 23.2, -6.6],
    ['intel', -31.0, 23.4, '搜索紀錄：第一批六人入林，無人折返。同一天夜裡，六組義眼的訊號重新上線。'], ['intel', 14.9, 3.05, '一號維修單：護目鏡已改裝濾光鏡片，配戴者看不到自己發出的光。'], ['intel', 23.95, 2.2, '母機操作須知：指揮訊號中斷時，全部單位立即停止。一號除外。一號自帶指令。']],
  /** 戰車的單程路線（tank.js 的 route，從 1 起算） */
  roads: [{ P: COME, side: t => t.z > 4.5 || t.x < -19.8 ? -2.2 : t.z > 1 ? 1.8 : undefined }, { P: LEAVE }],
  /** 畫面：任務合作時兩邊各演一次 */
  show: {
    glints, dark: m => m.flags.dark?.(), haze, timber, supply, pond, ending,
    /** 戰車開過去，地面跟著震。k 多大、r 多遠感覺得到 */
    rumble: (m, k, c, r, lo) => { const { player: p, boss: b } = m.g; each(m, () => { if (b.path && b.v > .3) p.shake(k * clamp(c - p.pos.distanceTo(b.pos) / r, lo, 1)); }); },
    /** 碉堡頂被轟了一砲 */
    rubble: m => { for (let i = 0; i < 5; i++) m.g.fx.crash(V(rnd(18.4, 23.6), .92, rnd(-1.6, 4)), .5); m.g.player.shake(.35); },
    /** 拿到火箭筒；own 只給還沒有的人 */
    rpg: (m, own) => { const R = m.g.rpg; if (!own || !R.own) R.give(2); },
    /** 剩下的綠眼一起熄滅 */
    dim: m => { for (const f of m.g.dir.list) if (!f.dead) { f.drop = false; f.t.eyes.visible = false; } },
  },
  stages: [
    { name: '林間小徑', spawn: [-35.5, 27.5, -60], async run(m, { fresh }) {
      const g = m.g, b = g.boss; m.scene('climb'); const far = g.dir.sight; g.dir.sight = 13; g.mission.items.push({ off: () => { g.dir.sight = far; } }); m.objective('沿著小徑往東北走', [-24.5, 18]); m.scene('glints', [[-20.5, 28.5, 5], [-30.5, 13.5, 8], [-17.2, 21.5, 12], [-31.6, 17.6, 14], [-16.0, 16.0, 19]]);
      if (fresh) { await m.sleep(1.4); m.say(HQ, '訊號在東北方，很近。它在移動。', 3); after(m, 7.5, () => m.say(HQ, '霧裡的綠光先別理。牠們只是在看。', 3)); }
      m.group('a', [{ kind: 'rifle', x: -25.2, z: 19.2, yaw: -30, idle: 'patrol', patrol: [[-25.4, 19.6], [-23.6, 14.6]] }, { kind: 'rifle', x: -22.4, z: 13.0, yaw: -20 }, { kind: 'rusher', x: -20.6, z: 12.0, yaw: -40, dormant: true }]);
      await m.until(() => m.zone(-26, 9, -17, 16.5) && m.alive('a') <= 1 || m.alive('a') === 0); await m.dead('a'); m.music('calm', 4); m.scene('dark'); await m.sleep(.7); m.say(HQ, '巡邏隊。代表快到了。', 2); m.objective('到小徑盡頭', [-20.8, 11.4]); await m.until(() => m.any(p => p.pos.z < 14.6 || p.pos.x > -21.4));
      // 登場：它壓過樹林，從霧裡開上土坡
      m.music(null, 1.5); b.reset(); b.armor = true; b.route(1); b.place(0); const stop = near(b, -19.7, 2.6); b.driveTo(stop, 3.1); cut(m, '停。前面有東西。', 1.8); m.scene('rumble', .014, 1.5, 30, .2); await m.until(() => b.s > stop - 8, 9); b.look = prey(m).cam; m.say(HQ, '……訊號就是那輛車。車裡沒有人。', 3); await m.until(() => b.still, 12); await m.sleep(.8);
      const { pos: q } = prey(m), at = [q.x - 5.5, g.level.terrain(q.x - 5.5, q.z + 4.5) + .3, q.z + 4.5]; b.shell(at, 1.9, .5); m.sound('st_scare', { gain: .7 }); await m.sleep(.6); cut(m, '它轉過來了。進壕溝，快！', 2); m.objective('躲進壕溝', [-16.4, 7.0]); m.music('combat', .8); let next = 3.4; each(m, dt => { const p = m.party.find(p => p.pos.y > -.9); if (b.state === 'idle' && p && (next -= dt) < 0) { next = 5; b.shell([p.pos.x + rnd(-1.6, 1.6), p.pos.y + .3, p.pos.z + rnd(1.5, 3)], 1.6, .7); } }); await m.until(() => m.any(p => p.pos.y < -1.15)); } },

    { name: '壕溝', spawn: [-17.2, 7.8, -45], async run(m) {
      const g = m.g, b = g.boss; m.scene('climb'); m.music('combat', 1); m.objective('沿壕溝往東', [-6, 2.5]); if (b.T) { m.scene('rumble', .02, 1.4, 18, .1); later((async () => { await m.until(() => b.state === 'idle', 6); b.look = null; b.driveTo(near(b, -19.1, -4.2), 2.4); await m.until(() => b.still, 8); b.route(2); b.place(0); b.driveTo(b.S[b.P.length - 1] - 1.6, 3.1); await m.until(() => b.still, 18); park(m, 27); b.armor = true; })()); } else park(m, 8, 27, 2.6); harass(m, 9); caught(m); after(m, .6, () => m.say(HQ, '貼著溝走。它聽得到，看不到。', 2.6));
      m.group('t1', [{ kind: 'rifle', x: -9.6, z: 5.1, yaw: -90, idle: 'patrol', patrol: [[-9.6, 5.1], [-11.8, 5.2]] }, { kind: 'rusher', x: -6.4, z: 3.2, yaw: -100 }]); m.group('t2', [{ kind: 'rifle', x: -3.9, z: 2.5, yaw: -90, hold: true, deaf: true }, { kind: 'rifle', x: 1.0, z: 2.7, yaw: -90 }]);
      await m.until(() => front(m) > 14.4 || m.alive('t1') === 0 && front(m) > 11.5); await m.until(() => b.state === 'idle', 4); b.shell([-3.9, .3, .72], .9, .3); m.sound('eye_on', { pos: [-4, 0, 1], gain: .4 }); await m.until(() => b.state === 'idle', 6); await m.sleep(.12); await m.show('timber', 'beamA', -4.15); g.dir.alert('t2'); after(m, .9, () => cut(m, '它連自己人都打。', 2));
      m.objective('穿過壕溝', [3.0, 5.0]); await m.until(() => front(m) > 18.6); await m.until(() => b.state === 'idle', 4); b.shell([-.2, .3, .72], .8, .3); await m.until(() => b.state === 'idle', 6); await m.sleep(.12); await m.show('timber', 'beamB', -.48);
      m.group('t3', [{ kind: 'rifle', x: 6.4, z: 5.3, yaw: -90 }, { kind: 'rusher', x: 9.2, z: 4.9, yaw: -90 }, { kind: 'rifle', x: 8.4, z: 4.46, yaw: -90, idle: 'patrol', patrol: [[8.4, 4.5], [7.2, 5.3]] }]); m.group('t4', [{ kind: 'rifle', x: 12.6, z: 2.6, yaw: -90 }, { kind: 'rusher', x: 15.0, z: 2.5, yaw: -90 }, { kind: 'rifle', x: 16.0, z: 2.2, yaw: -90 }]); await m.until(() => front(m) > 24.4);
      later(m.until(() => front(m) > 29.5 && m.alive('t3') <= 1).then(async () => { if (m.zone(11.5, .5, 30, 6)) return; m.group('back', [{ kind: 'rusher', x: -3, z: -6.4, yaw: 0, awake: true }, { kind: 'rusher', x: -2.6, z: -8.0, yaw: 0, awake: true }]); cut(m, '後面。牠們從支溝下來了。', 2); })); m.say(HQ, '前面是碉堡。舊檔案上標著反戰車器材。', 3); m.objective('進入碉堡', [16.4, 2.5]);
      await m.until(() => front(m) > 38.5 && m.alive('t4') === 0 || m.zone(17.3, -2.4, 25, 5.6)); } },

    { name: '碉堡', spawn: [12.4, 2.5, -90], async run(m, { resumed }) {
      const g = m.g; m.scene('climb'); const b = park(m, 134); b.armor = true; m.objective('清空碉堡', [18.4, 2.5]); const leash = [15.6, -2.5, 24.4, 5.6]; m.group('k', [{ kind: 'heavy', x: 21.8, z: 2.2, yaw: -90, leash }, { kind: 'rifle', x: 19.0, z: -1.5, yaw: -40, leash }, { kind: 'rifle', x: 23.2, z: 4.4, yaw: -110, leash }, { kind: 'rusher', x: 23.6, z: -1.4, yaw: -90, dormant: true }]); const n = m.alive('k');
      if (resumed) m.music('combat', 1); await m.until(() => m.zone(16.6, -2.6, 25, 5.8) || m.alive('k') < n); g.dir.alert('k'); m.music('combat', .6); cut(m, '重裝型守門。打頭。', 2); await m.dead('k'); m.music('calm', 3); await m.sleep(.9); m.say(HQ, '長木箱，綠色的。就是那個。', 2.4);
      m.objective('拿起火箭筒', [21, 4.45, -.75]); after(m, 1.4, () => { b.driveTo(S(g, 143), 2.4); later(m.until(() => b.v < .05 && b.stop === undefined, 9).then(() => { b.shell([20.9, .5, -2.9], 1.4, .2); return m.until(() => b.state === 'idle', 8); }).then(() => { m.sound('rubble', { pos: [20.9, .9, 0] }); m.flash('rubble'); })); });
      await m.used({ at: [21, -.72, 4.45], r: 2, label: '拿起火箭筒', hold: .7 }); m.sound('pickup_item'); m.show('rpg'); m.music(null, 2); await m.sleep(1.4); m.say(HQ, '正面打不穿。打側面，最好是車尾。', 3); m.say(HQ, '打中綠眼，它會癱一下。', 2.4); m.objective('從東側出口上去', [25.3, 0]); await m.until(() => m.zone(24.8, -1.4, 28.8, 1.6)); } },

    { name: '母機', spawn: [25.4, 0, -90], async run(m) {
      const g = m.g, b = g.boss; m.scene('climb'); m.show('rpg', true); m.objective('爬上空地', [27.4, -4.4]); m.scene('supply'); b.reset(); await m.until(() => m.any(p => p.pos.z < -2.2) || m.zone(-22, -34, 24, -3)); b.place(S(g, 92), 2.7); b.engage(); b.next = 8.5; m.scene('haze', 17, .030, 7); m.sound('wind_gust', { gain: .9 }); after(m, 13, () => { if (!b.dead) reinforce(m, 'r0', ['rifle', 'rifle']); }); m.music('boss', .6); m.sound('st_boss'); m.objective('擊毀 07 號戰車', null); after(m, 1.2, () => m.say(HQ, '它在等你。', 1.6));
      b.onPhase = n => { cut(m, n === 1 ? '打穿了。它在叫人。' : '引擎起火。再來一發。', 2.2); reinforce(m, 'r' + n, n === 1 ? ['rifle', 'rusher', 'rifle', 'rusher'] : ['rusher', 'heavy', 'rifle', 'rusher']); }; await m.until(() => b.dead); m.music(null, .6); g.freeze?.(.05); await m.sleep(.6); m.scene('haze', g.level.meta.fog.near, g.level.meta.fog.k, 3.4); await m.sleep(3.5); } },

    { name: '水面', spawn: [6.5, -13.2, 20], async run(m, { resumed }) {
      const g = m.g; m.scene('climb'); if (resumed) { park(m, 26).kill(); m.music(null, 1); }
      // 指揮訊號斷了：剩下的綠眼一起熄滅，人直接倒下
      const L = g.dir.list.filter(f => !f.dead); m.objective('', null); m.sound('eye_off', { gain: 1 }); m.flash('dim'); for (const f of L) { f.die(V(rnd(-1, 1), 0, rnd(-1, 1)).normalize(), 'body', 12); } await m.sleep(1.8); m.say(HQ, '……全部熄了。', 2.2); await m.sleep(3); m.sound('wind_gust', { gain: .8 }); m.say(HQ, '清點訊號。二百三十九組，全部離線。', 3.4); await m.sleep(4.2); m.say(HQ, '還有一組在線上。很近。', 3); m.objective('往訊號走', [POND[0], POND[1] + 3.2]);
      m.scene('pond'); await m.until(() => m.any(p => flat(p.pos) < 4.3)); m.objective('', null); const { pos: q } = m.near(...POND); await m.scene('ending', Math.atan2(q.x - POND[0], q.z - POND[1])); } },
  ],
};
/** 結尾：鏡頭走到水邊、低頭。水裡的自己先是黑影，然後亮起兩點綠光。a 是先走到水邊的人在哪個方向；兩個人各看各的倒影，字幕和聲音都在自己這邊放 */
async function ending(m, a) {
  const g = m.g, M = g.mirror; m = m.now; g.match?.finale(); const c0 = g.e.cam.position.clone(), q0 = g.e.cam.quaternion.clone(), yaw = a + PI, E = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), pos = V(), to = V(POND[0] + Math.sin(a) * 2.55, POND[2] + 1.42, POND[1] + Math.cos(a) * 2.55), P = M.pose; let t = 0, look = -24, want = -24, bend = 0;
  M.show(true); g.fx.torch = false; g.setCine((cam, dt) => { t += dt; const k = clamp(t / 2.6, 0, 1), s = k * k * (3 - 2 * k); look = damp(look, want, 1.15, dt); bend = damp(bend, want < -50 ? 1 : 0, 1.15, dt); const r = lerp(2.55, P.r, bend); pos.set(POND[0] + Math.sin(a) * r, lerp(to.y, POND[2] + P.h, bend) + Math.sin(t * 1.5) * .008, POND[1] + Math.cos(a) * r); E.set((look + Math.sin(t * .9) * .4) * PI / 180, a + Math.sin(t * .63) * .006, Math.sin(t * .71) * .004); q.setFromEuler(E); cam.position.lerpVectors(c0, pos, s); cam.quaternion.slerpQuaternions(q0, q, s); cam.fov = lerp(52, P.fov, bend); g.level.mir.uMir.value.y = bend * P.gain; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); M.place(cam, yaw, dt); });
  await m.sleep(2.2); m.say(HQ, '很好，冷光一號。', 2.6); await m.sleep(3.1); m.say(HQ, '低頭，看一下水面。', 3.2); await m.sleep(.9); want = P.pitch; const drip = k => { const r = P.r - .16, x = POND[0] + Math.sin(a + .06) * r, z = POND[1] + Math.cos(a + .06) * r; M.drop(x, z, k); m.sound('drip', { pos: [x, POND[2], z], gain: 1.6 }); }; await m.sleep(2.9); drip(.011); await m.sleep(2.3); M.eyes(true); m.sound('eye_on', { gain: 1.2 }); await m.sleep(.6); m.sound('st_scare', { gain: .5 }); await m.sleep(1.6); drip(.007); await m.sleep(3.2); g.fadeTo = 0; m.sound('eye_off', { gain: 1 }); await m.sleep(2.4);
}
