import * as THREE from 'three';
import { HQ, later, after, each, cut, regroup } from './common.js';
import { sniper, come } from './l2.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), { clamp, damp, lerp } = THREE.MathUtils, PI = Math.PI;
/** 屋頂高度；電梯車廂的位移（樓下那個搬到樓上那個，兩個車廂一模一樣） */
const RF = 14, LIFT = [-17.3, RF, -19.1], CALL = [35.0, 1.35, -6.9], CAB = [32, -9.8, 34.6, -7.25], TOWER = [-9, -18.5], SWITCH = [-9, 15.1, -15.95];
/** 三座饋線箱（位置跟 tools/level/l5.py 的 FEED 同一份） */
const FEED = { feed1: [-18.4, RF + .8, -9.4], feed2: [1.6, RF + .8, -9.0], feed3: [-17.6, RF + .8, -28.6] }, NAMES = Object.keys(FEED);
/** 增援從哪裡冒出來：雨巷口、街兩頭、屋頂的暗處 */
const WEST = [[-18.6, 4.6], [-18.8, -4.4], [-22, 3.8]], EAST = [[20.8, -4.6], [20.6, 4.4], [17.6, 4.2]], STREET = [[20.8, -3.6], [20.6, 3.8], [18.4, .4]], ROOF = [[-18.8, -26.4], [2.9, -26.2], [-18.9, -18.0], [2.6, -11.2], [-10.6, -28.6], [12, -23.6], [16, -23.2], [11.4, -9.0]];
/** 架上的綠眼：x、z、高度、朝哪邊（+1 朝南） */
const RACK = [[24.0, -6.6, 1.52, 1], [25.2, -6.6, 1.12, 1], [26.4, -6.6, 1.55, 1], [27.6, -6.6, 1.50, 1], [24.0, 6.6, 1.5, -1], [25.2, 6.6, 1.55, -1], [26.4, 6.6, 1.14, -1], [27.6, 6.6, 1.52, -1], [27.6, 6.6, 1.92, -1], [25.2, -6.6, 1.9, 1]];

// ------------------------------------------------------------ 燈
/** 全街熄燈，只剩那隻眼睛 */
const eyeOnly = g => { for (const o of g.level.meshes) if (o.userData.cell === 'S3' && o.userData.mat === 'sign_ad') o.material.uniforms.uEmi.value.setScalar(8); };
const mesh = (g, cell, mat, k) => { for (const o of g.level.meshes) if (o.userData.cell === cell && o.userData.mat === mat) { const u = o.material.uniforms.uEmi.value, on = g.level.meta.emi[mat].on; u.set(on[0] * k, on[1] * k, on[2] * k); } };
/** 眨眼：sec 秒後復電 */
function blink(m, sec) {
  const g = m.g; if (m.late) return; g.flick = null; g.level.setState('base'); eyeOnly(g); m.sound('eye_off', { gain: 1.1 }); m.sound('groan_metal', { pos: [2, 8, 0], gain: .7 });
  const l = { p: V(19.5, 6.2, 0), c: [.22, 1, .42], k: 0, r: 34, d: 1e9, t: 0, keep: true }; g.fx.lights.push(l); g.mission.items.push({ off: () => { l.d = 0; } }); each(m, (dt, t) => { l.k = t < sec ? 16 * g.e.S.uInvEv.value * (.92 + .08 * Math.sin(t * 9)) : 0; if (t >= sec) l.d = 0; }); after(m, sec, () => g.powerUp(1.1));
}
/** 開場：黑畫面，聽完兩句才睜眼 */
function wake(m) { const g = m.g; if (m.late) return; g.fade = 0; g.fadeTo = 0; g.mission.items.push({ off: () => { g.fadeTo = 1; } }); after(m, 5.2, () => { m.sound('eye_on', { gain: 1 }); g.fadeTo = 1; }); }
/** 發光的眼睛（只有兩點光）。list＝[x, 高度, z, 朝向（弧度）, 第幾秒亮]；near 以內會熄掉 */
function eyes(m, list, near = 0, far = .035) {
  const g = m.g, d = V(), E = list.map(([x, y, z, a, t]) => ({ p: V(x, y, z), a, t, k: 0, lit: false, off: false, blink: rnd(2, 6) })); let w = 0;
  each(m, (dt, t) => {
    const c = g.e.cam.position, f = g.e.S.uInvEv.value, draw = (w += dt) > .033; if (draw) w = 0;
    for (const e of E) {
      const L = d.subVectors(c, e.p).length(); if (!e.lit && t > e.t) { e.lit = true; m.sound('eye_on', { pos: e.p, gain: .7 }); } if (near && e.lit && !e.off && L < near) { e.off = true; m.sound('eye_off', { pos: e.p, gain: .7 }); }
      e.blink -= dt; if (e.blink < -.12) e.blink = rnd(2.5, 8); e.k = damp(e.k, e.lit && !e.off && e.blink > 0 ? 1 : 0, e.blink > 0 ? 8 : 40, dt); if (!draw || e.k < .03) continue;
      const s = .010 + L * .0015, b = e.k * Math.exp(-L * far), q = { life: .036, add: 1, f: 14, a: .95, soft: .02, hold: .98 }; for (const o of [-.033, .033]) g.fx.add({ ...q, x: e.p.x + Math.cos(e.a) * o, y: e.p.y, z: e.p.z - Math.sin(e.a) * o, s0: s, s1: s, c: [.8 * f * b, 24 * f * b, 12 * f * b] }); g.fx.add({ ...q, x: e.p.x, y: e.p.y, z: e.p.z, s0: s * 5, s1: s * 5, c: [0, 1.2 * f * b, .6 * f * b] });
    }
  });
}
// ------------------------------------------------------------ 電梯
/** 電梯往上：抖動和馬達聲。到了就把人平移到樓上那個車廂，視角不動 */
function ride(m) { const g = m.g; if (m.late) return; const h = g.audio.loop('steam_loop', { pos: [33.3, 2.5, -8.5], gain: .3, rate: .5 }), p = g.player; g.mission.items.push({ off: () => h?.stop(.4) }); each(m, () => { p.trauma = Math.max(p.trauma, .10); }); }
function hoist(m) { const p = m.g.player; if (p.pos.y > 5 || p.pos.x < CAB[0] - .2 || p.pos.x > CAB[2] + .2 || p.pos.z > CAB[3] + .3) return; p.pos.x += LIFT[0]; p.pos.y += LIFT[1]; p.pos.z += LIFT[2]; p.sync(); m.g.e.first = true; p.shake(.3); }
// ------------------------------------------------------------ 燈塔
/** 打壞一座饋線箱：火花、煙，塔上的光少一截。left＝還剩幾座 */
function feed(m, n, left) {
  const g = m.g, at = FEED[n]; mesh(g, 'R2', 'emi_sig', left / 3); mesh(g, 'R2', 'sign_neon', left ? .35 + .2 * left : 0); if (m.late) return; m.sound('explosion_near', { pos: at, gain: .7 }); m.sound('spark', { pos: at }); g.fx.emit('spark', at, { sec: 2.2, next: 0 }); g.fx.emit('smoke', [at[0], at[1] + .5, at[2]], { r: .16, k: .7, sec: 12 }); g.fx.light(V(...at), [1, .7, .3], 18 * g.e.S.uInvEv.value, 9, .4, true); g.player.shake(.3);
  const s = 'on'; g.flick = { t: 0, sec: 1, at: [[.02, 'base'], [.12, s], [.2, 'base'], [.42, s]] }; after(m, .5, () => { mesh(g, 'R2', 'emi_sig', left / 3); mesh(g, 'R2', 'sign_neon', left ? .35 + .2 * left : 0); });
}
/** 整座城熄掉 */
const dark = m => { m.g.lightsOut(); mesh(m.g, 'R2', 'emi_sig', 0); };
const dim = m => { for (const f of m.g.dir.list) if (!f.dead) { f.drop = false; f.t.eyes.visible = false; } };

/** 第五章：不夜城。雨巷 → 不夜街 → 借物行 → 屋頂 → 燈塔 → 熄燈。 */
export default {
  id: 'l5', ready: true, title: '不夜城', chapter: '第五章', place: '新港區，三十一街', music: 'calm', power: 'on', start: [-31.2, 24.4, 0], par: 520, exposure: 8.5, exposureAt: [-12, 1.6, .5], menu: { cam: [-3.4, 1.45, .4, -88, 4, 56], foes: [{ kind: 'rifle', x: 3.4, z: -1.0, yaw: -84, aim: .1 }] },
  emit: [{ kind: 'drip', at: [-30.4, 6.0, 20.2] }, { kind: 'drip', at: [-32.2, 5.4, 12.8] }, { kind: 'drip', at: [-26.0, 5.6, 3.0] }, { kind: 'drip', at: [-9.6, 3.4, 5.2] }, { kind: 'drip', at: [1.6, 5.4, 2.2] }, { kind: 'drip', at: [33.0, 3.9, 3.4] }, { kind: 'steam', at: [-32.7, .15, 17.2], dir: [1, .8, 0], r: .14, k: .35 }, { kind: 'steam', at: [-3.2, .05, 1.8], dir: [.1, 1, 0], r: .2, k: .45 }, { kind: 'steam', at: [12.2, .05, .4], dir: [0, 1, .1], r: .2, k: .4 }],
  pickups: [['ammo', -30.2, 15.4], ['nade', -32.4, 9.9], ['ammo', -21.6, 4.9], ['ammo', -16.8, 4.9], ['nade', -10.4, 4.6], ['ammo', 3.9, -4.9], ['ammo', 10.4, -4.9], ['nade', 18.0, 4.9], ['ammo', 29.4, -5.9], ['ammo', 31.2, 4.6], ['nade', 36.2, -3.4], ['ammo', 35.8, 6.3], ['ammo', 20.6, -23.4], ['nade', 11.4, -8.4], ['ammo', 8.6, -16.9], ['ammo', 2.9, -17.2], ['ammo', -12.6, -9.6], ['nade', -18.9, -21.6], ['ammo', -5.6, -28.8], ['ammo', 3.0, -23.0],
    ['intel', -32.5, 19.3, '領用登記：一號，傍晚借出。備註欄：前四次都有歸還，不用催。'], ['intel', 28.4, .3, '借物行價目表：義眼一組，附身體，按夜計費。逾期未還者，由燈塔叫回。'], ['intel', -11.6, -26.6, '塔台值班表：值班人員，無。發話人員，無。三年來都是錄音自己接自己。']],
  aims: { feed1: '饋線箱', feed2: '饋線箱', feed3: '饋線箱' },   // 電腦隊友可以幫忙打的東西
  show: {
    blink, wake, eyes, ride, hoist, feed, dark, dim, ending, racks: m => eyes(m, RACK.map(([x, z, y, s], i) => [x, y, z, s > 0 ? 0 : PI, 1 + i * .45]), 1.5, .06),
    /** 遠處樓頂上的眼睛：不是敵兵，只是在看 */
    watch: m => eyes(m, [[-17.5, 12.8, 9.4, PI, 3], [-7.4, 12.8, 8.2, PI, 6], [3.2, 12.8, 9.0, PI, 7.5], [15.8, 12.8, 8.6, PI, 10], [19.4, 12.8, 9.6, PI, 12]], 0, .03),
  },
  stages: [
    { name: '雨巷', spawn: [-31.2, 24.4, 0], async run(m, { fresh }) {
      const g = m.g; if (fresh) { m.scene('wake'); await m.sleep(.5); m.say(HQ, '領用登記。護目鏡完好，可再次借出。', 2.6); m.say(HQ, '一號，傍晚借出。', 1.8); await m.sleep(5.6); after(m, .6, () => { m.say(HQ, '義眼的訊號又出現了。這次在城裡。', 2.8); m.say(HQ, '新港區。往前走，別看招牌。', 2.4); }); }
      m.objective('穿過雨巷', [-31.2, 7.4]); m.group('a', [{ kind: 'rifle', x: -31.4, z: 10.6, yaw: 0, idle: 'patrol', patrol: [[-31.4, 10.6], [-30.9, 13.4]] }, { kind: 'rusher', x: -30.3, z: 7.4, yaw: -20, dormant: true }]);
      await m.until(() => m.alive('a') <= 1 || m.zone(-34, 1, -20, 11)); m.group('a2', [{ kind: 'rifle', x: -25.4, z: 4.0, yaw: -80 }, { kind: 'rusher', x: -22.2, z: 3.0, yaw: -90, dormant: true }, { kind: 'rifle', x: -21.6, z: 4.6, yaw: -90 }]);
      await m.until(() => !m.alive('a'), 30); m.objective('到大街上', [-20.6, 3.8]); await m.until(() => m.alive('a2') === 0 || m.zone(-21, -6, 22, 6)); await m.until(() => !m.alive('a2'), 30); m.music('calm', 4); await m.sleep(.7); m.say(HQ, '前面就是大街。', 1.6); await m.until(() => m.any(p => p.pos.x > -22.4)); } },

    { name: '不夜街', spawn: [-21.8, 3.8, -90], async run(m) {
      const g = m.g; m.objective('沿著大街往東', [20.6, 0]); after(m, 1.2, () => { m.say(HQ, '整條街都亮著，一個人也沒有。', 2.6); m.say(HQ, '看板上那隻眼睛，別跟它對看。', 2.6); });
      m.group('b1', [{ kind: 'rifle', x: -9.4, z: -2.8, yaw: -84, idle: 'patrol', patrol: [[-9.4, -2.8], [-10.4, 1.0]] }, { kind: 'rifle', x: -5.4, z: 1.9, yaw: -90 }, { kind: 'rusher', x: -8.6, z: 4.8, yaw: -110, dormant: true }]);
      await m.until(() => m.alive('b1') <= 1 || m.any(p => p.pos.x > -8 && p.pos.z > -7 && p.pos.y < 4)); m.group('b2', [{ kind: 'rifle', x: 6.8, z: 1.6, yaw: -90 }, { kind: 'rifle', x: 4.6, z: -2.2, yaw: -90 }]); const s = m.spawn({ kind: 'sniper', group: 'b2', x: 19.7, z: -4.2, yaw: -90, hold: true, awake: true }); sniper(m, s, [[19.7, -4.2], [19.9, 4.0], [16.0, 3.6], [15.6, -4.6]]); after(m, 1.6, () => m.say(HQ, '街尾有一把長槍。找紅光。', 2.2));
      await m.dead('b1'); await m.until(() => m.alive('b2') <= 1 || m.any(p => p.pos.x > 1 && p.pos.y < 4), 60);
      // 眨眼：整條街熄掉，只剩那隻眼睛和牠們的眼睛
      m.music(null, .5); m.scene('blink', 11); await m.sleep(1.1); cut(m, '別動。看綠光。', 1.8); await m.sleep(1.4); m.music('combat', .6); come(m, 'b3', 'rusher', WEST); await m.sleep(.9); come(m, 'b3', 'rusher', EAST); await m.sleep(1.4); come(m, 'b3', 'rusher', EAST); await m.sleep(1.2); if (m.g.dir.alive() < 5) come(m, 'b3', 'rusher', WEST);
      await m.sleep(6.6); cut(m, '不是停電。是它眨了一下眼。', 2.6); await m.sleep(1); come(m, 'b3', 'heavy', EAST, [13.6, .8]); await m.until(() => !m.alive('b2') && !m.alive('b3'), 34); m.music('calm', 4); await m.sleep(1); m.show('gate', 'shop', { dy: 2.72, sec: 2.6 }); m.sound('door_metal_open', { pos: [22, 1.4, 0] }); m.objective('進借物行', [23, 0]); m.say(HQ, '看板底下那間店。門替你開了。', 2.4); await m.until(() => m.zone(18.6, -3, 30, 3)); } },

    { name: '借物行', spawn: [19.6, .4, -90], async run(m, { resumed }) {
      const g = m.g; if (resumed) m.show('gate', 'shop', { dy: 2.72, sec: .01 }); m.objective('找到往上的電梯', [33.3, -6.4]); m.scene('racks'); after(m, .8, () => m.say(HQ, '借物行。去屋頂的電梯在倉庫後面。', 2.6));
      m.group('c', [{ kind: 'rifle', x: 29.3, z: -1.4, yaw: -90 }, { kind: 'rusher', x: 28.4, z: 5.2, yaw: -120, dormant: true }, { kind: 'rifle', x: 33.6, z: 1.6, yaw: -80 }, { kind: 'rifle', x: 34.8, z: -3.4, yaw: -60 }]);
      later(m.until(() => m.zone(23.4, -7, 30, 7)).then(() => { m.say(HQ, '架上每一副都登記過。別碰，還沒輪到牠們。', 3); })); await m.until(() => m.alive('c') <= 1 || m.zone(31, -7, 37, 7)); await m.until(() => !m.alive('c'), 25); m.objective('呼叫電梯', [CALL[0], CALL[2], CALL[1]]); await m.used({ at: CALL, r: 1.8, label: '呼叫電梯', hold: .9 }); m.sound('ui_confirm', { pos: CALL }); m.sound('door_locked', { pos: CALL });
      m.say(HQ, '電梯在頂樓，下來要一點時間。', 2.2); m.say(HQ, '街上的聽到了。守住倉庫。', 2); m.objective('守到電梯下來', null); m.music('combat', .8); let v = 0, stop = false; each(m, dt => { if (stop) return; v = Math.min(1, v + dt / 46 * (g.dir.alive() ? 1 : 1.8)); m.boss(`電梯　${v >= 1 ? '到了' : Math.ceil((1 - v) * 12) + ' 樓'}`, v); });
      await m.sleep(2.6); come(m, 'd', 'rifle', STREET, [26.6, -.6]); await m.sleep(.8); come(m, 'd', 'rusher', STREET); await m.sleep(1); come(m, 'd', 'rifle', STREET, [28.6, 3.6]); await m.until(() => v > .42 && m.alive('d') <= 2 || v > .7); come(m, 'd', 'rusher', STREET); await m.sleep(.6); come(m, 'd', 'rusher', STREET); await m.sleep(1.6); come(m, 'd', 'heavy', STREET, [27.4, -4.6]);
      await m.until(() => v >= 1); stop = true; m.boss(null); m.sound('st_done'); m.show('gate', 'lift1', { dx: -1.66, sec: 1.5 }); m.sound('door_metal_open', { pos: [33.3, 1.3, -7.1] }); cut(m, '到了。進電梯。', 1.8); m.objective('進電梯', [33.3, -8.5]); await m.until(() => m.zone(CAB[0], CAB[1], CAB[2], CAB[3] - .15)); await regroup(m, [33.3, -8.6, 180], CAB, 8);
      m.show('gate', 'lift1', { shut: 1.3 }); m.sound('door_metal_close', { pos: [33.3, 1.3, -7.1] }); m.objective('', null); m.music(null, 2); await m.sleep(1.5); m.scene('ride'); await m.sleep(1); m.say(HQ, '你的訊號變強了，一號。', 2.4); m.say(HQ, '頂樓有一座塔。牠們全都朝著它睡。', 2.8); await m.sleep(7.4); m.flash('hoist'); m.sound('door_locked', { gain: .6 }); await m.sleep(.6); } },

    { name: '屋頂', spawn: [16, -27.5, 180], async run(m) {
      const g = m.g; await m.sleep(.7); m.show('gate', 'lift2', { dx: -1.66, sec: 1.5 }); m.sound('door_metal_open', { pos: [16, RF + 1.3, -26.2] }); m.scene('watch'); m.music('calm', 3); await m.sleep(1); m.say(HQ, '上面沒有人。出來吧。', 1.8); m.objective('過天橋，到塔那邊', [9.6, -18]);
      m.group('e', [{ kind: 'rifle', x: 12.0, z: -14.6, yaw: 30, deaf: true }, { kind: 'rifle', x: 18.6, z: -15.4, yaw: -10, deaf: true }, { kind: 'rusher', x: 19.6, z: -22.4, yaw: -60, dormant: true }]); await m.until(() => m.any(p => p.pos.y > 5 && p.pos.z > -25.2) || m.alive('e') < 3); g.dir.alert('e'); m.music('combat', .6); await m.sleep(1.2); cut(m, '……那是舊資料。', 1.8);
      await m.until(() => m.alive('e') === 0, 40); const POST = [[2.7, -12.6], [2.7, -22.4], [2.6, -24.6]], s = m.spawn({ kind: 'sniper', group: 'e2', x: 2.7, z: -12.6, yaw: 90, hold: true, awake: true }); sniper(m, s, POST); await m.sleep(.8); m.say(HQ, '對面有長槍。', 1.4); await m.sleep(2); come(m, 'e2', 'rusher', [[15.4, -8.4], [20.6, -9.0], [11.2, -9.2]]); await m.until(() => m.alive('e2') === 0 || m.any(p => p.pos.y > 5 && p.pos.x < 10.4));
      m.group('e3', [{ kind: 'rusher', x: 4.8, z: -18.6, yaw: 90, dormant: true }, { kind: 'rifle', x: 2.0, z: -17.6, yaw: 90 }]); m.objective('過天橋，到塔那邊', [2.4, -18]); await m.until(() => m.any(p => p.pos.y > 5 && p.pos.x < 9)); m.music(null, 2); cut(m, '一號，停下來。', 1.6); m.say(HQ, '再往前沒有你的任務。這是命令。', 2.8); await m.until(() => m.any(p => p.pos.y > 5 && p.pos.x < 3.4)); await m.dead('e3'); } },

    { name: '燈塔', spawn: [3.0, -18, 90], async run(m) {
      const g = m.g, left = new Set(NAMES), hp = Object.fromEntries(NAMES.map(n => [n, 330])); let end = false; m.show('gate', 'lift2', { dx: -1.66, sec: .01 }); const bar = () => m.boss('燈塔', NAMES.reduce((a, n) => a + Math.max(0, hp[n]), 0) / 990), close = () => { const p = g.player.pos; return [...left].sort((a, b) => Math.hypot(FEED[a][0] - p.x, FEED[a][2] - p.z) - Math.hypot(FEED[b][0] - p.x, FEED[b][2] - p.z))[0]; };
      m.music('boss', .6); m.sound('st_boss'); m.say(HQ, '你找的訊號源，一直在跟你說話。', 2.8); m.say(HQ, '放下槍。我熄了，你也會熄。', 2.6); bar(); const aim = () => { const n = close(); if (n) m.objective(`打掉饋線箱　${4 - left.size}／3`, [FEED[n][0], FEED[n][2], FEED[n][1]]); }; aim();
      const calm = n => m.until(() => m.alive('w') <= n, 25);   // 上一波還沒清完就不疊人
      const wave = [async () => { m.group('w', [{ kind: 'rifle', x: -5.4, z: -13.4, yaw: 80, awake: true }, { kind: 'rifle', x: -4.4, z: -25.4, yaw: 80, awake: true }]); await m.sleep(6); await calm(1); come(m, 'w', 'rusher', ROOF); },
        async () => { cut(m, '你關掉的是路燈。別再碰了。', 2.4); await m.sleep(2); await calm(1); for (const k of ['rusher', 'rifle']) { come(m, 'w', k, ROOF, k === 'rifle' ? [-6.6, -10.8] : undefined); await m.sleep(.8); } },
        async () => { cut(m, '二百四十組都是我叫醒的。你也是。', 2.8); await m.sleep(2); await calm(1); come(m, 'w', 'heavy', ROOF, [-12.4, -16.2]); await m.sleep(3); await calm(1); come(m, 'w', 'rifle', ROOF, [-3.6, -21.2]); },
        async () => { cut(m, '沒有我，誰告訴你往哪裡走？', 2.6); await m.sleep(1.5); await calm(1); for (const k of ['rusher', 'rusher']) { come(m, 'w', k, ROOF); await m.sleep(.8); } }];
      for (const n of NAMES) m.onHit(n, d => { if (!left.has(n)) return; hp[n] -= d; bar(); if (hp[n] > 0) return; hp[n] = 0; left.delete(n); m.onHit(n, null); m.show('feed', n, left.size); bar(); aim(); send(3 - left.size); });
      let line = Promise.resolve(); const send = i => later(line = line.then(() => end ? 0 : wave[i]())); send(0); each(m, (dt, t) => { if (!end && left.size && Math.floor(t / 2) !== Math.floor((t - dt) / 2)) m.mark(FEED[close()] ?? null); }); await m.until(() => !left.size); await m.sleep(.6); m.boss(null); m.objective('按住總開關，關掉燈塔', [SWITCH[0], SWITCH[2], SWITCH[1]]); after(m, 2.6, () => m.say(HQ, '一號。你會想念我的。', 2.4)); end = true; await m.used({ at: SWITCH, r: 2, label: '關掉燈塔', hold: 2.6 }); m.sound('door_metal_close', { pos: SWITCH }); } },

    { name: '熄燈', spawn: [-9, -14.4, 0], async run(m, { resumed }) {
      const g = m.g, L = g.dir.list.filter(f => !f.dead); m.objective('', null); m.boss(null); m.music(null, .3); g.freeze?.(.05); m.show('dark'); m.sound('eye_off', { gain: 1.3 }); m.sound('groan_metal', { pos: [TOWER[0], RF + 8, TOWER[1]], gain: 1 }); m.flash('dim'); for (const f of L) f.die(V(rnd(-1, 1), 0, rnd(-1, 1)).normalize(), 'body', 12); await m.sleep(resumed ? 1.5 : 2.6); m.say(HQ, '一號……回……', 1.8); await m.sleep(2.4); m.sound('radio_down', { gain: 1 }); m.sound('wind_gust', { gain: .8 }); await m.sleep(3.2); m.objective('到屋頂邊緣，往下看', [-1, -7.4]); await m.until(() => m.zone(-5.4, -9.2, 3.4, -6.4) || m.zone(-3.2, -9.8, 3.4, -6.4)); m.objective('', null); await m.scene('ending'); } },
  ].map((s, i) => ({ ...s, run(m, o) { m.show('climb'); return s.run(m, o); } })),
};

/** 結尾：先看見自己。黑掉的城前面，站著一個人，兩點綠光亮起來；再從他的眼睛往下看，街上的眼睛一對一對抬起頭。兩個人各看各的 */
async function ending(m) {
  const g = m.g; m = m.now; g.match?.finale(); g.fx.torch = false; g.dir.blind = true; const L = g.level, open = L.meta.open, t = g.dir.kit.create({ variant: 'rifle', seed: 7 }), at = V(-1, RF, -7.15), still = V(), aim = V(-1, RF + 1.1, -1), head = V(-1, RF + 1.58, -7.05); t.root.position.copy(at); t.root.rotation.y = 0; t.root.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); t.eyes.visible = false; g.e.scene.add(t.root);
  L.meta.open = true; g.mission.items.push({ off: () => { L.meta.open = open; t.dispose(); } }); let k = 0, shot = 0, c = 0; const pos = V(), look = V(), q = new THREE.Quaternion(), M = new THREE.Matrix4(), up = V(0, 1, 0);
  g.setCine((cam, dt) => { k += dt; c += dt; t.update(Math.max(dt, .001), { vel: still, aim, aiming: 0, crouch: 0, alert: .5 }); const s = clamp(c / (shot ? 11 : 9), 0, 1), e = s * s * (3 - 2 * s); if (!shot) { pos.set(lerp(1.5, -.55, e), RF + lerp(2.15, 1.62, e), lerp(-2.6, -5.35, e)); look.copy(head).setY(RF + lerp(1.3, 1.52, e)); } else { pos.set(-1 + Math.sin(k * .5) * .02, RF + 1.62 + Math.sin(k * 1.4) * .01, lerp(-6.3, -5.2, e)); look.set(pos.x + lerp(-.6, .6, e), 0, lerp(1.5, 5, e)); }
    M.lookAt(pos, look, up); q.setFromRotationMatrix(M); cam.position.copy(pos); cam.quaternion.copy(q); cam.fov = shot ? 60 : lerp(44, 34, e); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); });
  await m.sleep(3.6); t.eyes.visible = true; m.sound('eye_on', { gain: 1.2 }); await m.sleep(.5); m.sound('st_scare', { gain: .45 }); await m.sleep(5.4); g.fadeTo = 0; await m.sleep(.7); shot = 1; c = 0; t.root.visible = false; g.fadeTo = 1; await m.sleep(1.2);
  const N = []; for (let i = 0; i < 26; i++) { const x = rnd(-13, 13), z = rnd(-4.2, 4.6); N.push([x, 1.6, z, Math.atan2(-1 - x, -6 - z), i < 3 ? 1.2 + i * 1.3 : 4.6 + (i - 3) * .17]); } eyes(m, N, 0, .012); await m.sleep(10.4); g.fadeTo = 0; m.sound('eye_off', { gain: 1 }); await m.sleep(2.6);
}
