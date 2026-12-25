// 畫面資源被系統收走（手機切到別的 App 最常見）：不管在載入、換關還是遊玩時發生，都要停在「畫面中斷」並能重新載入
// 用法：node tools/test/lostgl.mjs [--base=http://127.0.0.1:6100/] [--shot=前綴]
import { chromium } from '../pw.mjs';
const A = process.argv.slice(2), opt = (k, d) => A.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, base = opt('base', 'http://127.0.0.1:6100/'), shot = opt('shot', ''); let bad = 0;
const ok = (n, v, x = '') => { console.log(v ? '通過' : '失敗', n, x); if (!v) bad++; };
const CASE = [['載入途中', 'boot', true], ['載入途中（沒有還回來）', 'boot', false], ['換關時', 'level', true], ['遊玩中', 'play', true]];
async function run([name, at, back], i) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  try {
    const p = await (await b.newContext({ viewport: { width: 874, height: 402 }, hasTouch: true, isMobile: true })).newPage(), errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 90))); await p.routeWebSocket(/\?token=/, () => { });
    await p.goto(base + '?q=low'); const ready = () => p.waitForFunction('window.G && G.ready', null, { timeout: 90000 });
    if (at === 'boot') { await p.waitForFunction('window.G && G.e && G.e.r && G.hud', null, { timeout: 60000 }); await p.waitForTimeout(700); } else { await ready(); if (at === 'level') { p.evaluate('void G.startLevel(1)').catch(() => { }); await p.waitForTimeout(400); } else { await p.tap('.menu [data-a=play]'); await p.waitForFunction(`G.state === 'play'`, null, { timeout: 60000 }); await p.waitForTimeout(500); } }
    await p.evaluate(`window.X = G.e.r.getContext().getExtension('WEBGL_lose_context'); X.loseContext()`); await p.waitForTimeout(300); if (back) await p.evaluate('X.restoreContext()'); await p.waitForTimeout(at === 'play' ? 1500 : 12000);
    const s = await p.evaluate(`({ st: G.state, on: G.hud.on, h: document.querySelector('.scr.on h2')?.textContent, h3: document.querySelector('.scr.on h3')?.textContent })`); if (shot) await p.screenshot({ path: `${shot}${i}.png` });
    ok(`${name}：停在提示`, s.st === 'lost' && s.on === 'lost' && s.h === '畫面中斷', JSON.stringify(s)); if (at === 'play') ok(`${name}：沒有程式錯誤`, !errs.length, errs[0] || '');
    await Promise.all([p.waitForNavigation({ timeout: 60000 }), p.tap('[data-a=reload]')]); await ready(); ok(`${name}：重新載入後回到選單`, await p.evaluate(`G.state === 'menu' && !G.e.gl.isContextLost()`));
  } catch (e) { ok(name, false, e.message.slice(0, 200)); } finally { await b.close(); }
}
for (let i = 0; i < CASE.length; i += 2) await Promise.all(CASE.slice(i, i + 2).map((c, j) => run(c, i + j))); process.exit(bad ? 1 : 0);
