// 介面同時全開時會不會互相壓到：最長台詞、四行擊殺紀錄、互動提示、進度條、提示字，三種尺寸各量一次
// 用法：node tools/test/hudfit.mjs [--base=http://127.0.0.1:6100/] [--shot=前綴]
import { chromium } from '../pw.mjs';
const A = process.argv.slice(2), opt = (k, d) => A.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, base = opt('base', 'http://127.0.0.1:6100/'), shot = opt('shot', ''); let bad = 0;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const [name, w, h, touch] of [['電腦', 1280, 720, false], ['電腦', 1920, 1080, false], ['電腦', 1024, 768, false], ['iPhone App', 874, 402, true], ['iPhone Chrome', 744, 340, true]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch }), p = await c.newPage(); await p.routeWebSocket(/\?token=/, () => { });
  await p.goto(`${base}?q=low&level=l1`); await p.waitForFunction('window.G && G.ready', null, { timeout: 90000 });
  const hit = await p.evaluate(async () => {
    G.manual = true; G.action('play'); await new Promise(r => setTimeout(r, 1200)); G.god = true; G.mission.cancel(); for (let i = 0; i < 300; i++) { G.tick(1 / 60, 1 / 60); G.input.end(); } const H = G.hud, E = H.el; E.ch.classList.remove('on');
    H.boss('看守者', .7); E.obt.textContent = '守住發電機，等電壓升滿'; H.toast('點手電筒圖示開關手電筒', 9); E.sb.innerHTML = '<em>燈塔</em>檔案室、藥局、樓上的音樂室。全部拔掉，順序你決定。'; E.sb.classList.add('on'); H.prompt('接上備用電源', 0, true); H.score(150, '爆頭', true); H.score(400, '命中尾部', true); H.score(100, '命中正面裝甲'); H.score(120, '近戰'); H.update(1 / 60); for (const q of E.kf.children) q.style.animation = 'none'; G.draw(1 / 60); G.draw(1 / 60);
    const R = e => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), q = []; if (!e.innerText) q.push(e.getBoundingClientRect()); while (w.nextNode()) { const r = document.createRange(); r.selectNodeContents(w.currentNode); q.push(...[...r.getClientRects()].filter(z => z.width > 2 && z.height > 2)); } return [Math.min(...q.map(z => z.left)), Math.min(...q.map(z => z.top)), Math.max(...q.map(z => z.right)), Math.max(...q.map(z => z.bottom))]; }, B = { 擊殺紀錄: R(E.kf), 互動提示: R(E.pr), 字幕: R(E.sb), 提示字: R(E.ts), 進度名稱: R(E.bs.querySelector('b')), 進度條: R(E.bs.querySelector('div')), 任務目標: R(E.ob) }; if (G.touch?.vis) for (const k in G.touch.b) { const r = G.touch.b[k].getBoundingClientRect(); if (r.width && getComputedStyle(G.touch.b[k]).visibility !== 'hidden') B['按鈕 ' + k] = [r.left + 5, r.top + 5, r.right - 5, r.bottom - 5]; }
    const o = [], K = Object.keys(B); for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) { const a = B[K[i]], q = B[K[j]]; if (K[i].startsWith('按鈕') && K[j].startsWith('按鈕')) continue; if (a[0] < q[2] - 3 && q[0] < a[2] - 3 && a[1] < q[3] - 3 && q[1] < a[3] - 3) o.push(`${K[i]}×${K[j]}`); } return o;
  });
  console.log(hit.length ? '失敗' : '通過', name, `${w}×${h}`, hit.join('、')); if (hit.length) bad++; if (shot) await p.screenshot({ path: `${shot}${w}.png` }); await c.close();
}
await b.close(); process.exit(bad ? 1 : 0);
