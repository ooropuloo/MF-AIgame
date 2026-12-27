import * as THREE from 'three';
import { HQ, later, after, each, cut, animate, about } from './common.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), flat = (p, x, z) => Math.hypot(p.pos.x - x, p.pos.z - z), clamp = THREE.MathUtils.clamp, PI = Math.PI;
/** 會被用到兩次以上的位置：破管、閥門、冷藏室門、發電機、防爆門、風扇軸心 */
const LEAK = [-16.30, 1.15, 12.6], VALVE = [-16.32, 1.32, 14.6], COLD = [-14.4, 1.04, -5.36], GEN = [.95, 2.75, -5.95], BLAST = [10.3, 1.5, -1.55], FAN = [0, 4.95], CRANK = '啟動發電機';
/** 三個出兵口：u＝門的 x、z＝門面、s＝門板往哪邊倒（+1 朝 +Z）、in＝門後生成點 */
const PORT = { g1: { x: -7.6, z: -9.06, s: 1, in: [-7.6, -11.0] }, g2: { x: 0, z: 5.06, s: -1, in: [0, 7.4] }, g3: { x: 7.6, z: -9.06, s: 1, in: [7.6, -11.0] } };
const DOCKS = [[-2.42, 4.42, 180, 'rusher'], [2.42, 4.42, 180, 'rifle'], [-9.62, -6.75, 90, 'rifle'], [9.62, -7.9, -90, 'rusher']];

// ------------------------------------------------------------ 小工具
/** 跨檢查點一直跑，到重來或離開本關才停（曝光、爐火、蒸氣）；只管自己那一段的用 each。 */
const always = (m, fn) => { let t0 = 0; later(m.until(t => { fn(t - t0, t); t0 = t; return false; })); };
const hiss = (m, name, o) => { const h = m.g.audio.loop(name, o); m.g.mission.items.push({ off: () => h.stop(.4) }); return h; };
/** 出兵口的鋼門：先撞兩下，再整片往房間裡倒。 */
async function breach(m, n) {
  const q = PORT[n], at = [q.x, 1.1, q.z], R = new THREE.Matrix4(); if (!m.late) for (const d of [0, .55]) { m.sound('door_kick', { pos: at, delay: d }); after(m, d, () => { m.g.fx.steam(V(q.x, 1.4, q.z + q.s * .1), V(0, .2, q.s)); }); }
  await m.sleep(1.1); m.sound('door_metal_open', { pos: at }); m.sound('groan_metal', { pos: at, gain: .8 });
  await animate(m, n, .52, (k, M) => { const a = k * k * PI * .488; R.makeRotationX(q.s * a); about(M, R, [q.x, .03, q.z], [0, 0, q.s * k * .25]); }); if (m.late) return;
  m.sound('impact_metal', { pos: at }); m.sound('door_metal_close', { pos: at, gain: 1.1 }); m.g.fx.crash(V(q.x, .06, q.z + q.s * 1.5), 1.1); const d = m.g.player.pos.distanceTo(V(q.x, 0, q.z)); m.g.player.shake(clamp(1 - d / 13, 0, 1) * .5);
}
/** 換氣扇：平常被風推得慢慢轉，復電才真的轉起來。 */
function fan(m) { const speed = () => m.g.level.state === 'on' ? 5.2 : .55; let a = 0, w = speed(), t0 = 0; const R = new THREE.Matrix4(); later(animate(m, 'fan', 0, (t, M) => { const dt = Math.min(.05, t - t0); t0 = t; w += (speed() - w) * Math.min(1, dt * .9); a += w * dt; R.makeRotationZ(a); about(M, R, [FAN[0], FAN[1], -9.14], [0, 0, 0]); })); }
/** 兩個人都看不到牠（los 只管牠正在盯的那一位） */
const unseen = (m, f) => !f.los && (!m.pair || m.party.every(p => !m.g.world.sees(p.cam, f.eye(), .2)));
/** 大家一共開了幾槍 */
const fired = g => g.combat.shots + (g.dir.mates ?? []).reduce((n, q) => n + q.shots, 0);
/** 看不到的兵直接拿掉（走出視線的那一隻）。 */
const vanish = (g, f) => { const i = g.dir.list.indexOf(f); if (i >= 0) { g.dir.list.splice(i, 1); f.dispose(); } };
/** 爐膛：火聲，加上兩個開著的爐門前面一閃一閃的火光 */
const furnace = m => { const g = m.g; for (const x of [-4.7, 4.7]) { hiss(m, 'fire_loop', { pos: [x, 1.1, .2], gain: .55, rate: .8 }); const l = { p: V(x, .80, -.42), c: [1, .38, .11], k: 0, r: 5.5, d: 1e9, t: rnd(0, 9), keep: true }; g.fx.lights.push(l); g.mission.items.push({ off: () => { l.d = 0; } }); always(m, () => { l.k = (g.level.state === 'on' ? 2.6 : 1.3) * g.e.S.uInvEv.value; }); } };
/** 復電後才有的東西：發電機的低鳴與排煙、門口的漏電。cold：剛發動，聲音慢慢拉起來 */
function engine(m, cold) {
  const g = m.g, on = !cold || m.late, h = m.flags.hum = hiss(m, 'tank_idle', { pos: [-.7, 2.6, -6.5], gain: on ? .55 : .01, rate: on ? .82 : .5 }); g.fx.emit('smoke', [-1.5, 3.55, -6.9], { r: .10, k: .55 }); g.fx.emit('spark', [-4.4, 3.4, -8.85], { dir: [.6, -.2, 1] });
  if (!on) each(m, (dt, t) => { if (t < 3) { h.setGain(.05 + .5 * Math.min(1, t / 2.6), .1); h.setRate(.5 + .32 * Math.min(1, t / 2.6)); } });
}
/** 破管：噴 3.3 秒、停 1.4 秒，可以抓空檔衝過去，也可以老實去關閥門。燙到誰由誰的裝置自己算 */
function leak(m) {
  const g = m.g, p = g.player, L = m.flags.leak = { on: true }, at = V(...LEAK), jets = [[1, .10, .05], [.95, .42, -.12], [.95, -.22, .16]].map(dir => g.fx.emit('steam', LEAK, { dir, r: .55, k: 1.6 })), wisp = g.fx.emit('steam', LEAK, { dir: [.5, .8, -.2], r: .5, k: .5 }), s = hiss(m, 'steam_loop', { pos: LEAK, gain: .9 }); let k = 0, burn = 0, ph = 0;
  always(m, dt => { const { on } = L; ph += dt; const want = on ? (ph % 4.7 < 3.3 ? 1 : .06) : 0; if (want === 1 && k < .3) m.now.sound('steam_burst', { pos: LEAK, gain: .7 }); k += clamp(want - k, -dt * 3.5, dt * 6); for (const j of jets) j.k = 1.7 * k + .001; wisp.k = on ? .3 + .35 * k : .5 * k + .10; s.setGain(on ? .25 + .75 * k : .75 * k + .05, .1); s.setRate(.86 + .2 * k);
    burn -= dt; if (k > .55 && burn <= 0 && p.pos.z > 11.95 && p.pos.z < 13.2 && p.pos.x < -14.2) { burn = .32; g.hurt(9, at, 'burn'); } });
}
/** 冷藏室的門板整片飛出來 */
function coldDoor(m) {
  const g = m.g, p = g.player, R = new THREE.Matrix4(), S = new THREE.Matrix4(); m.sound('st_scare', { gain: 1.1 }); m.sound('door_kick', { pos: COLD, gain: 1.4 }); m.sound('steam_burst', { pos: COLD });
  if (!m.late) { for (let i = 0; i < 16; i++) g.fx.steam(V(-14.4 + rnd(-.5, .5), rnd(.2, 1.9), -5.2), V(rnd(-.3, .3), .1, rnd(1.2, 2.6))); if (flat(p, -14.4, -5.3) < 3.2) p.shake(.7); }
  later(animate(m, 'cold', .50, (k, M) => { const e = 1 - (1 - k) ** 2; R.makeRotationX(PI * .5 * e); S.makeRotationY(-.35 * e); R.premultiply(S); about(M, R, COLD, [-.05 * e, -(COLD[1] - .07) * k * k, 1.72 * e]); }).then(() => { if (m.late) return; m.sound('impact_metal', { pos: [-14.4, .1, -3.6] }); m.sound('door_metal_close', { pos: [-14.4, .1, -3.6] }); g.fx.crash(V(-14.4, .08, -3.6), .9); p.shake(.25); }));
}
/** 防爆門外的天光，want 是多亮；再叫一次只改亮度 */
function glare(m, want) {
  const g = m.g, p = g.player, F = m.flags; if (F.glare) { F.glare.want = want; return; } const o = F.glare = { want }, sky = { p: V(9.2, 1.7, -1.55), c: [.62, .82, 1], k: 0, r: 9, d: 1e9, t: 0 }; g.mission.items.push({ off: () => { sky.d = 0; } }); g.fx.lights.push(sky); each(m, dt => { sky.k += (o.want * 9 * clamp((8.6 - p.pos.x) / 3, 0, 1) * g.e.S.uInvEv.value - sky.k) * Math.min(1, dt * 1.4); });
}
/** 看守者的裝甲被炸開之後冒火花；flags.bare 是還剩幾秒，傷害也看它 */
function sparks(m) {
  const g = m.g, F = m.flags; F.bare ??= 0; each(m, dt => { F.bare -= dt; const f = F.bare > 0 && g.dir.list.find(f => f.kind === 'heavy' && !f.dead); if (f && Math.random() < dt * 14) { const e = f.eye(); g.fx.add({ x: e.x + rnd(-.2, .2), y: e.y - .35, z: e.z + rnd(-.2, .2), vx: rnd(-1, 1), vy: rnd(.5, 2.4), vz: rnd(-1, 1), g: 8, life: rnd(.2, .5), s0: .008, s1: .003, c: [30, 14, 4].map(c => c * g.e.S.uInvEv.value), add: 1, f: 14, str: .016, soft: .02 }); } });
}
/** 手搖發電機的聲音和火花：自己按著的時候才有 */
function crank(m) { const g = m.g; let w = 0; each(m, dt => { const u = g.items.uses.find(u => u.label === CRANK); if (u?.k > .02 && !u.done) { w -= dt; if (w <= 0) { w = .62; m.now.sound('tank_reload', { pos: GEN, gain: .35 + .4 * u.k, rate: .8 + .4 * u.k }); if (u.k > .35) g.fx.light(V(-.4, 2.6, -5.6), [.62, .8, 1], 3 * g.e.S.uInvEv.value, 6, .08); } } }); }
/** 淹水的地面會映出兩點綠光：眼睛到鏡頭的鏡射點上放一小團光。 */
function glints(m) {
  const g = m.g, a = V(), q = V(); let w = 0; each(m, dt => {
    if ((w += dt) < .033) return; w = 0; const c = g.player.cam, k = g.e.S.uInvEv.value; for (const f of g.dir.list) {
      if (f.dead || !f.awake || f.d > 14 || !f.t.eyes.visible || f.pos.z < .6 || f.pos.z > 9.4 || f.pos.x > -10.4) continue; f.eye(a); const e = c.y / (c.y + a.y); q.set(c.x + (a.x - c.x) * e, .025, c.z + (a.z - c.z) * e); if (q.x < -20.3 || q.x > -10.5 || q.z < .7 || q.z > 9.3 || !g.world.sees(q, a, .2)) continue;
      const s = .05 + f.d * .012; for (const o of [-.032, .032]) g.fx.add({ x: q.x + Math.cos(g.player.yaw) * o, y: q.y, z: q.z - Math.sin(g.player.yaw) * o, life: .036, s0: s, s1: s, c: [.5 * k, 6.5 * k, 3.2 * k], add: 1, f: 14, a: .55, soft: .004, hold: .98 }); } });
}
/** 出口外的樹林裡站著一排機械兵：眼睛一對一對亮起來，人一走出坑道（或開槍）就轉身走進霧裡。純佈景，不進敵兵名單。 */
const WOODS = [[31.6, -4.3], [33.0, 1.7], [35.4, -6.4], [36.8, -2.6], [38.8, 3.0], [41.5, -5.0]];
const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** 室外坡地的高度，跟 tools/level/l3.py 的 gy 同一條公式。 */
const hill = (x, z) => { const d = Math.abs(z + 1.55), n = .13 * Math.sin(.9 * x + .6) * Math.sin(.7 * z + 1.1) + .05 * Math.sin(2.3 * x - 1.7 * z), r = 1.45 * sm(27, 41, x), w = .1 + 2.6 * sm(29.6, 35, x); return r + n * .7 * sm(27, 29, x) + (Math.max(2.05 + n * 1.7, r) - r) * sm(4.78 - w, 4.95 + w, d) - .03; };
function woods(m) {
  const g = m.g, fog = g.level.farFog || {}, back = [], h = V(); let gone = false, w = 0; for (const q of g.foeMats) for (const k in fog) { back.push([q.uniforms, k, q.uniforms[k]]); q.uniforms[k] = fog[k]; }
  const E = WOODS.map(([x, z], i) => { const t = g.dir.kit.create({ variant: 'rifle', seed: 71 + i }); t.root.position.set(x, hill(x, z), z); t.root.rotation.y = -PI / 2 + rnd(-.25, .25); t.root.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); t.eyes.visible = false; g.e.scene.add(t.root); return { t, on: 0, v: V(), aim: V(), wait: rnd(.1, .9), way: rnd(-.25, .25) }; });
  each(m, dt => { dt = Math.min(dt, .05); const glow = (w += dt) > .033, f = g.e.S.uInvEv.value, c = g.player.cam; if (glow) w = 0; for (const e of E) { const r = e.t.root, q = r.position; if (gone && (e.wait -= dt) < 0) { const to = PI / 2 + e.way; r.rotation.y += clamp(to - r.rotation.y, -2.6 * dt, 2.6 * dt); const k = r.rotation.y > .4 ? 1.35 : 0; e.v.set(Math.sin(r.rotation.y) * k, 0, Math.cos(r.rotation.y) * k); q.addScaledVector(e.v, dt); q.y = hill(q.x, q.z); }
    e.aim.set(q.x + Math.sin(r.rotation.y) * 6, q.y + 1.35, q.z + Math.cos(r.rotation.y) * 6); e.t.update(Math.max(dt, .001), { vel: e.v, aim: e.aim, aiming: 0, crouch: 0, alert: e.on });
    const a = r.rotation.y; if (!glow || !e.on || Math.sin(a) > -.25) continue; e.t.joint('head', h); const d = h.distanceTo(c), s = .016 + d * .0016; h.x += Math.sin(a) * .16; h.z += Math.cos(a) * .16; h.y += .055;   // 霧太亮，眼睛要自己帶一圈光暈才看得到
    for (const o of [-.033, .033]) g.fx.add({ x: h.x + Math.cos(a) * o, y: h.y, z: h.z - Math.sin(a) * o, life: .036, s0: s, s1: s, c: [.6 * f, 24 * f, 12 * f], add: 1, f: 14, a: .95, soft: .02, hold: .98 }); g.fx.add({ x: h.x, y: h.y, z: h.z, life: .036, s0: s * 5, s1: s * 5, c: [0, 1.5 * f, .75 * f], add: 1, f: 14, a: .8, soft: .02, hold: .98 }); } });
  g.mission.items.push({ off: () => { for (const e of E) e.t.dispose(); for (const [u, k, v] of back) u[k] = v; } });
  m.flags.woods = { async open(m) { for (const e of E) { if (gone) return; e.on = 1; e.t.eyes.visible = true; m.sound('eye_on', { pos: e.t.root.position.clone().setY(3), gain: .9 }); await m.sleep(.42); } }, leave() { gone = true; } };
}
/** 光與色，整關只開一次，離開時全部還原。眼睛適應亮暗（復電先刺眼再收回來）；手電筒從牆上彈回來的光照亮自己的槍；窄走廊裡的槍火收小；敵兵加深皺褶和反光，正面光底下才不會是一片灰。 */
/** 格子說能走、人其實擠不過去的窄縫 */
const NECK = [[2.55, .62, .3], [9.45, 1.85, .35]];
function fence(n) { if (n.neck) return; n.neck = true; for (const q of NECK) n.shut(...q); n.label(); }
function adapt(m) {
  const g = m.g, p = g.player, S = g.e.S, L = g.e.look, on = () => g.level.state === 'on', to = () => !on() ? 15 : p.pos.x > 18 ? 11 : 11.5, amb = [], sat = L.sat, foe = []; let fill = 0; g.evBase = to();
  const crisp = () => { while (foe.length < g.foeMats.length) { const a = g.foeMats[foe.length].uniforms.uAdj.value; foe.push([a, a.clone()]); a.x *= .6; a.w *= 2.2; } }; crisp();   // 材質是兵種第一次出場才建立，每格補
  g.vm.root.traverse(o => { const u = o.material?.uniforms?.uAmb; if (u) amb.push([u, u.value]); }); S.uSpotOc.value = .9; g.dir.feet = true; g.fx.hot = .7; g.fx.halo = .5;
  g.mission.items.push({ off: () => { for (const [u, v] of amb) u.value = v; for (const [a, v] of foe) a.copy(v); S.uSpotOc.value = 0; S.uGunFill.value.set(0, 0, 0, 0); L.sat = sat; g.level.sky.visible = true; g.dir.feet = false; g.fx.hot = g.fx.halo = 1; g.fx.flash = g.settings.flash === 'soft' ? .3 : 1; } });
  fence(g.nav); always(m, dt => {
    crisp(); const vis = g.level.vis; g.level.sky.visible = !vis || vis.has('F') || vis.has('O') || vis.has('T');   // 看不到窗戶和坑道時不畫天空，門縫才是黑的
    const lit = on(), y = p.yaw, c = Math.cos(y), n = Math.sin(y); g.evBase += (to() - g.evBase) * Math.min(1, dt * 1.6); L.sat += ((lit ? .66 : sat) - L.sat) * Math.min(1, dt * 1.2); for (const [u, v] of amb) u.value = v * (lit ? .6 : clamp(1.2 * g.e.ev / g.evBase, .5, 1)); g.fx.flash = (g.settings.flash === 'soft' ? .3 : 1) * .6;
    const want = Math.max(g.fx.torch ? 1.7 * clamp(2.6 / ((g.bz ?? 9) + .6), .4, 1) : .25, lit ? 1.1 : 0); fill += (want - fill) * Math.min(1, dt * 8); S.uGunFill.value.set(-.35 * c + .45 * n, .75, .35 * n + .45 * c, fill * S.uInvEv.value);
    for (const f of g.dir.list) if (f.awake && !f.dead && f.kind !== 'heavy' && f.crouch < .3) f.crouch = .3;   // 交火時膝蓋微彎、重心壓低；完全站直像擺好的模型
  });
}
/** 沒電時的提示：依照手上的裝置講不同的鍵。 */
const TORCH = { pad: '按 LB 開關手電筒', touch: '點手電筒圖示開關手電筒' };
const torchHint = (m, s = 3.4) => m.flash('torch', s);
const post = (kind, at, to, o) => ({ kind, x: at[0] + rnd(-.35, .35), z: at[1] + rnd(-.3, .3), yaw: at[1] > 5 ? 180 : 0, awake: true, ...(to ? { post: to } : {}), ...o });

/** 第三章：鍋爐層。樓梯 → 管廊 → 積水儲藏室 → 太平間 → 鍋爐房（發電機、守點、看守者）→ 運煤坑道。 */
export default {
  id: 'l3', ready: true, title: '鍋爐層', chapter: '第三章', place: '第七療養院，地下', music: 'calm', start: [4.2, 17.4, 90], par: 540, exposureAt: [-8, 1.4, 17.4], exposure: 15, look: { sat: .70 },
  torch: { k: 52, range: 26, out: 34, inn: 5, soft: 8, near: 6.2, pow: 1.7, min: .1, lit: true, bounce: 2.4 }, water: 7, bare: .42, foe: .45, fog: { col: [.010, .0145, .0175], k: .014 },
  menu: { cam: [-9.3, 1.5, -2.5, -78, 5, 58], foes: [{ kind: 'rifle', x: -2.4, z: -1.9, yaw: -85, aim: .1 }] },
  emit: [{ kind: 'drip', at: [-6.4, 2.6, 17.9] }, { kind: 'drip', at: [-11.2, 2.7, 17.1] }, { kind: 'drip', at: [-15.0, 2.7, 13.6] }, { kind: 'drip', at: [-17.2, 3.1, 5.6] }, { kind: 'drip', at: [-15.2, 3.1, 7.4] }, { kind: 'drip', at: [-12.6, 3.1, 3.4] }, { kind: 'drip', at: [-14.9, 2.9, -.9] }, { kind: 'drip', at: [-3.4, 5.2, -1.2] }, { kind: 'steam', at: [-6.5, 2.35, .42], dir: [-.2, .5, -1], r: .12, k: .35 }, { kind: 'steam', at: [6.4, .3, .35], dir: [.3, .4, -1], r: .16, k: .4 }],
  pickups: [['ammo', -8.6, 19.35], ['nade', -9.95, 19.25], ['ammo', -11.2, 8.5], ['ammo', -17.0, -2.2], ['nade', -12.5, -3.5], ['ammo', -3.75, -6.9], ['nade', 3.55, -7.4], ['ammo', 8.55, 2.3], ['ammo', -5.3, -6.5], ['ammo', 9.5, -5.7], ['ammo', -.45, -2.95],
    ['intel', -8.0, 20.4, '維修單：儲藏室充電架五座，報修「燈號不亮」。回覆欄：沒有壞。還沒輪到牠們。'], ['intel', -15.2, -1.75, '領用登記：一號，傍晚借出，清晨歸還。歸還時請勿開燈。一號對光有反應。'], ['intel', 2.45, -4.5, '交接簿：爐火不准熄。上次熄了一夜，牠們全部走到樓上，站在有體溫的房間門口。']],
  /** 兩個人玩時兩邊各演一次的畫面 */
  show: {
    adapt, fan, furnace, glints, leak, breach, engine, crank, glare, sparks, woods, cold: coldDoor,
    torch: (m, s) => { if (!m.g.fx.torch) m.g.hud.toast(TORCH[m.g.input.device] || `按 ${m.g.input.key('light')} 開關手電筒`, s); },
    valve: m => { m.flags.leak.on = false; },
    seep: m => { m.g.fx.emit('steam', LEAK, { dir: [.5, .8, -.2], r: .4, k: .12 }); },
    morgue: m => { hiss(m, 'lamp_buzz', { pos: [-14.4, 2.85, -1.9], gain: .8 }); m.g.fx.emit('steam', [-14.4, .12, -5.2], { dir: [0, .05, 1], r: .3, k: .22 }); },
    /** 來電：給秒數就閃幾下才亮 */
    light: (m, sec) => { if (sec && !m.late) m.g.powerUp(sec); else { m.g.flick = null; m.g.level.setState('on'); } },
    dark: m => { m.g.lightsOut(); },
    hum: (m, rate, gain, t) => { m.flags.hum?.setRate(rate); m.flags.hum?.setGain(gain, t); },
    slam: m => { m.g.fx.crash(V(10.1, .1, -1.55), 1.3); m.g.player.shake(.4); },
    bare: m => { m.flags.bare = 4.5; },
    vent: (m, at) => { m.g.fx.steam(V(...at), V(0, 1, 0)); },
    woodsOpen: m => later(m.flags.woods.open(m)), woodsLeave: m => { m.flags.woods.leave(); },
  },
  stages: [
    { name: '下樓', spawn: [4.2, 17.4, 90], async run(m, { fresh }) {
      const g = m.g; m.objective('下到地下室'); after(m, fresh ? 4.2 : .3, () => { if (g.mission.stage === 0) m.mark([-3.4, 1.35, 17.4]); });   // 標記在樓梯下方，正好會疊到第一句字幕，等講完再出現
      const q = m.spawn({ kind: 'rifle', x: -15.3, z: 17.3, yaw: 90, group: 'watch', idle: 'pose', only: true }); q.deaf = true; q.sense = -60;
      if (fresh) { await m.sleep(1.3); m.say(HQ, '下面沒有電。開手電筒。', 2.6); } torchHint(m, 4); after(m, 9, () => torchHint(m, 4));
      // 走到樓梯中段，管廊盡頭那盞冷光底下才看得到牠：看一眼，轉身走掉
      await m.until(() => m.any(p => p.pos.x < -.4)); m.sound('eye_hum', { pos: [-15.3, 1.6, 17.3], gain: 1.3 }); await m.sleep(1.5);
      if (!q.awake && !q.dead) { q.idle = 'patrol'; q.patrol = [[-15.3, 17.3], [-15.5, 11.4]]; q.pp = 0; q.wait = 0; m.say(HQ, '……牠看見你了。沒有開槍。', 2.8); }
      after(m, 2.6, () => { m.objective('沿著管線往裡走', [-15.4, 17.3]); }); each(m, () => { if (q.gone || q.dead || q.awake) return; if (q.d < 6.5) q.sense = Math.max(q.sense, 0); if (q.pos.z < 13.4 && unseen(m, q)) { q.gone = true; vanish(g, q); } });
      const n = m.spawn({ kind: 'rifle', x: -9, z: 20.14, yaw: 180, group: 'niche', dormant: true }); later(m.until(() => m.zone(-10.4, 17.9, -7.6, 20.8) && !n.dead).then(() => m.say(HQ, '這隻在充電，還沒開機。用槍托，別出聲。', 3)));
      await m.until(() => m.any(p => p.pos.x < -12.6)); if (!q.dead && !q.awake && !q.gone) vanish(g, q); } },

    { name: '管廊', spawn: [-11.6, 17.4, 90], async run(m, { resumed }) {
      if (resumed) torchHint(m); m.show('leak');
      const a = m.spawn({ kind: 'rifle', x: -15.35, z: 10.5, yaw: 0, group: 'p1', dormant: true, hp: 85, only: true }); m.objective('關掉蒸氣閥門', [VALVE[0], VALVE[2], VALVE[1]]); after(m, 1.2, () => m.say(HQ, '主蒸汽管破了。先關閥門，或是抓空檔過去。', 3.4));
      const u = m.use({ at: VALVE, r: 1.9, label: '關閉蒸氣閥', hold: 1.3 }); await m.until(() => u.done || m.any(p => p.pos.z < 12.0 && p.pos.x < -13.8) || a.awake); u.off(); if (u.done) { m.show('valve'); m.sound('pipe_knock', { pos: VALVE }); m.sound('groan_metal', { pos: VALVE, gain: .7 }); }
      // 蒸氣散掉的那一刻，後面剛好有一對眼睛亮起來
      m.objective('解決牠們', null); await m.sleep(u.done ? .9 : .1); if (!a.dead) { a.wake(.6); m.sound('st_scare', { gain: .7 }); cut(m, '蒸氣後面。', 1.4); } m.music('combat', .8); await m.until(() => a.dead, 6);
      m.spawn({ kind: 'rusher', x: -15.4, z: 7.6, yaw: 0, group: 'p1', awake: true }); m.sound('radio_alert', { pos: [-15.4, 1.6, 8] }); await m.dead('p1'); m.music('calm', 4); await m.sleep(.6); m.say(HQ, (m.pair ? '清掉了。' : '兩隻。') + '前面是儲藏室，圖上標著「備品」。', 3); m.objective('穿過管廊', [-15.4, 8.7]); await m.until(() => m.zone(-20.4, .6, -10.4, 9.5)); } },

    { name: '積水室', spawn: [-15.4, 10.5, 0], async run(m, { resumed }) {
      const g = m.g; if (resumed) torchHint(m); m.show('seep'); m.scene('glints'); m.objective('穿過儲藏室', [-12.1, .3]);
      [['rusher', 8.0], ['rifle', 6.5], ['rifle', 5.0], ['rusher', 3.5], ['rifle', 2.0]].forEach(([kind, z], i) => m.spawn({ kind, x: -19.62, z, yaw: 90, group: 'w' + i, dormant: true })); const W = g.dir.list.filter(f => /^w\d$/.test(f.group)); await m.until(() => m.any(p => p.pos.z < 9.0)); m.say(HQ, '牆邊那一排在充電，還沒開機。別吵醒牠們。', 3.2); after(m, 3.6, () => m.toast('靠近用槍托，不會吵醒其他的', 3.2));
      // 過了一半、開了槍，或在裡面磨蹭太久，都會讓牠們開始開機；從玩家背後那一隻開始
      const shots = fired(g); let loud = 0; await m.until(t => { if (!loud && fired(g) > shots) loud = t + .8; return m.any(p => p.pos.z < 5.0) || loud && t > loud || W.some(f => f.awake) || W.every(f => f.dead) || t > 45; });
      if (W.some(f => !f.dead)) { m.music(null, .3); let n = 0; const gap = f => m.near(f.pos.x, f.pos.z).pos.distanceTo(f.pos), far = [...W].sort((a, b) => gap(b) - gap(a)); for (const f of far) { if (f.dead) continue; f.wake(.75); if (++n === 1) { await m.sleep(.55); cut(m, '你後面。', 1.2); } else if (n === 2) { m.sound('st_scare', { gain: .8 }); m.music('combat', .4); } await m.sleep(n === 1 ? .2 : rnd(.5, .75)); } }
      m.objective('解決牠們', null); await m.until(() => W.every(f => f.dead)); m.music('calm', 5); await m.sleep(.9); m.say(HQ, '五六七八九'[W.length - 5] + '隻。出庫單上寫的是兩百四十具。', 3); m.objective('離開儲藏室', [-12.1, -.4]); await m.until(() => m.zone(-18.4, -5.4, -10.4, .5)); } },

    { name: '太平間', spawn: [-12.1, 1.5, 0], async run(m) {
      m.music(null, 2.5); m.show('morgue'); m.objective('搜索太平間', [-14.9, -2.9]); await m.until(() => m.any(p => p.pos.z < .1)); await m.sleep(1.4); m.say(HQ, '這裡是太平間。先補彈，喘口氣。', 2.8);
      // 靠近冷藏室，或想直接從東門離開：敲門聲 → 停一拍 → 門板整片飛出來
      const near = () => flat(m.near(-14.4, -5.3), -14.4, -5.3), east = x => m.any(p => p.pos.x > x && (!m.pair || p.pos.z < .3)); await m.until(t => near() < 4.2 && t > 3 || east(-11.1) && t > 4 || t > 30); m.sound('door_kick', { pos: COLD, gain: .55 }); await m.sleep(1.5); cut(m, '……冷藏室有聲音。', 1.8); m.objective('查看冷藏室', [-14.4, -4.4]); await m.sleep(.6); m.sound('door_kick', { pos: COLD, gain: .8 });
      await m.until(t => near() < 2.9 || east(-11.4) && t > 1 || t > 9); await m.sleep(.35); m.show('cold'); m.spawn({ kind: 'rusher', x: -14.4, z: -6.9, yaw: 0, group: 'cold', awake: true });
      m.music('combat', .2); m.objective('解決牠', null); await m.dead('cold'); m.music(null, 3); await m.sleep(1.3); m.say(HQ, '鍋爐房在東邊那扇門後面。', 2.4); m.objective('進入鍋爐房', [-9.4, -1.5]); await m.until(() => m.any(p => p.pos.x > -10.0 && p.pos.z < 0)); } },

    { name: '鍋爐房', spawn: [-11.6, -1.5, -90], async run(m, { resumed }) {
      if (resumed) torchHint(m); m.music('calm', 4); m.show('furnace'); m.show('fan');
      DOCKS.forEach(([x, z, yaw, kind], i) => m.spawn({ kind, x, z, yaw, group: 'dock' + i, dormant: true })); m.group('dark', [{ kind: 'rifle', x: 3.6, z: -1.9, yaw: -90, idle: 'patrol', patrol: [[3.6, -1.9], [7.9, -2.5]] }, { kind: 'rifle', x: 1.6, z: -7.6, yaw: 0, idle: 'patrol', patrol: [[1.6, -7.7], [3.0, -6.2]] }]);
      m.objective('找到離開的門', [9.4, -1.55]); after(m, 1.2, () => m.say(HQ, '熱訊號只有爐膛。出口是東側的防爆門。', 3)); let told = false;
      each(m, () => { if (!told && m.any(p => flat(p, BLAST[0], BLAST[2]) < 3.2)) { told = true; m.sound('door_locked', { pos: BLAST }); m.say(HQ, '電動門，沒電推不動。控制平台上有一台發電機。', 3.4); m.objective('啟動發電機', [GEN[0], GEN[2], GEN[1]]); } });
      const u = m.use({ at: GEN, r: 1.9, label: CRANK, hold: 3 }); m.scene('crank'); let warned = false; each(m, () => { if (!warned && m.any(p => p.pos.y > 1.2 && flat(p, GEN[0], GEN[2]) < 3.4)) { warned = true; if (!told) { told = true; m.objective('啟動發電機', [GEN[0], GEN[2], GEN[1]]); } cut(m, '聽好。燈一亮，牠們全都會醒。準備好再動手。', 3.6); } });
      await m.until(() => u.done); u.off(); } },

    { name: '守住發電機', spawn: [1.0, -4.8, 180], async run(m, { fresh }) {
      const g = m.g, full = m.pair ? 7 : 5; m.show('engine', fresh); if (fresh) { m.sound('spark', { pos: GEN }); m.sound('groan_metal', { pos: [0, 5, -4], gain: .8 }); m.show('light', 2.4); m.music(null, .4); }
      else { m.show('light'); m.show('furnace'); m.show('fan'); DOCKS.forEach(([x, z, yaw, kind], i) => m.spawn({ kind, x, z, yaw, group: 'dock' + i, dormant: true })); }
      m.objective('守住發電機，等電壓升滿', null); const D = g.dir.list.filter(f => !f.dead && f.group.startsWith('dock')); for (const f of g.dir.list) if (f.group === 'dark' && !f.dead) f.wake(.4); let v = .06, dark = false, calm = 0, lone = 0; const out = [], push = async n => { await m.show('breach', n); out.push(n); };
      // 場上超過五隻（兩個人玩是七隻）就晚一點放第二批，火力才不會全疊在一起；陣亡重來時每波少一隻
      const room = () => m.until(() => g.dir.alive() <= full, 8), wave = (n, a) => m.group(n, fresh ? a : a.slice(0, -1));
      // 電壓：105 秒左右；場上清空時升得快一點
      each(m, dt => { if (dark) return; v = Math.min(1, v + dt / 112 * (g.dir.alive() ? 1 : 1.2)); m.boss(`電壓 ${Math.round(v * 100)}％`, v); });
      // 清空超過四秒就從撞開的門補人，一次一隻、偶爾兩隻：手快的人也不會沒事做
      each(m, dt => { if (dark || !out.length || v > .93 || g.dir.alive()) { calm = 0; return; } if ((calm += dt) < 4) return; calm = 0; const n = out[(lone++ * 7 + out.length) % out.length], q = PORT[n], to = { g1: [-8.3, -5.3], g2: [.8, 3.6], g3: [8.4, -4.4] }[n]; m.group('lone', [post(lone % 3 === 1 ? 'rifle' : 'rusher', q.in, lone % 3 === 1 ? to : null), ...(lone % 3 === 0 && fresh ? [post('rifle', q.in, to)] : [])]); });
      const until = (x, cap) => m.until(() => v >= x || g.dir.alive() === 0 && v > x - cap);
      await m.sleep(fresh ? 1.9 : .8); m.say(HQ, '燈亮了。牠們全都醒了。', 2.4); for (const f of D) { f.wake(.6); await m.sleep(.55); } m.music('combat', .6); after(m, 3, () => m.say(HQ, '門要滿電才會開。守住那台機器。', 3));
      await until(.24, .06); cut(m, '南邊的門。', 1.6); await push('g2'); m.group('w1', [post('rifle', PORT.g2.in, [-1.6, 3.9]), post('rusher', PORT.g2.in)]); await m.sleep(1.6); await room(); wave('w1', [post('rifle', PORT.g2.in, [3.0, 2.9]), post('rusher', PORT.g2.in), post('rifle', PORT.g2.in, [.8, 3.6])]);
      // 跳電三秒：只剩爐火、風扇和一雙一雙的眼睛
      await until(.48, .10); dark = true; m.sound('groan_metal', { pos: [0, 4, -5] }); m.sound('eye_off', { gain: .8 }); m.show('dark'); m.show('hum', .45, .12, .4); m.boss('電壓 —', v); await m.sleep(.7); cut(m, '跳電了。', 1.2); torchHint(m, 2.4); m.group('b', [post('rusher', [-7.6, -7.8], null, { x: -7.4, z: -7.6 }), post('rusher', [7.6, -7.6], null, { x: 7.4, z: -7.2 })].slice(0, g.dir.alive() > full ? 1 : 2)); await m.sleep(3.0); m.show('light', 1.3); m.sound('spark', { pos: GEN }); m.show('hum', .82, .55, .8); dark = false; cut(m, '回來了。', 1.2);
      await until(.56, .05); cut(m, '西北角，牠們在撞門。', 1.8); await push('g1'); m.group('w2', [post('rifle', PORT.g1.in, [-8.3, -5.3]), post('rusher', PORT.g1.in)]); await m.sleep(1.8); await room(); wave('w2', [post('rifle', PORT.g1.in, [-6.4, -1.8]), post('rifle', PORT.g1.in, [-8.8, -2.6]), post('rusher', PORT.g2.in)]);
      await until(.78, .08); cut(m, '東北角。這是最後一批。', 2); await push('g3'); m.group('w3', [post('rusher', PORT.g3.in), post('rifle', PORT.g3.in, [8.4, -4.4])]); await m.sleep(1.8); await room(); wave('w3', [post('rifle', PORT.g3.in, [6.2, -1.6]), post('rusher', PORT.g2.in), post('rifle', PORT.g2.in, [.8, 3.6])]);
      await m.until(() => v >= 1); m.boss('電壓 100％', 1); m.sound('st_done'); await m.until(() => g.dir.alive() <= 1, 30); } },

    { name: '看守者', spawn: [1.0, -4.8, -90], async run(m, { resumed }) {
      const g = m.g; if (resumed) { m.show('light'); m.show('engine'); m.show('furnace'); m.show('fan'); await m.sleep(.6); } m.boss(null); for (const [x, z] of [[-1.6, -4.15], [5.25, -6.6]]) m.pickup({ type: 'nade', x, z }); m.music(null, 1); m.objective('防爆門正在開', null); cut(m, '電壓滿了。防爆門要開了。', 2.4); await m.sleep(1.2);
      // 門先為牠而開：背後是坑道的天光，只看得到輪廓和兩點光
      m.scene('glare', 1); m.scene('sparks');
      m.sound('door_metal_open', { pos: BLAST }); m.sound('groan_metal', { pos: BLAST }); m.gate('blast', { dy: 2.72, sec: 3.4 }); const f = m.spawn({ kind: 'heavy', hp: 700, x: 14.6, z: -1.55, yaw: -90, group: 'boss', idle: 'pose', aim: .25, drop: false }); f.deaf = true; f.sense = -60; f.k = { ...f.k, rest: resumed ? [1.6, 2.5] : [1.3, 2.1] }; const raw = f.damage.bind(f), F = m.flags;
      f.damage = (n, part, dir, imp, ...who) => { const melee = imp === 170, blast = imp > 140 && !melee; if (!f.awake) n *= .15; else if (blast) { n *= .75; if (n > 45) { if (F.bare < 4) m.flash('bare'); F.bare = 4.5; } } else if (melee) n *= .25; else if (F.bare > 0) n *= .42; else { n *= part === 'head' ? .24 : .13; if (Math.random() < .5) m.sound('ricochet', { pos: f.eye(), gain: .5 }); } return raw(n, part, dir, imp, ...who); };
      for (const s of [.4, 1.5]) m.sound('rumble_far', { pos: [14, 1, -1.5], delay: s });
      await m.sleep(2.7); cut(m, '……門後面有東西。', 1.8); await m.sleep(1.1); m.music('boss', .5); m.sound('st_boss'); f.wake(.3); if (f.go(6.8, -1.7)) f.mode = 'post'; m.objective('擊倒看守者', null); each(m, () => { if (!f.dead) m.boss('看守者', f.hp / f.max); }); after(m, 2.4, () => m.say(HQ, '偵察隊叫牠「看守者」。先用炸的掀開裝甲，再開槍。', 3.6));
      // 牠一離開門洞，門就在背後落下；有人在坑道裡（倒在裡面也算）時不關
      later(m.until(() => f.dead || f.pos.x < 8.2 && [g.player, ...(g.dir.mates ?? [])].every(p => p.pos.x < 9.2)).then(async () => { if (f.dead) return; m.scene('glare', 0); m.sound('groan_metal', { pos: BLAST }); await m.gate('blast', { shut: .75, pow: 2 }); m.flash('gather', [1.0, -4.8, -90], [-40, -40, 9.8, 40]); m.sound('door_metal_close', { pos: BLAST, gain: 1.4 }); m.sound('impact_metal', { pos: BLAST }); m.flash('slam'); }));
      await m.until(() => f.dead || f.hp < f.max * .55); if (!f.dead) { m.sound('eye_off', { gain: .8 }); m.show('dark'); cut(m, '牠把線路打斷了。', 1.6); torchHint(m, 2.4); m.group('add', [post('rusher', [0, 4.4], null, { yaw: 180 })]); if (!resumed) after(m, 4, () => { if (!f.dead) m.group('add', [post('rusher', [-7.6, -7.4])]); }); await m.sleep(3.6); if (g.level.state !== 'on') m.show('light', 1.4); }
      await m.until(() => f.dead || f.hp < f.max * .25); if (!f.dead) { f.k = { ...f.k, run: 3.0, walk: 2.0, rest: resumed ? [1.0, 1.5] : [.8, 1.3] }; m.sound('steam_burst', { pos: f.eye() }); m.flash('vent', f.eye().toArray()); } await m.until(() => f.dead);
      m.boss(null); m.music(null, .8); m.sound('st_done'); g.freeze?.(0); await m.sleep(1.6); if (!g.level.gates.get('blast').open) { m.sound('door_metal_open', { pos: BLAST }); m.sound('groan_metal', { pos: BLAST, gain: .8 }); m.gate('blast', { dy: 2.72, sec: 3.0 }); } m.scene('glare', 1.5); m.scene('woods'); m.objective('從運煤坑道離開', [23.8, -1.55]); cut(m, '牠不動了。從運煤坑道出來。', 2.2); await m.sleep(1.6); m.music('calm', 3);
      const past = x => m.until(() => m.any(p => p.pos.x > x)); await past(12.8); const n = fired(g); later(m.until(() => m.any(p => p.pos.x > 22.7) || fired(g) > n + 1).then(() => m.scene('woodsLeave'))); m.scene('woodsOpen'); await past(17.4); m.say(HQ, '地下是空的。訊號在外面，在樹林裡，正在移動。', 4);
      await past(22.7); await m.sleep(3.2); } },
  ].map((s, i) => ({ ...s, run(m, o) { if (!i || o.resumed) { m.show('adapt'); m.show('climb'); } return s.run(m, o); } })),
};
