// 主畫面 App 的情境：直向啟動、載入途中或載入後才轉橫，再來回轉幾次。每次轉完都量畫布有沒有內容、比例對不對。
// 用法：node tools/test/rotate.mjs <輸出前綴> [--base=http://127.0.0.1:6100]
import { chromium } from '../pw.mjs';
const [out] = process.argv.slice(2), base = (process.argv.find(a => a.startsWith('--base=')) || '--base=http://127.0.0.1:6100').slice(7), P = { width: 402, height: 812 }, L = { width: 874, height: 402 };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-features=OptimizationGuideModelDownloading'] }); let bad = 0;
try {
  const c = await b.newContext({ viewport: P, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await c.newPage(); await p.routeWebSocket(/\?token=/, () => {}); /* 開發伺服器的自動重載：別人改檔時不要把測試頁重新整理 */ p.on('pageerror', e => { bad++; console.log('頁面錯誤', e.message); });
  const look = async (name, want) => {
    await p.waitForTimeout(700); const r = await p.evaluate(() => { const c = document.getElementById('c'); return { win: [innerWidth, innerHeight], cv: [c.width, c.height], asp: G.e.cam.aspect, state: G.state, err: G.lastError || null }; });
    const buf = await p.screenshot({ path: `${out}${name}.png` }), px = await p.evaluate(async s => { const i = await createImageBitmap(await (await fetch(s)).blob()), k = document.createElement('canvas'); k.width = 32; k.height = 16; const x = k.getContext('2d'); x.drawImage(i, 0, 0, 32, 16); const d = x.getImageData(0, 0, 32, 16).data; let n = 0; const u = new Set(); for (let j = 0; j < d.length; j += 4) { u.add(d[j] >> 2 << 12 | d[j + 1] >> 2 << 6 | d[j + 2] >> 2); n += d[j + 1]; } return [u.size, Math.round(n / 512)]; }, 'data:image/png;base64,' + buf.toString('base64'));
    const asp = r.cv[0] / r.cv[1], ok = Math.abs(asp - want) / want < .03 && Math.abs(r.asp - want) / want < .03 && px[0] > 25 && !r.err; if (!ok) bad++; console.log(ok ? '通過' : '不通過', name, JSON.stringify(r), '顏色數與亮度', px.join('/'));
  };
  await p.goto(base + '/?q=low', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1500); await p.setViewportSize(L);   // 載入途中就轉
  await p.waitForFunction(() => window.G?.ready, null, { timeout: 90000 }); await p.waitForTimeout(1500); await look('1_載入途中轉橫', 874 / 402);
  await p.evaluate(() => G.action('play')); await p.waitForFunction(() => G.state === 'play', null, { timeout: 60000 }); await p.waitForTimeout(2500); await look('2_開始後', 874 / 402);
  await p.setViewportSize(P); await p.waitForTimeout(600); await p.setViewportSize(L); await p.waitForTimeout(400); await p.evaluate(() => { if (G.state === 'pause') G.action('resume'); }); await look('3_玩到一半來回轉', 874 / 402);
  await p.setViewportSize({ width: 744, height: 340 }); await look('4_網址列出現', 744 / 340);
} finally { await b.close(); } console.log(bad ? `有 ${bad} 項不通過` : '全部通過'); process.exit(bad ? 1 : 0);
