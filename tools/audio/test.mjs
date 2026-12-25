// 無頭瀏覽器跑音效自我測試：node tools/audio/test.mjs <輸出資料夾> [api] [measure] [battle]
// 需要遊戲的 dev server 已經在 6100。playwright-core 的來源見 tools/pw.mjs。
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { chromium } from '../pw.mjs';
const out = process.argv[2] || '.', what = process.argv.slice(3), has = (k) => !what.length || what.includes(k);
mkdirSync(out, { recursive: true });
const url = process.env.URL || 'http://127.0.0.1:6100/tools/audio/test.html';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
const logs = [];
let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: 1360, height: 1000 } });
  p.on('pageerror', (e) => logs.push('例外：' + e.message));
  p.on('console', (m) => { if (/error|warning/.test(m.type())) logs.push(`${m.type()}：${m.text()}`); });
  p.on('requestfailed', (r) => logs.push('請求失敗：' + r.url()));
  // 別人在同一台 dev server 存檔會讓所有頁面整頁重載，測到一半就斷；測試用不到熱更新，換成空殼
  await p.route('**/@vite/client', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const createHotContext = () => ({ accept() {}, dispose() {}, prune() {}, on() {}, off() {}, send() {}, invalidate() {} }); export const updateStyle = () => {}; export const removeStyle = () => {}; export const injectQuery = (u) => u;' }));
  await p.goto(url);
  await p.waitForFunction(() => window.__loaded, null, { timeout: 60000 });
  console.log('載入：', JSON.stringify(await p.evaluate(() => window.__loaded)));
  await p.click('#go');       // 真的點一下，驗證在使用者手勢內啟動
  await p.waitForFunction(() => window.au.ctx?.state === 'running', null, { timeout: 8000 });
  if (has('api')) {
    const R = await p.evaluate(() => window.selftest.apiTest(window.au));
    for (const r of R) { console.log(r.pass ? '通過' : '失敗', r.name, r.note && `｜${r.note}`); if (!r.pass) bad++; }
    await p.screenshot({ path: join(out, 'test_page.png') });
  }
  if (has('measure')) {
    const M = await p.evaluate(() => window.selftest.measure(window.au));
    writeFileSync(join(out, 'measure.json'), JSON.stringify(M, null, 1));
    for (const [k, v] of Object.entries(M)) { console.log(`\n[${k}]`); Array.isArray(v) ? console.table(v) : console.log(v); }
  }
  if (has('battle')) {
    const s = await p.evaluate(async () => {
      const buf = await window.selftest.renderBattle(window.au), n = buf.length, a = new Int16Array(n * 2), L = buf.getChannelData(0), R = buf.getChannelData(1);
      for (let i = 0; i < n; i++) { a[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; a[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(a.buffer); let t = '';
      for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768));
      return btoa(t);
    });
    const d = Buffer.from(s, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
    h.writeUInt32LE(48000, 24); h.writeUInt32LE(192000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40);
    writeFileSync(join(out, 'battle_20s.wav'), Buffer.concat([h, d]));
    console.log('混音：', join(out, 'battle_20s.wav'), `${(d.length / 192000).toFixed(1)} 秒`);
  }
} finally {
  await b.close();
}
// 測試故意播了一個不存在的名稱，那行警告是預期的
const real = logs.filter((l) => !l.includes('沒有這個音效：沒有這個'));
console.log(real.length ? `\n主控台訊息 ${real.length} 則：\n` + [...new Set(real)].slice(0, 20).join('\n') : '\n主控台沒有錯誤或警告');
process.exitCode = bad || real.length ? 1 : 0;
