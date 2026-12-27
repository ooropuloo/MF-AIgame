// 音效引擎自我測試：試聽頁的「自我測試」按鈕與 test.mjs（無頭瀏覽器）共用。
import { AudioEngine, offlineEngine } from '/src/core/audio.js';

export const BASE = '/assets/audio/';
export const GUNS = ['carbine', 'ak', 'shotgun', 'pistol', 'sniper', 'lmg'];
export const SURF = ['plaster', 'concrete', 'tile', 'wood', 'metal', 'glass', 'cloth', 'dirt', 'flesh'];
export const ZONES = ['ward', 'corridor', 'hall', 'basement', 'outdoor'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 介面測試（真正的 AudioContext）----------
export async function apiTest(au) {
  const R = [], ok = (name, pass, note = '') => R.push({ name, pass: !!pass, note: String(note) });
  const pos = (d, deg = 0) => [Math.sin(deg * Math.PI / 180) * d, 1.6, -Math.cos(deg * Math.PI / 180) * d];

  const cold = new AudioEngine(BASE);
  let threw = null;
  try {
    cold.setListener([0, 0, 0], [0, 0, -1], [0, 1, 0]); cold.setZone('ward'); cold.setVolume({ master: 0.5 }); cold.gun('ak', { pos: [1, 1, 1] }); cold.gun('ak', { self: true });
    cold.play('drip').stop(); cold.loop('tank_idle').setGain(1); cold.music('menu'); cold.duck(1, 1); cold.setMuffle(0.5); cold.explosion({ pos: [1, 0, 0] }); cold.step('tile'); cold.casing('wood');
  } catch (e) { threw = e; }
  ok('啟動前呼叫全部介面不丟例外', !threw, threw?.message ?? '');

  ok('AudioContext 執行中', au.ctx?.state === 'running', `${au.ctx?.sampleRate} Hz`);
  au.setListener([0, 1.6, 0], [0, 0, -1], [0, 1, 0]);
  await au.ready;

  const sfx = Object.keys(au._man.sfx), dead = [];
  for (const n of sfx) {
    const S = au._man.sfx[n], C = au._man.cats[S.c];
    for (let i = 0; i < S.f.length; i++) {
      const h = au.play(n, { pos: C.ref ? pos(C.ref) : undefined });
      if (h.dead) dead.push(n);
      h.stop(0.005);
    }
    if (dead.length > 20) break;
    if (au.voices.length > 20) await wait(30);
  }
  ok(`逐一播放 ${sfx.length} 種短音的每個變化`, !dead.length, dead.join(' '));
  const files = sfx.reduce((s, n) => s + au._buf.get(n).list.filter(Boolean).length, 0);
  ok('短音全部解碼成功', files === sfx.reduce((s, n) => s + au._man.sfx[n].f.length, 0), `${files} 檔`);

  const L = [];
  for (const n of Object.keys(au._man.loops)) {
    const h = au.loop(n, { fade: 0.05, once: false });
    await h.ready;
    if (!h.v || h.v.dead) L.push(n);
    h.setGain(0.2, 0.05); h.setRate(1.02); h.stop(0.05);
  }
  ok(`${Object.keys(au._man.loops).length} 個長檔可載入、播放、停止`, !L.length, L.join(' '));

  const g = [];
  for (const id of GUNS) for (const o of [{ self: true }, { self: true, suppressed: true }, { pos: pos(5, 40) }, { pos: pos(28, -70) }, { pos: pos(90, 160) }, { pos: pos(9, 90), suppressed: true }]) {
    if (au.gun(id, o).dead) g.push(id + JSON.stringify(o));
    await wait(12);
  }
  ok('六種槍 × 自己、消音、近、中、遠、敵人消音', !g.length, g.join(' '));

  const s = [];
  for (const f of [...SURF, 'gravel', '不存在的表面']) {
    if (au.impact(f, { pos: pos(4) }).dead) s.push('impact ' + f);
    if (au.step(f, { pos: pos(3), run: true, gain: 1 }).dead) s.push('step ' + f);
    if (au.step(f).dead) s.push('step 自己 ' + f);
    if (au.casing(f, { pos: pos(1.2) }).dead) s.push('casing ' + f);
    await wait(40);
  }
  ok('擊中、腳步、彈殼 × 全部表面（含未知表面的退路）', !s.length, s.join(' '));

  const lp = au.loop('tank_move', { pos: pos(20), fade: 0.1 });
  lp.setPos(pos(12, 30)); lp.setRate(1.15); lp.setGain(0.7, 0.1);
  await wait(150);
  ok('坦克循環：移動、變速、音量', !lp.dead && au.voices.some((v) => v.name === 'tank_move'));
  lp.stop(0.1);
  await wait(260);
  ok('循環停止後釋放', !au.voices.some((v) => v.name === 'tank_move'));

  for (const z of ZONES) { au.setZone(z, 0.05); au.gun('carbine', { self: true }); await wait(70); }
  ok('五個 zone 的殘響切換', au.zone === 'outdoor' && Object.keys(au._conv).length === 5);
  for (const m of ['menu', 'calm', 'combat', 'boss']) { au.music(m, 0.1); await au._music.h?.ready; await wait(60); }
  ok('配樂四段切換', au._music.name === 'boss' && !!au._music.h?.v);
  au.music(null, 0.1);

  au.duck(1, 0.3); au.setMuffle(1); await wait(200);
  const f1 = au._muf.frequency.value;
  au.setMuffle(0); await wait(500);
  const f2 = au._muf.frequency.value;
  ok('悶聲開關', f1 < 1200 && f2 > 12000, `${Math.round(f1)} Hz → ${Math.round(f2)} Hz`);
  au.explosion({ pos: pos(4) }); await wait(120); au.explosion({ pos: pos(60) });
  ok('爆炸（近處耳鳴、遠處版本）', au._ring && au.voices.some((v) => v.name === 'explosion_far'));
  au.setOccluder(() => 1);
  const muffled = au.play('step_tile', { pos: pos(4) }) && au.voices.at(-1).lp.frequency.value;
  ok('坦克主砲近遠版', !au.gun('tank', { pos: pos(30) }).dead && !au.gun('tank', { pos: pos(90) }).dead && au.voices.some((v) => v.name === 'tank_fire_far'));
  ok('遮蔽回呼會壓低頻寬', muffled < 2500, `${Math.round(muffled)} Hz`);
  au.setOccluder(null);

  au.autoAmbience = false;      // 試聽頁每幀都會觸發環境點音，會混進計數
  const short = () => au.voices.filter((v) => v.cat !== 'long');
  let hr = 0;
  for (let i = 0; i < 260; i++) { au.gun(GUNS[i % 6], { pos: pos(6 + i % 40, i * 37) }); au.impact(SURF[i % 9], { pos: pos(3 + i % 9, i * 53) }); hr = Math.max(hr, au.stats().hrtf); }
  const live = short().filter((v) => !v.dying).length;
  ok('520 個聲音同時觸發：發聲數不超過上限', live <= au.maxVoices && hr <= au.maxHrtf, `存活 ${live}／上限 ${au.maxVoices}，HRTF ${hr}／${au.maxHrtf}`);
  for (let i = 0; i < 45 && short().length; i++) await wait(200);
  ok('結束後全部釋放', !short().length, short().map((v) => v.name).join(' '));
  au.autoAmbience = true;

  {
    const lamps = Array.from({ length: 8 }, (_, i) => au.loop('lamp_buzz', { pos: pos(30, i * 45) }));
    for (let i = 0; i < 120; i++) au.impact(SURF[i % 9], { pos: pos(3 + i % 9, i * 53) });
    const shot = au.gun('ak', { pos: pos(10) });
    ok('滿載時循環不被關掉、重要的聲音仍能擠進來', lamps.every((h) => !h.dead) && !shot.dead, `循環存活 ${lamps.filter((h) => !h.dead).length}／8`);
    lamps[0].setPos(pos(200)); au._tick = -1; au.setListener([0, 1.6, 0], [0, 0, -1], [0, 1, 0]);
    ok('太遠的循環停止方位運算', au.voices.filter((v) => v.name === 'lamp_buzz' && v.far).length === 1);
    lamps.forEach((h) => h.stop(0.02));
  }
  {
    let h;
    const b = await render(au, 1.2, [[0.05, (e) => { h = e.loop('fire_loop', { fade: 1.2 }); }], [0.6, () => h.stop(0.3)]]);
    const x = b.getChannelData(0), k = 28160, a = rms(x, k - 2400, k), c = rms(x, k + 480, k + 1440), z = rms(x, 48000, 57000);
    ok('淡入途中停止：從當下音量往下收，不跳動', a > 1e-3 && c / a > 0.45 && c / a < 1.3 && z < a * 0.05, `停止前後 ${r1(dB(c / a))} dB`);
  }
  for (const first of ['load', 'resume']) {
    const e = new AudioEngine(BASE);
    if (first === 'resume') await e.resume();
    e.setZone('hall'); e.music('calm');
    await e.load(); await e.resume(); await e._music.h?.ready;
    ok(first === 'load' ? '先設場所與配樂再載入、啟動' : '先啟動再載入', !!e._conv.hall && !!e._amb.h && !!e._music.h?.v);
    await e.ready; await e.ctx.close();
  }

  let e44 = null;
  try { const b = await render(au, 0.6, [[0.02, (e) => { e.gun('ak', { self: true }); e.setZone('hall', 0.05); }]], { zone: 'corridor', rate: 44100 }); if (rms(b.getChannelData(0), 0, b.length) < 1e-4) e44 = '沒有聲音'; } catch (e) { e44 = e.message; }
  ok('44.1 kHz 裝置：殘響與切換 zone', !e44, e44 ?? '');

  const t0 = performance.now();
  for (let i = 0; i < 400; i++) au.setListener([i * 0.01, 1.6, 0], [0, 0, -1], [0, 1, 0]);
  const t1 = performance.now();
  for (let i = 0; i < 60; i++) au.gun('ak', { pos: pos(8, i * 20) });
  const t2 = performance.now();
  ok('主執行緒成本', (t2 - t1) / 60 < 1.5, `setListener ${((t1 - t0) / 400 * 1000).toFixed(0)} µs、敵方開一槍 ${((t2 - t1) / 60 * 1000).toFixed(0)} µs`);
  ok('不存在的名稱不丟例外', au.play('沒有這個').dead);
  au.setVolume({ master: 0.8, sfx: 0.9, music: 0.5, voice: 1 });
  await au.suspend(); const sus = au.ctx.state; await au.resume();
  ok('暫停與恢復', sus === 'suspended' && au.ctx.state === 'running');
  au.setVolume({ master: 1, sfx: 1, music: 0.8, voice: 1 });
  return R;
}

// ---------- 離線算繪：跟遊戲走同一套訊號圖 ----------
export async function render(au, sec, events, { zone = null, rate = 48000 } = {}) {
  const C = new OfflineAudioContext(2, Math.ceil(sec * rate), rate);
  const e = offlineEngine(BASE, C, { autoAmbience: false, maxVoices: 60 });
  Object.assign(e, { _man: au._man, _buf: au._buf, _ir: { ...au._ir }, _loopBuf: au._loopBuf });
  e.setListener([0, 1.6, 0], [0, 0, -1], [0, 1, 0]);
  if (zone) e.setZone(zone);
  const ev = [...events].sort((a, b) => a[0] - b[0]), step = 1280;
  let k = 0;
  const run = async (from) => {      // 只能停在 128 的倍數，剩下的零頭用 delay 補，時間點仍然準
    const p = [];
    while (k < ev.length && ev[k][0] < from + step / rate) { const [t, fn] = ev[k++]; p.push(fn(e, Math.max(0, t - from))); }
    await Promise.all(p);
  };
  for (let i = 1; i * step < sec * rate - 256; i++) C.suspend(i * step / rate).then(async () => { await run(i * step / rate); C.resume(); });
  await run(0);
  return C.startRendering();
}

const rms = (x, a, b) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
const dB = (v) => 20 * Math.log10(v + 1e-9);
const r1 = (v) => Math.round(v * 10) / 10;

function centroid(x, sr) {      // 以差分能量估重心頻率，不必做 FFT
  let a = 0, b = 0;
  for (let i = 1; i < x.length; i++) { a += x[i] * x[i]; const d = x[i] - x[i - 1]; b += d * d; }
  return Math.round(Math.asin(Math.min(1, Math.sqrt(b / (a + 1e-12)) / 2)) / Math.PI * sr);
}

export async function measure(au) {
  const M = {}, at = (d, deg) => [Math.sin(deg * Math.PI / 180) * d, 1.6, -Math.cos(deg * Math.PI / 180) * d];
  // 方位：同一槍放在四個方向，看左右耳音量差與前後音色差
  M.direction = [];
  for (const [n, deg] of [['前', 0], ['右', 90], ['後', 180], ['左', 270], ['右前 30°', 30]]) {
    const b = await render(au, 0.6, [[0.05, (e, d) => { e.play('gun_ak_near', { pos: at(8, deg), delay: d, vary: false, wet: 0 }); }]]);
    const [l, r] = [b.getChannelData(0), b.getChannelData(1)];
    M.direction.push({ 方向: n, 左dB: r1(dB(rms(l, 2400, 9600))), 右dB: r1(dB(rms(r, 2400, 9600))), 重心Hz: centroid(deg > 180 ? l : r, b.sampleRate) });
  }
  M.distance = [];
  for (const d of [3, 8, 15, 30, 50, 80, 120]) {
    const b = await render(au, 1.6, [[0.05, (e, dl) => { e.gun('ak', { pos: at(d, 25), gain: 1 }); }]], { zone: 'corridor' });
    const x = b.getChannelData(1), pk = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), on = x.findIndex((v) => Math.abs(v) > pk * 0.1);
    M.distance.push({ 公尺: d, 峰值dB: r1(dB(pk)), 前100ms: r1(dB(rms(x, on, on + 4800))), 後段: r1(dB(rms(x, on + 9600, on + 38400))), 重心Hz: centroid(x.subarray(on, on + 9600), b.sampleRate), 起音ms: r1(on / 48 - 50) });
  }
  // 各 zone：玩家開一槍後的能量衰減（T20 外推成 RT60）
  M.zones = [];
  for (const z of ZONES) {
    const b = await render(au, 3.2, [[0.05, (e, d) => { e.gun('carbine', { self: true }); }]], { zone: z });
    const x = b.getChannelData(0), y = b.getChannelData(1), n = x.length, c = new Float64Array(n + 1);
    for (let i = n - 1; i >= 0; i--) c[i] = c[i + 1] + x[i] * x[i] + y[i] * y[i];
    const s = Math.round(0.05 * 48000), lv = (v) => { let i = s; while (i < n && 10 * Math.log10(c[i] / c[s]) > v) i++; return i; };
    const a1 = lv(-15), a2 = lv(-35);
    M.zones.push({ zone: z, 峰值dB: r1(dB(x.reduce((m, v) => Math.max(m, Math.abs(v)), 0))), '0–80ms': r1(dB(rms(x, s, s + 3840))), '150–400ms': r1(dB(rms(x, s + 7200, s + 19200))), '0.4–1s': r1(dB(rms(x, s + 19200, s + 48000))), RT60秒: r1((a2 - a1) / 48000 * 3), 左右相關: r1(corr(x, y, s + 4800, s + 38400)) });
  }
  // 壓限器自動補增益：小訊號進出差
  {
    const C = new OfflineAudioContext(1, 48000, 48000), o = C.createOscillator(), g = C.createGain(), c = C.createDynamicsCompressor(), k = au._comp;
    for (const p of ['threshold', 'knee', 'ratio', 'attack', 'release']) c[p].value = k[p].value;
    o.frequency.value = 1000; g.gain.value = 0.01; o.connect(g).connect(c).connect(C.destination); o.start();
    const b = (await C.startRendering()).getChannelData(0);
    M.makeup = r1(dB(rms(b, 24000, 48000) / (0.01 / Math.SQRT2)) * 10) / 10;
  }
  // 六種槍玩家視角的輸出響度
  M.guns = [];
  for (const id of GUNS) {
    const b = await render(au, 1.2, [[0.05, (e) => { e.gun(id, { self: true }); }]], { zone: 'ward' });
    const x = b.getChannelData(0), pk = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), on = x.findIndex((v) => Math.abs(v) > pk * 0.1);
    M.guns.push({ 槍: id, 峰值dB: r1(dB(pk)), 前100ms: r1(dB(rms(x, on, on + 4800))), '100–300ms': r1(dB(rms(x, on + 4800, on + 14400))), 重心Hz: centroid(x.subarray(on, on + 4800), 48000) });
  }
  // 循環接點：解碼後的緩衝在接點前後的跳動，跟一般相鄰樣本的跳動比
  M.seams = [];
  for (const [n, L] of Object.entries(au._man.loops)) if (L.loop) M.seams.push(await seam(n, await au._loopData(n), L.loop));
  for (const [n, S] of Object.entries(au._man.sfx)) if (S.loop) M.seams.push(await seam(n, au._buf.get(n).list[0], S.loop));
  return M;
}

async function seam(name, buf, loop) {
  const C = new OfflineAudioContext(1, 48000, 48000), s = C.createBufferSource();
  s.buffer = buf; s.loop = true; s.loopStart = loop[0]; s.loopEnd = loop[1];
  s.connect(C.destination); s.start(0, loop[1] - 0.5);
  const x = (await C.startRendering()).getChannelData(0), j = 24000;
  let at = 0, all = 0;
  for (let i = 1200; i < 46000; i++) { const d = Math.abs(x[i] - 2 * x[i - 1] + x[i - 2]); if (Math.abs(i - j) < 60) at = Math.max(at, d); else all = Math.max(all, d); }
  return { 循環: name, 接點突跳: r1(dB(at / (all + 1e-9))), 突跳dBFS: r1(dB(at)) };      // ≤ 0 表示接點沒有比平常的波形更突兀
}

function corr(a, b, i0, i1) { let ab = 0, aa = 0, bb = 0; for (let i = i0; i < i1; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; } return ab / Math.sqrt(aa * bb + 1e-20); }

// ---------- 20 秒模擬交戰 ----------
export function battle() {
  const E = [], on = (t, f) => E.push([t, f]);
  const say = (t, n, o = {}) => on(t, (e, d) => { e.play(n, { ...o, delay: d + (o.delay ?? 0) }); });
  const foe = (t, id, p, n, rpm, hits) => { for (let i = 0; i < n; i++) { const tt = t + i * 60 / rpm; on(tt, (e) => { e.gun(id, { pos: p }); }); if (hits) on(tt + 0.05, (e) => { if (i % 2) e.play('whiz', { pos: [hits.x + (i % 3 - 1), 1.7, 0.6] }); e.impact(hits.s, { pos: [hits.x * 1.6, 1.3 + 0.3 * (i % 3), 1.5 + i * 0.4] }); }); } };
  const me = (t, id, n, rpm, surf, p, floor = 'tile') => { for (let i = 0; i < n; i++) { const tt = t + i * 60 / rpm; on(tt, (e) => { e.gun(id, { self: true }); }); on(tt + 0.03, (e) => { e.impact(surf, { pos: [p[0] + 0.4 * (i % 3), p[1], p[2]] }); }); on(tt + 0.55, (e) => { e.casing(floor, { pos: [0.7, 0, -0.2 + 0.2 * (i % 4)], shotgun: id === 'shotgun' }); }); } };

  on(0, (e) => { e.setZone('corridor', 0.05); e.ambience('amb_corridor', 0.3); e.music('calm', 0.3); return Promise.all([e._amb.h.ready, e._music.h.ready]); });
  for (let i = 0; i < 6; i++) on(0.3 + i * 0.5, (e) => { e.step('tile', { run: false }); });
  say(1.0, 'eye_on', { pos: [-5, 1.7, -11] });
  say(1.3, 'radio_alert', { pos: [-5, 1.6, -11] });
  on(2.3, (e) => { e.music('combat', 0.6); return e._music.h.ready; });
  foe(2.5, 'ak', [-5, 1.5, -11], 5, 600, { x: 1.2, s: 'plaster' });
  me(3.5, 'carbine', 6, 760, 'concrete', [-4.6, 1.5, -11.5]);
  on(3.75, (e) => { e.impact('flesh', { pos: [-5, 1.4, -11] }); e.play('hit_marker'); });
  on(4.0, (e) => { e.play('hit_kill'); e.play('eye_off', { pos: [-5, 1.7, -11] }); e.play('enemy_death', { pos: [-5, 1.6, -11] }); });
  say(4.45, 'body_fall', { pos: [-5, 0.2, -11] });
  foe(4.9, 'carbine', [7, 1.5, -20], 4, 700, { x: -1.4, s: 'tile' });
  say(5.0, 'radio_combat', { pos: [7, 1.6, -20] });
  say(5.7, 'carbine_mag_out'); say(6.45, 'carbine_mag_in'); say(7.0, 'carbine_bolt');
  foe(6.2, 'shotgun', [4, 1.5, -7], 1, 60, { x: 0.8, s: 'wood' });
  for (let i = 0; i < 5; i++) on(6.5 + i * 0.33, (e) => { e.step('concrete', { pos: [4 - i * 0.3, 0, -7 + i * 0.7], run: true }); });
  me(7.6, 'carbine', 4, 760, 'glass', [3, 1.4, -5]);
  say(7.8, 'glass_break', { pos: [3, 1.4, -5] });
  say(8.4, 'grenade_pin'); say(8.75, 'throw');
  for (const [t, x] of [[9.2, 2], [9.5, 2.6], [9.7, 3]]) say(t, 'grenade_bounce', { pos: [x, 0, -7], gain: 1.2 - (t - 9.2) });
  on(10.2, (e) => { e.explosion({ pos: [3.2, 0.3, -7.5] }); });
  say(10.4, 'wood_break', { pos: [3.5, 0.5, -7] });
  say(11.2, 'hurt');
  on(12.0, (e) => { e.setZone('basement', 0.5); e.ambience('amb_basement', 0.5); return e._amb.h.ready; });
  foe(12.2, 'lmg', [-14, 1.5, -26], 9, 640, { x: -1.6, s: 'metal' });
  me(13.6, 'ak', 8, 600, 'metal', [-8, 1.5, -15], 'concrete');
  foe(14.2, 'sniper', [22, 4, -58], 1, 60, { x: 1.5, s: 'concrete' });
  on(15.0, (e) => { e._tank = e.loop('tank_move', { pos: [16, 1, -24], fade: 0.5 }); e._trk = e.loop('tank_tracks', { pos: [16, 0.3, -24], fade: 0.5 }); });
  on(16.2, (e) => { e.gun('tank', { pos: [15, 2, -22] }); });
  on(16.35, (e) => { e.explosion({ pos: [6, 0.5, -8], size: 1.1 }); });
  me(17.0, 'shotgun', 2, 75, 'metal', [12, 1.4, -18], 'concrete');
  say(17.4, 'tank_hit', { pos: [15, 1.6, -21] });
  on(18.4, (e) => { e._tank.stop(0.6); e._trk.stop(0.4); e.play('tank_explode', { pos: [15, 1.5, -21] }); });
  on(18.9, (e) => { e.music(null, 1.0); });
  return E;
}

export const renderBattle = (au) => render(au, 20, battle());
