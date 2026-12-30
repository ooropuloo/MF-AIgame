// 鍵盤：真的按鍵（不是直接叫函式）。兩個瀏覽器用滑鼠和鍵盤開房、進場，兩邊都要能跳；再和單人對照。
// node tools/test/keys.mjs <截圖前綴> [--base=http://127.0.0.1:6100/] [--ch=l1]
import { chromium } from '../pw.mjs'; import { wait, until } from './fake.mjs';
const A = process.argv.slice(2), opt = (k, d) => A.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, pre = A[0], base = opt('base', 'http://127.0.0.1:6100/'), ch = opt('ch', 'l1'), mode = opt('mode', 'team'); let bad = 0;
const ok = (c, t) => { console.log((c ? '通過　' : '失敗　') + t); if (!c) bad++; return c; };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const open = async name => { const c = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(); p.on('pageerror', e => ok(false, name + ' ' + e.message)); await p.addInitScript(n => { if (!localStorage.getItem('cold.settings')) localStorage.setItem('cold.settings', JSON.stringify({ name: n })); if (!localStorage.getItem('cold.save')) localStorage.setItem('cold.save', JSON.stringify({ unlocked: 3, grades: {}, ups: [] })); }, name); await p.goto(`${base}?q=low&noscale`); await p.waitForFunction(() => window.G?.ready, null, { timeout: 90000 }); return p; };
/** 按一下 key，回報這一秒最高離地多少 */
const jump = async (p, key = 'Space') => { await p.bringToFront(); await p.evaluate(() => { const q = G.player, y = q.pos.y; window.PEAK = 0; window.WHY = []; const t = setInterval(() => { window.PEAK = Math.max(PEAK, q.pos.y - y); }, 8); setTimeout(() => clearInterval(t), 1000); }); await p.keyboard.down(key); await wait(.08); const s = await p.evaluate(() => ({ down: [...G.input.down], on: G.input.on, state: G.state, air: +G.player.air.toFixed(3), crouch: G.player.crouching, focus: document.activeElement?.outerHTML.slice(0, 80), dev: G.input.device, hud: G.hud.on })); await p.keyboard.up(key); await wait(1); return { up: +(await p.evaluate(() => PEAK)).toFixed(2), ...s }; };
try {
  const [p1, p2] = await Promise.all([open('阿冷'), open('小林')]);
  await p1.click('[data-a="n:open"]'); await wait(.6); await p1.click('[data-a="n:make"][data-v=' + mode + ']'); await until(() => p1.evaluate(() => G.net.room), 6); const code = await p1.evaluate(() => G.net.room.code);
  await p2.click('[data-a="n:open"]'); await wait(.6); await p2.evaluate(c => { G.net.code = c; G.net.join(); }, code); await until(() => p1.evaluate(() => G.net.room.list.length === 2), 6); if (mode === 'team') { await p1.click('[data-a="n:drop"]'); await p1.click(`.seg[data-k=ch] [data-v=${ch}]`); } await wait(.3); await p2.bringToFront(); const box = await p2.$('.scr.on input[type=text]'); if (await box?.isVisible()) { await box.click(); await p2.keyboard.type('a b'); } console.log('　隊友進場前焦點', await p2.evaluate(() => document.activeElement.tagName + ' ' + (document.activeElement.type || ''))); await p1.click('[data-a="n:go"]');
  ok(await until(async () => (await Promise.all([p1, p2].map(p => p.evaluate(() => !!G.match && G.state === 'play')))).every(Boolean), 60), '兩邊都進場'); await wait(1.5); for (const p of [p1, p2]) await p.evaluate(() => { G.god = true; });
  for (const [p, n] of [[p1, '房主'], [p2, '隊友']]) { for (let i = 0; i < 3; i++) { const r = await jump(p); ok(r.up > .4, `${n}第 ${i + 1} 次按空白鍵 ${JSON.stringify(r)}`); } await p.mouse.click(640, 360); await wait(.3); const r = await jump(p); ok(r.up > .4, `${n}點過畫面之後再按 ${JSON.stringify(r)}`); await p.keyboard.down('KeyW'); await wait(.4); const w = await jump(p); await p.keyboard.up('KeyW'); ok(w.up > .4, `${n}邊走邊跳 ${JSON.stringify(w)}`); }
  if (mode === 'team') {   // 特殊狀態
  const T = async (p, n, key) => { const r = await jump(p, key); return ok(r.up > .4, `${n} ${JSON.stringify(r)}`); };
  await p1.keyboard.down('KeyW'); await p1.keyboard.down('ShiftLeft'); await wait(.5); await T(p1, '衝刺中跳'); await p1.keyboard.up('ShiftLeft'); await p1.keyboard.up('KeyW');
  await p1.mouse.down({ button: 'right' }); await wait(.4); await T(p1, '開鏡中跳'); await p1.mouse.up({ button: 'right' });
  await p1.keyboard.press('KeyT'); await wait(1); await T(p1, '開麥克風後');
  await p1.keyboard.press('KeyP'); await wait(.8); console.log('　暫停後', await p1.evaluate(() => G.hud.on + ' ' + G.state)); await p1.evaluate(() => document.querySelector('.scr.on [data-a="resume"], .scr.on [data-a^="n:"]')?.outerHTML).then(h => console.log('　', h)); await p1.keyboard.press('Escape'); await wait(.8); console.log('　返回後', await p1.evaluate(() => G.hud.on + ' ' + G.state + ' on=' + G.input.on)); await T(p1, '暫停再回來');
  await p1.keyboard.press('Tab'); await wait(.5); await T(p1, '按過 Tab');
  for (const p of [p2]) { await p.evaluate(() => { G.god = false; G.hurt(500, G.player.pos, 'bullet'); }); await wait(1); await p1.evaluate(() => { G.match.send({ k: 'rev', id: 2 }); }); await until(() => p.evaluate(() => !G.player.dead), 5); await wait(1.2); await p.evaluate(() => { G.god = true; }); await T(p, '被救起來之後'); }
  await Promise.all([p1, p2].map(p => p.evaluate(() => { G.god = false; G.hurt(900, G.player.pos, 'bullet'); }))); await wait(6); await until(() => p1.evaluate(() => !G.player.dead), 8); await wait(1); for (const p of [p1, p2]) { await p.evaluate(() => { G.god = true; }); await T(p, '全滅重來之後'); }
  // 對局中改鍵：不用離開房間就生效
  await p2.bringToFront(); await p2.keyboard.press('KeyP'); await wait(.5); await p2.click('.scr.on [data-a=settings]'); await wait(.3); await p2.click('.scr.on [data-a=keys]'); await wait(.3); await p2.click('[data-a=bind][data-v=jump]'); await p2.keyboard.press('KeyB'); await wait(.3); for (let i = 0; i < 3; i++) { await p2.keyboard.press('Escape'); await wait(.5); }
  await T(p2, '對局中把跳躍改成 B', 'KeyB'); ok((await jump(p2, 'Space')).up < .1, '原本的空白鍵不再跳');
  }
  await p1.screenshot({ path: pre + '_a.png' });
} catch (e) { ok(false, '中斷 ' + e.stack); } finally { await b.close(); }
console.log(bad ? `有 ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
