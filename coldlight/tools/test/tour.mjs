// 全程巡覽：機器人把一關走完，每隔幾秒存一格，最後拼成一張給人看。找場景穿幫、介面重疊、看不清楚的地方。
// 用法：node tools/test/tour.mjs <圖檔前綴> <關> [--every=7] [--phone] [--q=mid] [--seed=21] [--base=http://127.0.0.1:6100/] [--cols=4]
import { chromium } from '../pw.mjs';
import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const A = process.argv.slice(2), opt = (k, d) => A.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, [pre, lv] = A, phone = A.includes('--phone'), every = +opt('every', 7), q = opt('q', phone ? 'low' : 'mid'), [w, h] = phone ? [874, 402] : [1280, 720];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), files = []; let code = 0;
try {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone }), p = await c.newPage(); p.on('pageerror', e => { console.log('錯誤', e.message); code = 1; }); await p.routeWebSocket(/\?token=/, () => { });
  await p.goto(`${opt('base', 'http://127.0.0.1:6100/')}?q=${q}&level=${lv}&noscale`); await p.waitForFunction('window.G && G.ready', null, { timeout: 90000 });
  await p.evaluate(s => import(URL.createObjectURL(new Blob([s], { type: 'text/javascript' }))).then(m => { window.B = m; }), fs.readFileSync(new URL('./bot.js', import.meta.url), 'utf8')); await p.evaluate(() => G.e.tex.full?.());
  await p.evaluate(async seed => { G.manual = true; G.action('play'); await new Promise(r => setTimeout(r, 1200)); window.bot = B.makeBot(G, { seed, react: .32, err: 1.3 }); }, +opt('seed', 21));
  for (let i = 0; i < 90; i++) {
    const r = await p.evaluate(async s => { if (s) await B.sim(G, s, { bot: window.bot }); G.hud.update(1 / 60); G.draw(1 / 60); G.draw(1 / 60); return { st: G.state, t: G.time, g: G.mission.stage, d: G.stats.deaths, k: G.stats.kills, at: [G.player.pos.x, G.player.pos.y, G.player.pos.z, G.player.yaw * 57.3, G.player.pitch * 57.3].map(v => +v.toFixed(1)).join(',') }; }, i ? every : .6), f = `${pre}${String(i).padStart(2, '0')}.png`;
    await p.screenshot({ path: f }); files.push(f); console.log(`${String(i).padStart(2)} ${r.t.toFixed(0)}s 階段${r.g} 殺${r.k} 陣亡${r.d} ${r.st} @${r.at}`); if (r.st !== 'play' && r.st !== 'dead') break;
  }
} catch (e) { console.log('中斷', e.message.slice(0, 300)); code = 1; } finally { await b.close(); }
const cw = 480, ch = Math.round(cw * h / w); spawnSync('python', [fileURLToPath(new URL('../sheet.py', import.meta.url)), `${pre}all.jpg`, opt('cols', '4'), cw, ch, ...files], { stdio: 'inherit' }); process.exit(code);
