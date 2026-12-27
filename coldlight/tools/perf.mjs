// 量每個鏡位的實際 fps（關掉垂直同步）：node tools/perf.mjs "<名稱>=<鏡位>[@JS]" ... [--q=] [--size=] [--sec=1.5]
import os from 'node:os'; import path from 'node:path';
import { chromium } from './pw.mjs';
const a = process.argv.slice(2), opt = Object.fromEntries(a.filter(x => x.startsWith('--')).map(x => { const [k, ...v] = x.slice(2).split('='); return [k, v.join('=') || '1']; })), cams = a.filter(x => !x.startsWith('--')), [w, h] = (opt.size || '1280x720').split('x').map(Number);
const b = await chromium.launchPersistentContext(path.join(os.tmpdir(), 'aigame_perf'), { channel: 'chrome', headless: true, viewport: { width: w, height: h }, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-features=OptimizationGuideModelDownloading'] });
try {
  const p = b.pages()[0] || await b.newPage(); await p.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; } addEventListener() {} removeEventListener() {} send() {} close() {} }; });   // 別的程序存檔時開發伺服器會叫頁面重載，量測途中不能被打斷
  p.on('pageerror', e => console.log('PAGEERROR', e.message)); await p.goto(`http://127.0.0.1:6100/${opt.page || 'view.html'}?${opt.q || ''}`); await p.waitForFunction('window.__ready===true', null, { timeout: 60000 });
  for (const c of cams) {
    const [n, ...r] = c.split('='), [cam, js] = r.join('=').split('@'); if (js) await p.evaluate(js);
    const o = await p.evaluate(async ([cam, sec]) => { setCam(cam); const px = new Uint8Array(4), gl = E.gl; for (let i = 0; i < 6; i++) { draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); await new Promise(requestAnimationFrame); }
      const t = []; let cpu = 0, t0 = performance.now(), t1 = t0; while (t1 - t0 < sec * 1000) { const s = performance.now(); draw(); cpu += performance.now() - s; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const e = performance.now(); t.push(e - s); t1 = e; if (t.length % 8 === 0) await new Promise(requestAnimationFrame); }
      t.sort((x, y) => x - y); return { ms: +t[t.length >> 1].toFixed(1), p95: +t[Math.floor(t.length * .95)].toFixed(1), cpu: +(cpu / t.length).toFixed(1), n: t.length, calls: E.r.info.render.calls, ktris: Math.round(E.r.info.render.triangles / 1000), res: E.w + 'x' + E.h }; }, [cam, +(opt.sec || 1.5)]);
    console.log(n.padEnd(8), JSON.stringify(o));
    if (opt.gpu) console.log('         GPU', JSON.stringify(await p.evaluate(async () => {
      const gl = E.gl, X = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!X) return 'no timer'; const sum = {}, N = 12, names = new Map(Object.entries(E).filter(([k]) => /^m[A-Z]/.test(k)).map(([k, m]) => [m, k]));
      const qs = [], wrap = (n, f) => { const q = gl.createQuery(); gl.beginQuery(X.TIME_ELAPSED_EXT, q); f(); gl.endQuery(X.TIME_ELAPSED_EXT); qs.push([n, q]); };
      const pass = E.pass, rr = E.r.render; let inPass = false; E.pass = function (m, t) { inPass = true; wrap(names.get(m) || '?', () => pass.call(E, m, t)); inPass = false; }; E.r.render = function (s, c) { if (inPass) return rr.call(E.r, s, c); wrap(c === E.cam ? 'main' : c === E.pipCam ? 'pip' : 'shadow', () => rr.call(E.r, s, c)); };
      for (let i = 0; i < N; i++) { draw(); await new Promise(requestAnimationFrame); } E.pass = pass; E.r.render = rr;
      for (let k = 0; k < 200 && qs.some(([, q]) => !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)); k++) await new Promise(r => setTimeout(r, 10));
      for (const [n, q] of qs) sum[n] = (sum[n] || 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 / N; for (const k in sum) sum[k] = +sum[k].toFixed(2); return sum; })));
  }
} finally { await Promise.race([b.close(), new Promise(r => setTimeout(r, 4000))]); process.exit(0); }
