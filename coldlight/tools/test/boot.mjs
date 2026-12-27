// 開不起來的情況：① 瀏覽器沒有 3D 繪圖 ② 下載斷線（每個大檔第一次傳到一半就斷）要自己重試 ③ 一直下載不到。
// node tools/test/boot.mjs <截圖前綴> [--base=http://127.0.0.1:6100/]
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { chromium } from '../pw.mjs'; const pre = process.argv[2], base = new URL(process.argv.find(a => a.startsWith('--base='))?.slice(7) || 'http://127.0.0.1:6100/'); let bad = 0, mode = '', cut = 0; const seen = new Set();
const ok = (n, v, t = '') => { console.log(v ? '通過' : '★ 失敗', n, t); bad += !v; };
const px = http.createServer((q, r) => {
  const big = /assets\/.*\.(bin|gz|bc7|astc|webp|glb|json)(\?|$)/.test(q.url), first = big && !seen.has(q.url); seen.add(q.url); if (mode === 'dead' && /geo\.bin/.test(q.url)) return r.destroy();
  const u = http.request({ host: base.hostname, port: base.port, path: q.url, method: q.method, headers: { ...q.headers, host: base.host } }, s => { r.writeHead(s.statusCode, s.headers); const L = +s.headers['content-length'] || 2e5; let n = 0; if (mode === 'flaky' && first) { s.on('data', d => { n += d.length; if (n > L / 2) { cut++; r.destroy(); s.destroy(); } else r.write(d); }); s.on('end', () => r.end()); } else s.pipe(r); s.on('error', () => r.destroy()); }); u.on('error', () => r.destroy()); q.pipe(u);
}); await new Promise(r => px.listen(0, '127.0.0.1', r)); const via = `http://127.0.0.1:${px.address().port}/`;
async function open(url, args, wait, shot) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aigame_boot_')), b = await chromium.launchPersistentContext(dir, { channel: 'chrome', headless: true, viewport: { width: 844, height: 390 }, args: ['--mute-audio', '--disable-features=OptimizationGuideModelDownloading', ...args] });
  try { const p = b.pages()[0] || await b.newPage(); await p.routeWebSocket(/\?token=/, () => {}); await p.goto(url); await p.waitForFunction(w => w.includes(window.G?.hud?.on), wait, { timeout: 100000 }); await p.waitForTimeout(700); await p.screenshot({ path: `${pre}${shot}.png` }); return await p.evaluate(() => { const s = G.hud.scr[G.hud.on]; return { on: G.hud.on, h2: s.querySelector('h2')?.textContent, h3: s.querySelector('h3')?.textContent, voice: !!G.audio?._say, err: G.lastError || '' }; }); } finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
}
const GL = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'];
try {
  let r = await open(base.href, ['--disable-3d-apis'], ['lost'], '1nogl'); ok('沒有 3D 繪圖時有說明', r.h2 === '開不了 3D 畫面', r.h3);
  mode = 'dead'; r = await open(via + '?q=low', GL, ['lost'], '2dead'); ok('一直下載不到時有說明', r.h2 === '下載中斷', r.h3); seen.clear();
  mode = 'flaky'; r = await open(via + '?q=low', GL, ['menu', 'lost'], '3flaky'); ok('下載斷線會自己接回來', r.on === 'menu', `斷了 ${cut} 次　${r.err.slice(0, 120)}`); ok('任務語音有載到', r.voice);
} catch (e) { ok('測試執行', false, e.message.slice(0, 300)); } finally { px.close(); px.closeAllConnections(); }
process.exit(bad ? 1 : 0);
