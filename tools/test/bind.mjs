// 自訂鍵盤按鍵（單人）：點設定、改鍵、對調、取消、擋掉系統鍵、重新整理還在、還原預設，蹲著按跳。
// node tools/test/bind.mjs <截圖前綴> [--base=http://127.0.0.1:6100/]
import { chromium } from '../pw.mjs'; import { wait } from './fake.mjs';
const A = process.argv.slice(2), pre = A[0], base = A.find(a => a.startsWith('--base='))?.slice(7) ?? 'http://127.0.0.1:6100/'; let bad = 0;
const ok = (c, t) => { console.log((c ? '通過　' : '失敗　') + t); if (!c) bad++; };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio'] }), c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(); p.on('pageerror', e => ok(false, e.message));
const go = async () => { await p.goto(`${base}?q=low&noscale`); await p.waitForFunction(() => window.G?.ready, null, { timeout: 90000 }); await wait(.5); };
const txt = a => p.evaluate(a => document.querySelector(`[data-a=bind][data-v=${a}] kbd`).textContent, a), note = () => p.evaluate(() => document.querySelector('.kn').textContent), pick = a => p.click(`[data-a=bind][data-v=${a}]`);
const jump = async key => { await p.evaluate(() => { const q = G.player, y = q.pos.y; window.PEAK = 0; const t = setInterval(() => { PEAK = Math.max(PEAK, q.pos.y - y); }, 8); setTimeout(() => clearInterval(t), 1000); }); await p.keyboard.down(key); await wait(.08); await p.keyboard.up(key); await wait(1.1); return p.evaluate(() => PEAK); };
try {
  await go(); await p.click('.scr.on [data-a=settings]'); await wait(.3); await p.screenshot({ path: pre + '_set.png' }); await p.click('.scr.on [data-a=keys]'); await wait(.3); await p.screenshot({ path: pre + '_keys.png' });
  ok(await txt('jump') === '空白鍵', '預設跳躍是空白鍵');
  await pick('jump'); await p.screenshot({ path: pre + '_wait.png' }); await p.keyboard.press('Escape'); await wait(.3); ok(await txt('jump') === '空白鍵' && await p.evaluate(() => G.hud.on) === 'keys', 'ESC 取消，還留在這一頁');
  await pick('jump'); await p.keyboard.press('F5'); await wait(.2); ok(/換一顆/.test(await note()), '系統鍵擋掉：' + await note()); await p.keyboard.press('KeyG'); await wait(.3); ok(await txt('jump') === 'G' && await txt('nade') === '空白鍵', '跟手榴彈對調：' + await note());
  await pick('use'); await p.keyboard.press('Space'); await wait(.3); ok(await txt('use') === '空白鍵' && await txt('nade') === 'E', '空白鍵也能指定，不會誤觸按鈕：' + await note());
  await pick('light'); await p.keyboard.press('ArrowUp'); await wait(.3); ok(await txt('light') === '↑', '方向鍵可以指定'); await pick('pause'); await p.keyboard.press('KeyO'); await wait(.3); await p.screenshot({ path: pre + '_done.png' });
  await go(); ok(await p.evaluate(() => G.input.key('jump') + G.input.key('use') + G.input.key('light')) === 'G空白鍵↑', '重新整理後還在 ' + await p.evaluate(() => JSON.stringify(G.settings.keys)));
  await p.click('.scr.on [data-a=help]'); await wait(.3); const h = await p.evaluate(() => document.querySelector('.hk').innerText.replace(/\s+/g, ' ')); ok(/跳躍 G/.test(h) && /互動 空白鍵/.test(h), '操作說明跟著改：' + h); await p.screenshot({ path: pre + '_help.png' }); await p.keyboard.press('Escape'); await wait(.5);
  await p.click('.scr.on [data-a=play]'); await p.waitForFunction(() => G.state === 'play', null, { timeout: 60000 }); await wait(4); await p.evaluate(() => { G.god = true; G.dir.clear(); });
  let u = await jump('KeyG'); ok(u > .4, `單人按 G 跳 ${u.toFixed(2)}`); u = await jump('Space'); ok(u < .1, `空白鍵已經不是跳 ${u.toFixed(2)}`);
  await p.keyboard.press('KeyC'); await wait(.6); const low = await p.evaluate(() => G.player.crouching); u = await jump('KeyG'); ok(low && u > .4, `蹲著按一下就跳 ${u.toFixed(2)}`);
  await p.evaluate(() => G.hud.prompt('測試', 0)); ok(await p.evaluate(() => { G.hud.prompt('測試', 0); return document.querySelector('.pr kbd span').textContent; }) === '空白鍵', '畫面提示顯示新的鍵');
  await p.keyboard.press('KeyO'); await wait(.6); ok(await p.evaluate(() => G.state) === 'pause', '新的暫停鍵'); await p.keyboard.press('KeyO'); await wait(.6); ok(await p.evaluate(() => G.state) === 'play', '再按一次繼續'); await p.keyboard.press('Escape'); await wait(.6); ok(await p.evaluate(() => G.state) === 'pause', 'ESC 還是暫停');
  await p.click('.scr.on [data-a=settings]'); await wait(.3); await p.click('.scr.on [data-a=keys]'); await wait(.3); await p.click('[data-a=keysReset]'); await wait(.3); ok(await txt('jump') === '空白鍵' && await txt('nade') === 'G' && await p.evaluate(() => JSON.parse(localStorage.getItem('cold.settings')).keys && !Object.keys(JSON.parse(localStorage.getItem('cold.settings')).keys).length), '還原預設');
  for (let i = 0; i < 3; i++) { await p.keyboard.press('Escape'); await wait(.5); } u = await jump('Space'); ok(u > .4, `還原後空白鍵可以跳 ${u.toFixed(2)}`);
} catch (e) { ok(false, '中斷 ' + e.stack); } finally { await b.close(); }
console.log(bad ? `有 ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
