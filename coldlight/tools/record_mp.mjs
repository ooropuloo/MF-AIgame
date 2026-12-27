// 多人實機錄影：兩個自動玩家在同一間房裡打（任務合作或對戰），畫面、介面、聲音、連線逐格同步，機器再慢成品也是順的。
// 做法：兩個分頁和房間伺服器（server/hall.mjs，跑在這支程式的另一條執行緒）共用一個虛擬時鐘。每一格：伺服器的訊息送進分頁 → 兩邊各走一格 → 截圖 → 分頁送出的訊息交給伺服器走一格。
// 不經過網路，所以不會佔到正式伺服器的房間，也不用等訊息送達；同一組參數每次都是同一場。網頁檔案由 --base 的網址提供（server.mjs 或 vite）。
//   挑片段：node tools/record_mp.mjs <輸出前綴> --mode=team --ch=l1 --sec=90 --dry        不畫，把兩個人每 0.1 秒的狀態寫進 <前綴>_dry.json
//   看小圖：node tools/record_mp.mjs <輸出前綴> --mode=team --ch=l1 --sec=60 --scout=20-60  每 0.5 秒一張 → <前綴>_a_scout/、<前綴>_b_scout/（a 是房主）
//   錄片段：node tools/record_mp.mjs <輸出前綴> --mode=team --ch=l1 --win=30-40 --view=b   → <前綴>_b_1.mp4
//   其他：--mode=duel（地圖固定手術教室） --seed= --size=540x960 --dpr=2 --tall --q=high --fps=30 --crf=16 --diff=normal --names=冷光,夜鶯 --base=網址 --keep（留著法術圖示）
//   自動玩家：--hip=ab（這些人不開鏡，畫面才看得到隊友） --lag=a（這個人讓隊友走前面） --err=1.2,1.2 --turn=210,210 --react=.34,.34（依序是 a、b） --torch（開手電筒）
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const mulberry = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
if (isMainThread) await main(); else await hall();

// ------------------------------------------------------------ 房間伺服器：時鐘由主程式撥
async function hall() {
  const real = setTimeout, day = Date.now(); let t = 1000, id = 0; const T = new Map(), add = (f, ms, every) => { T.set(++id, { f, due: t + ms, every }); return id; };
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => t } }); Date.now = () => day + t; globalThis.setTimeout = (f, ms = 0) => add(f, ms); globalThis.setInterval = (f, ms) => add(f, ms, ms); globalThis.clearTimeout = globalThis.clearInterval = i => { T.delete(i); }; Math.random = mulberry(workerData.seed + 9);
  const { EventEmitter } = await import('node:events'), H = await import('../server/hall.mjs'); let out = []; H.setup({ log: s => parentPort.postMessage({ log: s }) });
  const ws = [0, 1].map(i => { const w = new EventEmitter(); return Object.assign(w, { readyState: 1, bufferedAmount: 0, send: d => { out.push([i, String(d)]); }, close: () => { w.readyState = 3; w.emit('close', 1000); }, terminate: () => { w.readyState = 3; w.emit('close', 1006); }, ping: () => w.emit('pong') }); }); for (const w of ws) H.connect(w, '127.0.0.1');
  parentPort.on('message', async ({ ms, msgs, go }) => {
    if (go) { const a = t; t = Math.ceil(a / 2e4) * 2e4; for (const q of T.values()) q.due = q.every ? t + q.every : q.due + t - a; }   // 等載入的時間每次不同：開打前撥到整數，同一組參數才會是同一場
    for (const [i, s] of msgs) ws[i].emit('message', s, false); if (go) for (let n = 0; n < 2000 && out.filter(o => o[1].startsWith('{"t":"go"')).length < 2; n++) await new Promise(r => real(r, 10));   // 開場要載入碰撞資料，時鐘先停著等
    const end = t + ms; for (;;) { let b = null; for (const [k, q] of T) if (q.due <= end && (!b || q.due < b[1].due)) b = [k, q]; if (!b) break; const [k, q] = b; t = Math.max(t, q.due); if (q.every) q.due += q.every; else T.delete(k); q.f(); } t = end; parentPort.postMessage({ out }); out = [];
  }); parentPort.postMessage({ ready: 1 });
}

// ------------------------------------------------------------ 分頁裡：時鐘、連線的替身、固定亂數
function inject({ seed, name, spells }) {
  const R = window.__real = { st: setTimeout.bind(window), si: setInterval.bind(window), now: performance.now.bind(performance) }, day = Date.now() - R.now(), T = new Map(); let live = true, t = 0, id = 1e6; const now = () => live ? R.now() : t;
  const add = (f, ms, every, a) => { T.set(++id, { f, a, due: now() + (+ms || 0), every }); return id; }, fire = end => { for (let g = 0; g < 1e4; g++) { let b = null; for (const [k, q] of T) if (q.due <= end && (!b || q.due < b[1].due)) b = [k, q]; if (!b) return; const [k, q] = b; if (!live) t = Math.max(t, q.due); if (q.every) q.due = live ? end + q.every : q.due + q.every; else T.delete(k); try { q.f(...q.a); } catch (e) { console.error(e); } } };
  performance.now = now; Date.now = () => day + now(); window.setTimeout = (f, ms, ...a) => add(f, ms, 0, a); window.setInterval = (f, ms, ...a) => add(f, ms, Math.max(1, +ms || 0), a); window.clearTimeout = window.clearInterval = i => { T.delete(i); }; R.si(() => live && fire(R.now()), 4); window.__clock = { stop() { const a = R.now(); t = Math.ceil(a / 1e5) * 1e5; live = false; for (const q of T.values()) q.due = q.every ? t + q.every : t + Math.ceil(Math.max(0, q.due - a) / 1000) * 1000; G.net.link.heard = t; }, step(ms) { const e = t + ms; fire(e); t = e; } };
  let sock = null; const box = []; window.WebSocket = class { constructor() { this.readyState = 0; sock = this; R.st(() => { this.readyState = 1; this.onopen?.(); }, 30); } send(d) { if (typeof d === 'string') box.push(d); } close() { this.readyState = 3; } addEventListener() {} removeEventListener() {} };
  window.__swap = L => { for (const s of L) sock?.onmessage?.({ data: s }); return box.splice(0); };
  try { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('cold.settings', JSON.stringify({ name, pub: false })); localStorage.setItem('cold.save', JSON.stringify({ unlocked: 3, grades: {}, ups: [] })); } catch { /* 無 */ }
  if (!spells) addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '.am .mt,.touch .b.meteor,.touch .b.hydra{display:none!important}' })));
  // 遊戲邏輯用一組亂數，畫面、音效、等待期間用另一組：電腦快慢、有沒有畫都不會改變過程（跟 record.mjs 相同）
  const gen = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, own = gen(seed + 2); Math.random = gen(seed); let game; Object.defineProperty(window, 'G', { configurable: true, get: () => game, set: v => { game = v; v.manual = true; } });
  const quiet = (o, k) => { const f = o[k]; o[k] = function (...x) { const r = Math.random; Math.random = own; try { return f.apply(this, x); } finally { Math.random = r; } }; };
  window.__fix = G => { const main = gen(seed + 1); quiet(G, 'draw'); for (const o of [G.audio, G.fx]) for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(Object.getPrototypeOf(o)))) if (k !== 'constructor' && typeof d.value === 'function') quiet(o, k); window.__rng = on => { Math.random = on ? main : own; }; };
}

/** 兩邊都載好、時鐘停住之後：接上離線音訊、放進自動玩家，準備一格一格走 */
async function setup({ end, fps, seed, bot, hip, lag, torch, tall, src }) {
  const B = await import(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))), A = G.audio, wait = s => new Promise(r => __real.st(r, s * 1000)), off = new OfflineAudioContext(2, Math.ceil((end + .1) * 48000), 48000);
  A._attach(off); A._offline = true; A.resume = () => Promise.resolve(); A.suspend = () => Promise.resolve(); G.applySettings(); __fix(G); __rng(0); if (tall) { document.head.append(Object.assign(document.createElement('style'), { textContent: '#ui{font-size:18px}' })); G.e.q.w = 1920; G.e.q.h = 1080; G.e.w = 0; G.e.resize(); }
  const brain = B.makeBot(G, { seed, ...bot }), draw = G.draw, cull = function () { const e = this.e, c = e.cam; c.updateMatrixWorld(); this.fr ??= new THREE.Frustum(); this.fr.setFromProjectionMatrix((this.fm ??= new THREE.Matrix4()).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); this.level.cull(this.fr, c); this.dir.render(); }; let idle = 0;
  G.bot = dt => {
    brain(dt); const I = G.input; if (hip) I.down.delete('ads'); if (torch && !G.player.dead) G.fx.torch = true; for (const k of ['meteor', 'hydra']) { I.hit.delete(k); I.down.delete(k); }
    if (lag) { const m = G.match?.dir.mates?.[0], p = G.player, g = G.goal, d = q => Math.hypot(q.x - g.x, q.z - g.z), fight = G.dir.list.some(f => !f.dead && f.los); if (m && !m.dead && g && !fight && d(p.pos) < d(m.pos) + 2.2 && idle < 5) { idle += dt; I.stick.x = I.stick.y = 0; I.down.delete('sprint'); const q = p.cam, y = Math.atan2(-(m.pos.x - q.x), -(m.pos.z - q.z)), e = Math.atan2(Math.sin(y - p.yaw), Math.cos(y - p.yaw)) * 57.3; I.dx = -Math.max(-150 * dt, Math.min(150 * dt, e * dt * 5)); } else idle = Math.max(0, idle - dt * .5); }
  };
  const done = off.startRendering(), v = new THREE.Vector3(); let said = null, miss = 0, go = off.suspend(0); window.__wait = wait;
  /** 走一格：k 第幾格、L 伺服器送來的訊息、show 要不要畫 */
  window.__frame = async (k, L, show) => {
    if (k) { go = off.suspend(k / fps); off.resume(); } await go; __rng(1); let out = __swap(L); const n = Math.round(60 / fps); G.draw = show ? draw : cull; for (let i = 0; i < n; i++) { __clock.step(1000 / 60); G.tick(1 / 60 * (G.timeScale ?? 1), 1 / 60); G.input.end(); for (let j = 0; j < 12; j++) await null; } __rng(0); out = out.concat(__swap([]));
    if (show) G.draw(1 / fps); for (const q of document.getAnimations()) { q.pause(); const e = q.effect.getComputedTiming().endTime, c = (q.currentTime || 0) + 1000 / fps; if (c >= e) q.finish(); else q.currentTime = c; }
    if (A._sid && A._sid !== said) { if (A._line || ++miss > 30) { said = A._sid; miss = 0; } else await wait(.03); }
    let row = null; if (k % 3 === 0) { const P = G.player, c = G.e.cam, s = G.stats, r = x => +x.toFixed(2), see = q => { v.set(q.pos.x, q.pos.y + 1.2, q.pos.z); const w = G.world.sees(c.position, v.clone(), .3), l = v.distanceTo(c.position); v.project(c); return w && v.z < 1 && Math.abs(v.x) < .85 && Math.abs(v.y) < .95 ? l : 0; }, m = G.match?.dir.mates?.[0], h = G.world.cast(c.position, P.fwd, 40), E = G.match?.duel ? [] : G.dir.list.filter(f => !f.dead && f.t.root.visible).map(see).filter(Boolean);
      row = [r(k / fps), s.kills, s.shots, Math.round(P.hp), +P.dead, r(P.ads), r(P.yaw), h ? r(h.dist) : 40, m && !m.dead ? r(see(m)) : 0, m ? r(m.pos.distanceTo(P.pos)) : 99, m?.shots ?? 0, E.length, E.length ? r(Math.min(...E)) : 99, G.match?.stage ?? 0, r(P.pos.x), r(P.pos.z), G.state === 'play' && !G.cine ? 1 : 0]; }
    return { out, row };
  };
  window.__sound = async () => { off.resume(); const b = await done, L = b.getChannelData(0), Q = b.getChannelData(1), o = new Int16Array(L.length * 2); for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, Q[i])) * 32767; } const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
}

// ------------------------------------------------------------ 主程式
async function main() {
  const { spawn } = await import('node:child_process'), fs = (await import('node:fs')).default, os = (await import('node:os')).default, path = (await import('node:path')).default, { chromium } = await import('./pw.mjs');
  const a = process.argv.slice(2), opt = Object.fromEntries(a.filter(x => x.startsWith('--')).map(x => { const [k, ...v] = x.slice(2).split('='); return [k, v.join('=') || '1']; })), [pre] = a.filter(x => !x.startsWith('--')), range = s => s.split(',').map(x => x.split('-').map(Number));
  const team = opt.mode !== 'duel', ch = team ? opt.ch || 'l1' : 'm1', seed = +(opt.seed || 7), fps = +(opt.fps || 30), [w, h] = (opt.size || '1280x720').split('x').map(Number), dpr = +(opt.dpr || 1), wins = opt.win ? range(opt.win) : [], scout = opt.scout ? opt.scout === '1' ? [0, 1e9] : range(opt.scout)[0] : null, end = wins.length ? Math.max(...wins.map(x => x[1])) : +(opt.sec || 60), views = (opt.view || 'ab').split('').map(c => 'ab'.indexOf(c)), names = (opt.names || '冷光,夜鶯').split(','), two = (k, d) => (opt[k] || d).split(',').map(Number), t0 = Date.now(), say = (...x) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), ...x);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aigame_mp_')), sleep = s => new Promise(r => setTimeout(r, s * 1000)), P = [], C = [], vids = []; let code = 1;
  const srv = new Worker(new URL(import.meta.url), { workerData: { seed } }), wake = []; await new Promise(r => srv.on('message', m => { if (m.log) say('伺服器', m.log.replace(/\d{4}/, '****')); else if (m.ready) r(); else wake.shift()?.(m.out); })); srv.on('error', e => say('★ 伺服器', e.stack)); const serve = (ms, msgs, go) => new Promise(r => { wake.push(r); srv.postMessage({ ms, msgs, go }); });
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=OptimizationGuideModelDownloading'] });
  const guard = setTimeout(async () => { say('★ 超過時間，中止'); await Promise.race([b.close(), sleep(4)]); process.exit(2); }, +(opt.max || 1500) * 1000); guard.unref();
  try {
    for (const i of [0, 1]) { const c = C[i] = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr }), p = P[i] = await c.newPage(); p.on('pageerror', e => say('PAGEERROR', 'ab'[i], e.message)); p.on('console', m => m.type() === 'error' && !/404|405|Failed to load/.test(m.text()) && say('頁面', 'ab'[i], m.text().slice(0, 300))); await p.addInitScript(inject, { seed: seed + i * 1000, name: names[i], spells: !!opt.keep }); }
    for (const [i, p] of P.entries()) { await p.goto(`${opt.base || 'http://127.0.0.1:6100/'}?q=${opt.q || 'mid'}&noscale&level=${ch}`); for (let n = 0; n < 1200 && !await p.evaluate('!!(window.G&&(G.ready||G.lastError))'); n++) await sleep(.1); say('載入', 'ab'[i], await p.evaluate('G.lastError || G.state'), await p.evaluate(() => { const g = G.e.gl, x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : '不明'; })); }
    let mail = [[], []]; const held = [], ok = [0, 0], relay = async () => { const o = await Promise.all(P.map((p, i) => p.evaluate(L => __swap(L), mail[i]))), up = []; o.forEach((L, i) => L.forEach(s => { if (s.startsWith('{"t":"ok"')) { ok[i] = 1; held.push([i, s]); } else up.push([i, s]); })); mail = [[], []]; for (const [i, s] of await serve(5, up)) mail[i].push(s); await sleep(.02); }, till = async (f, t) => { for (let n = 0; n < 3000; n++) { await relay(); if (await f()) return; } throw new Error('等不到：' + t); };
    await P[0].evaluate(m => { G.net.open(); G.net.action('make', m); }, team ? 'team' : 'duel'); await till(() => P[0].evaluate(() => !!G.net.room), '開房'); if (team) { await P[0].evaluate(([c, d]) => { G.net.link.raw({ t: 'set', ch: c, diff: d }); }, [ch, opt.diff || 'normal']); await till(() => P[0].evaluate(c => G.net.room.ch === c, ch), '選章節'); }
    const room = await P[0].evaluate(() => G.net.room.code); await P[1].evaluate(c => { G.net.open(); G.net.code = c; G.net.join(); }, room); await till(() => P[0].evaluate(() => G.net.room.list.length === 2), '第二個人'); await P[0].evaluate(() => G.net.action('go')); await till(() => ok[0] && ok[1], '兩邊載入');
    await Promise.all(P.map(p => p.evaluate(async () => { for (let i = 0; i < 100 && !G.audio._say; i++) await new Promise(r => setTimeout(r, 100)); await G.audio.ready; await G.e.tex.full?.(); })));   // 語音和最清楚那層貼圖要用到計時器，停時鐘之前補完
    // 兩邊都好了：時鐘停住，從這裡開始一格一格走
    const src = fs.readFileSync(new URL('./test/bot.js', import.meta.url), 'utf8'), err = two('err', '1.2,1.2'), turn = two('turn', '210,210'), react = two('react', '.34,.34'); await Promise.all(P.map(p => p.evaluate(() => __clock.stop()))); await Promise.all(P.map((p, i) => p.evaluate(setup, { end, fps, seed: seed + i * 31, bot: { watch: 2.4, err: err[i], turn: turn[i], react: react[i] }, hip: (opt.hip || '').includes('ab'[i]), lag: (opt.lag || '').includes('ab'[i]), torch: !!opt.torch, tall: !!opt.tall, src })));
    for (const [i, s] of await serve(0, held, true)) mail[i].push(s); say('開打', ch, '種子', seed);
    const cdp = await Promise.all(P.map((p, i) => C[i].newCDPSession(p))), rows = [[], []], inWin = t => wins.some(([s, e]) => t >= s - 1e-6 && t < e - 1e-6), near = t => wins.some(([s, e]) => t >= s - 1.5 && t < e), K = Math.round(end * fps); if (scout) for (const v of views) fs.mkdirSync(`${pre}_${'ab'[v]}_scout`, { recursive: true });
    for (const v of views) for (const [j] of wins.entries()) { const f = `${pre}_${'ab'[v]}_${j + 1}`; vids.push({ v, j, f, n: 0, p: spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', opt.crf || '16', '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', f + '.v.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] }) }); }
    const snap = async (v, scale, quality) => Buffer.from((await cdp[v].send('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: true, clip: { x: 0, y: 0, width: w, height: h, scale } })).data, 'base64');
    for (let k = 0; k < K; k++) {
      const t = k / fps, small = scout && k % Math.round(fps / 2) === 0 && t >= scout[0] && t <= scout[1], warm = scout && t >= scout[0] - .3 && t <= scout[1] && k % Math.round(fps / 2) > fps / 2 - 5, shot = inWin(t), R = await Promise.all(P.map((p, i) => p.evaluate(([k, L, s]) => __frame(k, L, s), [k, mail[i], views.includes(i) && !!(small || warm || near(t))]))); mail = [[], []]; R.forEach((r, i) => r.row && rows[i].push(r.row));
      const S = serve(1000 / fps, R.flatMap((r, i) => r.out.map(s => [i, s])));
      if (small) for (const v of views) fs.writeFileSync(`${pre}_${'ab'[v]}_scout/${String(Math.round(t * 10)).padStart(4, '0')}.jpg`, await snap(v, 270 / w, 80));
      if (shot) await Promise.all(views.map(async v => { const d = await snap(v, dpr, 96); for (const q of vids) if (q.v === v && t >= wins[q.j][0] - 1e-6 && t < wins[q.j][1] - 1e-6) { q.n++; if (!q.p.stdin.write(d)) await new Promise(r => q.p.stdin.once('drain', r)); } }));
      for (const [i, s] of await S) mail[i].push(s); if (k && k % (fps * 10) === 0) { const q = i => { const r = rows[i].at(-1); return `${'ab'[i]} 血${r[3]} 殺${r[1]} 發${r[2]} 在${r[14]},${r[15]}`; }; say(`第 ${t} 秒　階段 ${rows[0].at(-1)[13]}｜${q(0)}｜${q(1)}`); }
    }
    fs.writeFileSync(`${pre}_${wins.length ? 'rec' : 'dry'}.json`, JSON.stringify({ mode: team ? 'team' : 'duel', ch, seed, rows: { a: rows[0], b: rows[1] } }));
    if (vids.length) for (const v of views) {
      const raw = `${pre}_${'ab'[v]}.pcm`; fs.writeFileSync(raw, Buffer.from(await P[v].evaluate(() => __sound()), 'base64'));
      for (const q of vids.filter(q => q.v === v)) { q.p.stdin.end(); await new Promise(r => q.p.on('close', r)); const [s, e] = wins[q.j]; await new Promise((y, n) => spawn('ffmpeg', ['-y', '-v', 'error', '-i', q.f + '.v.mp4', '-f', 's16le', '-ar', '48000', '-ac', '2', '-ss', String(s), '-t', String(e - s), '-i', raw, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', q.f + '.mp4'], { stdio: 'inherit' }).on('close', c => c ? n(new Error('合成聲音失敗')) : y())); fs.rmSync(q.f + '.v.mp4'); say(q.f + '.mp4', q.n, '格', (fs.statSync(q.f + '.mp4').size / 1e6).toFixed(1), 'MB'); } fs.rmSync(raw);
    }
    say('完成'); code = 0;
  } catch (e) { say('失敗', (e.stack || e.message).slice(0, 700)); } finally { await Promise.race([b.close(), sleep(4)]); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* 檔案還被占用 */ } process.exit(code); }
}
