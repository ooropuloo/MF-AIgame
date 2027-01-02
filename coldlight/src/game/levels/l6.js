import * as THREE from 'three';
import { later, after, each, regroup, animate, about } from './common.js';
import { sniper, come } from './l2.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), { clamp, damp, lerp } = THREE.MathUtils, PI = Math.PI;
// 燈塔熄了，這一章沒有人下命令。說話的是村裡守鐘人留下的錄音。名字要直接寫在 m.say 裡，配音工具才抓得到
/** 三層地面的高度；翻板、後門、鐘的位置（跟 tools/level/l6.py 同一份） */
const Y1 = 2.4, Y2 = 4.8, TURN = [7.9, Y1, 1.0], BACK = [-4.1, Y1 + 1.1, -8.0], BELL = [-2.0, Y2 + 2.5, -24.0], RING = 420;
/** 增援從哪裡冒出來 */
const YARD = [[4.3, 39.9], [4.3, 49.0], [23.7, 38.6], [23.7, 48.2]], DOJO = [[5.0, 15.0], [22.8, 16.4], [21.2, 27.2], [5.2, 21.6], [19.4, 26.6]], LANE = [[-22.8, -10.6], [-22.8, 6.0], [-5.2, -10.8], [-5.2, 2.2]], HILL = [[-18.6, -30.4], [12.4, -30.2], [12.4, -13.8], [-18.6, -17.8], [-6, -30.6], [9.6, -16.2]];
/** 練武場的假木樁：站在樁子旁邊不動的，x、z、朝向 */
const FAKE = [[9.9, 16.6, 20], [17.2, 17.8, -60], [12.3, 24.2, -100], [19.8, 16.6, -70]];

/** 發光的眼睛（只有兩點光）。list＝[x, 高度, z, 第幾秒亮, 第幾秒熄] */
function eyes(m, list, far = .03) {
  const g = m.g, E = list.map(([x, y, z, a, b = 1e9]) => ({ p: V(x, y, z), a, b, k: 0, on: false, off: false, blink: rnd(2, 6) })), d = V(); let w = 0;
  each(m, (dt, t) => {
    const c = g.e.cam.position, f = g.e.S.uInvEv.value, draw = (w += dt) > .033; if (draw) w = 0;
    for (const e of E) {
      if (!e.on && t > e.a) { e.on = true; m.sound('eye_on', { pos: e.p, gain: .5 }); } if (!e.off && t > e.b) { e.off = true; m.sound('eye_off', { pos: e.p, gain: .6 }); }
      e.blink -= dt; if (e.blink < -.12) e.blink = rnd(2.5, 8); e.k = damp(e.k, e.on && !e.off && e.blink > 0 ? 1 : 0, e.blink > 0 ? 8 : 40, dt); if (!draw || e.k < .03) continue;
      const L = d.subVectors(c, e.p).length(), s = .010 + L * .0015, b = e.k * Math.exp(-L * far), a = Math.atan2(c.x - e.p.x, c.z - e.p.z), q = { life: .036, add: 1, f: 14, a: .95, soft: .02, hold: .98 };
      for (const o of [-.033, .033]) g.fx.add({ ...q, x: e.p.x + Math.cos(a) * o, y: e.p.y, z: e.p.z - Math.sin(a) * o, s0: s, s1: s, c: [.8 * f * b, 24 * f * b, 12 * f * b] }); g.fx.add({ ...q, x: e.p.x, y: e.p.y, z: e.p.z, s0: s * 5, s1: s * 5, c: [0, 1.2 * f * b, .6 * f * b] });
    }
  });
}
/** 村外樹蔭裡跟著走的眼睛：不打人，只是跟 */
const follow = m => eyes(m, [[3.6, 1.6, 68.2, 5], [2.4, 1.6, 63.6, 7.5], [24.6, 1.6, 67.6, 9], [25.2, 1.6, 62.8, 11]]);
/** 一陣風，揚起沙塵，燈籠全滅。sec 秒後再亮；不給就一直黑著 */
function hush(m, sec) { const g = m.g; if (m.late && sec) return; g.lightsOut(); if (m.late) return; m.sound('wind_gust', { gain: 1.2 }); m.sound('creak_wood', { gain: .8 }); const p = g.player.pos; for (let i = 0; i < 16; i++) after(m, i * .12, () => g.fx.emit('smoke', [p.x + rnd(-7, 7), p.y + rnd(.1, 1.2), p.z + rnd(-12, 4)], { r: .5, k: .35, sec: .7 })); if (sec) after(m, sec, () => g.powerUp(2.2)); }
/** 翻板：整塊牆繞著一邊轉開 */
function turn(m) { const R = new THREE.Matrix4(), p = [TURN[0], TURN[1], TURN[2] - .89]; m.sound('creak_wood', { pos: TURN, gain: 1.2 }); m.sound('door_open', { pos: TURN }); return animate(m, 'turn', 1.1, (k, M) => about(M, R.makeRotationY((1 - (1 - k) ** 2) * PI * .49), p, [0, 0, 0])); }
/** 敲到鐘：鐘身晃、聲波把灰塵震起來，越後面越大聲 */
function toll(m, n) {
  const g = m.g, at = V(...BELL); if (m.late) return; for (const r of [.5, .5 * 1.19, .5 * 1.5]) m.sound('impact_metal', { pos: BELL, gain: 1.5, rate: r }); m.sound('groan_metal', { pos: BELL, gain: .7 + n * .2, rate: .6 }); m.sound('rumble_far', { gain: .8 }); g.freeze?.(.05);
  const p = g.player.pos; g.player.shake(.3 * clamp(1.3 - Math.hypot(p.x - BELL[0], p.z - BELL[2]) / 22, .2, 1)); g.fx.light(at, [1, .8, .5], 9 * g.e.S.uInvEv.value, 12, .5, true); for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; g.fx.emit('smoke', [BELL[0] + Math.cos(a) * 2.6, Y2 + .1, BELL[2] + Math.sin(a) * 2.6], { r: .2, k: .3, sec: .5 }); }
}
/** 鐘聲底下，牠們會停一下 */
const stun = m => { for (const f of m.g.dir.list) if (!f.dead && f.kind !== 'heavy') { f.release?.(); f.wakeT = Math.max(f.wakeT || 0, 1.6); } };
const dim = m => { for (const f of m.g.dir.list) if (!f.dead) { f.drop = false; f.t.eyes.visible = false; } };

/** 第六章：無聲里。村門 → 大街 → 練武場 → 機關屋（紅樓裡）→ 後巷 → 鐘臺 → 歸還。 */
export default {
  id: 'l6', ready: true, title: '無聲里', chapter: '第六章', place: '北境深谷，無聲里', music: 'calm', power: 'on', start: [14, 70.2, 0], par: 540, exposure: 2.4, look: { sat: 1.02, tintLo: [1, .97, .96], tintHi: [1.05, 1, .95], vignette: .26, bloom: .06, ca: .0006 }, exposureAt: [14, 1.6, 46], menu: { cam: [13.6, 1.6, 63.6, 0, 7, 62], foes: [{ kind: 'rifle', x: 16.4, z: 56.6, yaw: -12, aim: .1 }] },
  emit: [{ kind: 'steam', at: [4.65, 1.6, 53.75], dir: [.08, .35, 0], n: .5 }, { kind: 'steam', at: [4.65, 1.6, 52.75], dir: [.08, .35, 0], n: .4 }],
  pickups: [['ammo', 8.4, 62.6], ['nade', 20.2, 60.0], ['ammo', 8.6, 55.6], ['ammo', 20.2, 44.4], ['nade', 20.2, 35.4], ['ammo', 8.0, 36.4], ['ammo', 6.2, 12.6], ['ammo', 19.6, 23.4], ['nade', 22.6, 17.6], ['ammo', 19.2, .8], ['ammo', 9.2, 6.8], ['nade', 19.0, -5.0], ['ammo', 6.6, -4.8], ['ammo', -2.8, 2.4], ['ammo', 12.6, -7.0], ['ammo', -5.2, -2.2], ['nade', -22.8, 2.6], ['ammo', -18.6, -5.2], ['ammo', -17.6, -13.8], ['ammo', 10.8, -13.8], ['nade', -18.6, -21.0], ['ammo', 12.6, -23.8], ['ammo', -9.0, -30.4], ['ammo', 4.4, -30.4],
    ['intel', 8.4, 57.0, '村規第一條：在里內不出聲。要緊的事敲木頭，更要緊的事寫下來。'], ['intel', 8.1, 51.2, '歸來軒的菜單背面：今晚留六碗。麵先不要下，等門口有腳步聲再下。'], ['intel', 1.0, -2.4, '出借簿，第一頁：影子一名，借與城裡。借期一夜。還的時候不說話，只把眼睛放在桌上。'], ['intel', -11.2, 2.6, '門牌背面有人刻字：出門六個，都說天亮以前回來。飯菜先溫著。']],
  aims: { bell: '鐘' },   // 電腦隊友可以幫忙敲
  show: { follow, hush, turn, toll, dim, ending },
  stages: [
    { name: '村門', spawn: [14, 70.2, 0], async run(m, { fresh }) {
      if (fresh) { await m.sleep(1.6); m.sound('radio_squelch', { gain: .8 }); m.say('錄音', '……這裡是無聲里。收得到的，就是自己人。', 3.2); m.say('錄音', '燈塔熄了，沒有人會再叫你去哪裡。要回來，就沿著燈籠走。', 4); }
      m.scene('follow'); m.objective('走進村門', [14, 54]); m.group('a', [{ kind: 'rifle', x: 12.8, z: 55.0, yaw: 0, idle: 'patrol', patrol: [[12.8, 55.0], [16.0, 56.4]] }, { kind: 'rusher', x: 18.4, z: 54.4, yaw: 0, dormant: true }]);
      await m.until(() => m.alive('a') < 2 || m.any(p => p.pos.z < 60.5)); await m.until(() => !m.alive('a'), 30); after(m, .8, () => m.say('錄音', '牠們跟在你後面，不是要打你。牠們也想回來。', 3)); await m.until(() => m.any(p => p.pos.z < 56.5)); } },

    { name: '大街', spawn: [14, 56.2, 0], async run(m) {
      const g = m.g; m.objective('沿著大街走到底', [14, 30]); m.group('b', [{ kind: 'rifle', x: 12.6, z: 44.6, yaw: 0, idle: 'patrol', patrol: [[12.6, 44.6], [16.4, 43.8]] }, { kind: 'rifle', x: 9.4, z: 40.2, yaw: 0 }, { kind: 'rusher', x: 19.4, z: 41.0, yaw: 0, dormant: true }]);
      await m.until(() => m.alive('b') <= 1 || m.any(p => p.pos.z < 45)); m.group('b2', [{ kind: 'rifle', x: 10.0, z: 31.6, yaw: 0 }, { kind: 'rifle', x: 18.2, z: 33.8, yaw: 0 }]); await m.until(() => m.alive('b') + m.alive('b2') <= 1, 60);
      // 風一吹，燈全滅：只看得到眼睛
      m.music(null, .6); m.scene('hush', 15); await m.sleep(.9); m.say('錄音', '起風了。蹲下，別出聲。', 2, true); await m.sleep(1.7); m.music('combat', .6); come(m, 'b3', 'rusher', YARD); await m.sleep(1.2); come(m, 'b3', 'rusher', YARD); await m.sleep(1.6); if (g.dir.alive() < 5) come(m, 'b3', 'rusher', YARD); await m.sleep(2.2); if (g.dir.alive() < 4) come(m, 'b3', 'rifle', YARD, [14, 37.6]);
      await m.sleep(8); await m.until(() => !m.alive('b') && !m.alive('b2') && !m.alive('b3'), 36); m.music('calm', 4); m.objective('到練武場', [14, 25.4]); await m.sleep(.6); m.say('錄音', '燈籠是數人頭用的。出去一個，點一盞。', 2.8); await m.until(() => m.any(p => p.pos.z < 27.2)); } },

    { name: '練武場', spawn: [14, 28.4, 0], async run(m) {
      const g = m.g; m.objective('穿過練武場，上石階', [14, 14]); after(m, .6, () => m.say('錄音', '練武場有六根木樁。走過去以前，先數一遍。', 3)); const L = m.group('c', FAKE.map(([x, z, yaw], i) => ({ kind: i % 2 ? 'rifle' : 'rusher', x, z, yaw, dormant: true })));
      // 靠得夠近，假的木樁才會動；一根醒了，其餘跟著醒
      await m.until(() => m.alive('c') < 4 || L.some(f => f.awake) || m.any(p => L.some(f => !f.dead && Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z) < 4.2))); m.music('combat', .5); m.sound('st_scare', { gain: .6 }); for (const f of L) if (!f.dead) { f.wake(.1); await m.sleep(.5); } m.say('錄音', '多出來的那幾根，不是木頭。', 2.2, true);
      await m.until(() => m.alive('c') <= 1, 45); const s = m.spawn({ kind: 'sniper', group: 'c2', x: 9.4, z: 12.8, yaw: 20, hold: true, awake: true }); sniper(m, s, [[9.4, 12.8], [18.8, 13.0], [21.4, 11.6], [6.8, 11.4]]); await m.sleep(1); m.say('錄音', '石階旁邊有長槍。看紅光。', 2); await m.sleep(1.6); come(m, 'c2', 'rifle', DOJO, [17.0, 19.2]); await m.sleep(.9); come(m, 'c2', 'rusher', DOJO);
      await m.until(() => m.alive('c2') <= 1, 50); come(m, 'c3', 'heavy', DOJO, [14, 18.2]); await m.until(() => !m.alive('c') && !m.alive('c2') && !m.alive('c3'), 50); m.music('calm', 4); m.objective('進機關屋', [14, 7]); m.say('錄音', '上去那一間沒有上鎖。進得去，不一定出得來。', 3); await m.until(() => m.zone(8, -6, 22, 7.2)); } },

    { name: '機關屋', spawn: [14, 9.0, 0], async run(m) {
      const g = m.g; m.objective('找出能推的那塊牆板', null); m.group('d', [{ kind: 'rifle', x: 18.4, z: -4.0, yaw: 20 }, { kind: 'rusher', x: 10.0, z: -4.6, yaw: 30, dormant: true }, { kind: 'rifle', x: 16.6, z: -4.8, yaw: 0 }]); after(m, 1, () => m.say('錄音', '這間屋子沒有第二道門。找西邊的牆，有一塊是活的。', 3.2));
      await m.until(() => m.alive('d') <= 1, 60); await m.until(() => !m.alive('d'), 30); m.objective('推開西邊的牆板', [TURN[0] + .4, TURN[2], Y1 + 1.2]); await m.used({ at: [TURN[0] + .3, Y1 + 1.2, TURN[2]], r: 1.8, label: '推牆板', hold: .8 }); m.show('turn'); await m.sleep(.9);
      m.objective('穿過裡間', [-1.6, -5.2]); m.group('e', [{ kind: 'rusher', x: 2.6, z: 5.6, yaw: 120, awake: true }, { kind: 'rifle', x: -2.6, z: 4.6, yaw: 90, awake: true }, { kind: 'rifle', x: 5.6, z: -4.2, yaw: 30, dormant: true }]); await m.until(() => m.zone(-4, -6, 7.4, 7.8)); m.say('錄音', '借影子的人，都在這張桌子上簽名。用完，要還。', 3);
      await m.until(() => m.alive('e') <= 1 || m.zone(-4, -9.8, 22, -6.2), 50); m.group('e2', [{ kind: 'rusher', x: 8.6, z: -8.2, yaw: -90, dormant: true }, { kind: 'rifle', x: 12.4, z: -8.2, yaw: -90 }]); await m.until(() => !m.alive('e'), 30); m.objective('打開後門', [BACK[0], BACK[2], BACK[1]]); await m.used({ at: [BACK[0] + .3, BACK[1], BACK[2]], r: 1.7, label: '拉開後門', hold: .8 }); m.sound('door_open', { pos: BACK }); m.show('gate', 'back', { dz: 1.62, sec: 1.1 }); m.objective('到屋外的巷子', [-6.2, -8]); await m.until(() => m.any(p => p.pos.x < -4.4)); await regroup(m, [-5.4, -8, 90], [-24, -12, -4.4, 7.8], 10); } },

    { name: '後巷', spawn: [-5.4, -8.0, 90], async run(m, { resumed }) {
      const g = m.g; if (resumed) m.show('gate', 'back', { dz: 1.62, sec: .01 }); m.objective('走上石階', [-14, -9]); m.music('combat', 1); m.group('f', [{ kind: 'rifle', x: -19.8, z: -7.4, yaw: 90 }, { kind: 'rusher', x: -11.4, z: 3.0, yaw: 150, dormant: true }]); after(m, 1, () => m.say('錄音', '最早那六個，就住這條巷子。山上刻的，就是他們。', 3));
      await m.until(() => m.alive('f') === 0, 60); await m.sleep(2); const s = m.spawn({ kind: 'sniper', group: 'f2', x: -16.0, z: -14.2, yaw: 40, hold: true, awake: true }); sniper(m, s, [[-16.0, -14.2], [-9.8, -14.4], [-18.4, -14.0]]);   // 巷子兩頭都打得到人，一批清完才來下一批
      await m.until(() => m.alive('f2') === 0, 25); come(m, 'f2', 'rusher', LANE); await m.sleep(3); await m.until(() => m.alive('f2') === 0, 20); come(m, 'f2', 'rifle', LANE, [-20.4, -3.2]);
      await m.until(() => m.alive('f') + m.alive('f2') === 0, 45); m.music('calm', 4); m.objective('上鐘臺', [-14, -14]); m.say('錄音', '上面只有一口鐘。它沒有舌，從來沒有響過。', 3); await m.until(() => m.any(p => p.pos.z < -12.6)); } },

    { name: '鐘臺', spawn: [-14, -13.4, -40], async run(m) {
      const g = m.g; let n = 0, hp = RING, end = false, ready = false; const bar = () => m.boss('鐘', (n + 1 - Math.max(0, hp) / RING) / 3), aim = () => { ready = true; m.objective(`開槍敲鐘　${n + 1}／3`, [BELL[0], BELL[2], BELL[1]]); }, calm = k => m.until(() => m.alive('w') <= k, 15);
      m.music('boss', .8); m.sound('st_boss'); m.say('錄音', '鐘一響，借出去的都會聽見。所以才把舌拿掉。', 3); m.say('錄音', '你有槍。替我敲三下。', 2.2);
      const wave = [async () => { m.group('w', [{ kind: 'rifle', x: 4.6, z: -18.4, yaw: -60, awake: true }, { kind: 'rifle', x: -11.8, z: -25.0, yaw: 10, awake: true }]); await m.sleep(5); await calm(1); come(m, 'w', 'rusher', HILL); },
        async () => { m.say('錄音', '一下。山下的停住了。', 2, true); await m.sleep(2); await calm(1); for (const k of ['rusher', 'rifle']) { come(m, 'w', k, HILL, k === 'rifle' ? [5.4, -25.6] : undefined); await m.sleep(.8); } await m.sleep(4); await calm(1); come(m, 'w', 'rusher', HILL); },
        async () => { m.say('錄音', '兩下。牠們想起自己是誰了。', 2.4, true); m.scene('hush'); await m.sleep(2); await calm(1); come(m, 'w', 'heavy', HILL, [1.0, -19.6]); await m.sleep(3); await calm(1); come(m, 'w', 'rifle', HILL, [-9.4, -20.2]); await m.sleep(1); come(m, 'w', 'rusher', HILL); }];
      const send = i => later(wave[i]().then(() => calm(1)).then(() => { if (!end) aim(); })); bar(); m.objective('守住鐘臺', null); send(0); let last = -9;
      m.onHit('bell', d => { if (end || !ready) return; hp -= d; bar(); if (g.time - last > .5) { last = g.time; m.sound('impact_metal', { pos: BELL, gain: 1, rate: .7 }); } if (hp > 0) return; n++; ready = false; m.flash('toll', n); stun(m); if (n >= 3) { end = true; m.onHit('bell', null); return; } hp = RING; bar(); m.mark(null); m.objective('等餘音停下來，守住鐘臺', null); send(n); });
      each(m, (dt, t) => { if (ready && !end && Math.floor(t / 2) !== Math.floor((t - dt) / 2)) m.mark(BELL); }); await m.until(() => end); m.boss(null); } },

    { name: '歸還', spawn: [-6.4, -20.0, -40], async run(m, { resumed }) {
      const g = m.g, L = g.dir.list.filter(f => !f.dead); m.objective('', null); m.music(null, .4); m.scene('hush'); m.sound('eye_off', { gain: 1.2 }); m.flash('dim'); for (const f of L) f.die(V(rnd(-1, 1), 0, rnd(-1, 1)).normalize(), 'body', 8); await m.sleep(resumed ? 1.5 : 2.8); m.say('錄音', '三下。都聽見了。', 2); m.say('錄音', '到鐘底下來。把你借走的東西放下吧。', 3); await m.sleep(3.4);
      m.objective('到鐘底下', [-2, -21.6]); await m.used({ at: [-2, Y2 + 1.1, -21.9], r: 2.2, label: '把護目鏡放下', hold: 1.8 }); m.sound('cloth', { gain: 1 }); m.sound('pickup_item', { gain: .7 }); m.objective('', null); await m.scene('ending'); } },
  ].map(s => ({ ...s, run(m, o) { m.show('climb'); return s.run(m, o); } })),
};

/** 結尾：鏡頭慢慢升到鐘樓外面，往下看整個村子。巷子裡的綠眼一對一對熄掉；最後只剩鐘底下那一對，也熄了。燈籠重新亮起來 */
async function ending(m) {
  const g = m.g; m = m.now; g.match?.finale(); g.fx.torch = false; g.dir.blind = true; const t = g.dir.kit.create({ variant: 'rifle', seed: 7 }), at = V(-2, Y2 + .34, -21.9), still = V(), aim = V(-10, Y2 - .5, 4), q = new THREE.Quaternion(), M = new THREE.Matrix4(), up = V(0, 1, 0), pos = V(), look = V();
  t.root.position.copy(at); t.root.rotation.y = -.3; t.root.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); t.eyes.visible = true; g.e.scene.add(t.root); g.mission.items.push({ off: () => t.dispose() }); let k = 0, c = 0, shot = 0;
  g.setCine((cam, dt) => {
    k += dt; c += dt; t.update(Math.max(dt, .001), { vel: still, aim, aiming: 0, crouch: 0, alert: 0 }); const s = clamp(c / (shot ? 10 : 11), 0, 1), e = s * s * (3 - 2 * s);
    if (!shot) { pos.set(lerp(-3.6, -3.1, e), Y2 + lerp(2.1, 1.95, e), lerp(-17.8, -19.7, e)); look.set(-2, Y2 + lerp(1.6, 1.92, e), -21.9); } else { pos.set(lerp(-8.5, -7.2, e), Y2 + lerp(4.2, 6.2, e), lerp(-15.5, -13.4, e)); look.set(lerp(-12, -10, e), 2.5, 9); }
    M.lookAt(pos, look, up); q.setFromRotationMatrix(M); cam.position.copy(pos); cam.quaternion.copy(q); cam.fov = shot ? 62 : lerp(46, 36, e); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  });
  await m.sleep(2.2); m.say('錄音', '一號。', 1.2); m.say('錄音', '這不是你的名字。你自己記得的那個，才是。', 3.4); await m.sleep(6.4); t.eyes.visible = false; m.sound('eye_off', { gain: 1.3 }); await m.sleep(2.2); g.fadeTo = 0; await m.sleep(.8); shot = 1; c = 0; g.fadeTo = 1;
  const N = []; for (let i = 0; i < 22; i++) { N.push([rnd(-22, -6), Y1 + 1.6, rnd(-7, 7), 0, 1.6 + i * .2 + rnd(0, .2)]); } eyes(m, N, .008); await m.sleep(6.4); g.powerUp(2.6); await m.sleep(4.2); g.fadeTo = 0; await m.sleep(2.4);
}
