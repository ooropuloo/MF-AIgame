// 粒子在畫面尺寸、畫質、解析度、關卡改變後是不是還畫得出來：node tools/test/particles.mjs [--base=http://127.0.0.1:6100/]
// 做法：在準星前方放一顆很亮的光點，量畫面中央亮度有放跟沒放差多少。粒子沒畫出來時差值是 0，而且不會有任何錯誤訊息
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { chromium } from '../pw.mjs'; const opt = Object.fromEntries(process.argv.slice(2).map(x => x.replace(/^--/, '').split('=')));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aigame_part_')), b = await chromium.launchPersistentContext(dir, { channel: 'chrome', headless: true, viewport: { width: 874, height: 402 }, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio', '--disable-features=OptimizationGuideModelDownloading'] }); let bad = 0;
const guard = setTimeout(() => { console.log('★ 超過時間'); process.exit(2); }, 150000); guard.unref();
try {
  const p = b.pages()[0] || await b.newPage(); p.on('pageerror', e => { bad++; console.log('PAGEERROR', e.message); }); await p.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; } addEventListener() {} removeEventListener() {} send() {} close() {} }; });
  await p.goto(`${opt.base || 'http://127.0.0.1:6100/'}?q=low&level=l1`); await p.waitForFunction('window.G && (G.ready || G.lastError)', null, { timeout: 90000 });
  await p.evaluate(async () => {
    G.manual = true; G.settings.quality = 'low'; G.applySettings(); G.action('play'); await new Promise(r => setTimeout(r, 900)); G.god = true; G.dir.blind = true;
    const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d', { willReadFrequently: true });
    const look = () => { const v = document.getElementById('c'); G.draw(1 / 60); x.drawImage(v, v.width * .46, v.height * .30, v.width * .08, v.height * .12, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i + 1]; return s / 64; };
    window.probe = () => {
      for (let i = 0; i < 20; i++) { G.tick(1 / 60, 1 / 60); G.input.end(); } G.fx.p.length = 0; G.fx.update(1e-4, G.e.cam); look(); const off = look(), m = G.e.cam, d = m.getWorldDirection(m.position.clone()), up = m.position.clone().set(0, 1, 0), at = m.position.clone().addScaledVector(d, .9).addScaledVector(up, .13);
      G.fx.add({ x: at.x, y: at.y, z: at.z, life: 9, hold: 1, s0: .16, s1: .16, c: [24, 24, 24].map(v => v * G.e.S.uInvEv.value), a: 1, add: 1, f: 14, soft: -1 }); G.fx.update(1e-4, m); const on = look(); G.fx.p.length = 0; return { off: +off.toFixed(1), on: +on.toFixed(1), n: G.fx.count, size: [G.e.w, G.e.h] };
    };
  });
  const check = async (name, act) => { if (act) await act(); await p.waitForTimeout(350); const r = await p.evaluate('probe()'), ok = r.on - r.off > 10; if (!ok) bad++; console.log(ok ? '✓' : '✗', name.padEnd(12, '　'), `中央亮度 ${r.off} → ${r.on}`, r.size.join('×')); };
  await check('剛開始');
  await check('轉成直的再轉回', async () => { await p.setViewportSize({ width: 402, height: 874 }); await p.waitForTimeout(300); await p.setViewportSize({ width: 874, height: 402 }); });
  await check('網址列出現', () => p.setViewportSize({ width: 744, height: 340 }));
  await check('改成中畫質', () => p.evaluate(() => { G.settings.quality = 'mid'; G.applySettings(); }));
  await check('自動降解析度', () => p.evaluate(() => { G.step = 2; G.setScale(); }));
  await check('換到第二關', () => p.evaluate(async () => { await G.startLevel(1); }));
  await check('第二關再轉向', () => p.setViewportSize({ width: 874, height: 402 }));
} catch (e) { bad++; console.log('失敗', e.message.slice(0, 400)); } finally { await Promise.race([b.close(), new Promise(r => setTimeout(r, 4000))]); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* 檔案還被占用 */ } }
console.log(bad ? `★ ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
