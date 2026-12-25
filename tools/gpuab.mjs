// 交錯比較同一鏡位下幾種畫法的 GPU 時間：node tools/gpuab.mjs "<鏡位>" "<名稱>=<開>|<關>" ...　每種輪流畫，避免別的程式忽快忽慢造成誤判
import os from 'node:os'; import path from 'node:path';
import { chromium } from './pw.mjs';
const a = process.argv.slice(2), opt = Object.fromEntries(a.filter(x => x.startsWith('--')).map(x => { const [k, ...v] = x.slice(2).split('='); return [k, v.join('=') || '1']; })), [cam, ...vs] = a.filter(x => !x.startsWith('--'));
const b = await chromium.launchPersistentContext(path.join(os.tmpdir(), 'aigame_perf'), { channel: 'chrome', headless: true, viewport: { width: 1280, height: 720 }, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-features=OptimizationGuideModelDownloading'] });
try {
  const p = b.pages()[0] || await b.newPage(); await p.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; } addEventListener() {} removeEventListener() {} send() {} close() {} }; });
  p.on('pageerror', e => console.log('PAGEERROR', e.message)); p.on('console', m => m.type() === 'error' && console.log('ERR', m.text().slice(0, 600)));
  await p.goto(`http://127.0.0.1:6100/view.html?${opt.q || 'q=mid&gun=1'}`); await p.waitForFunction('window.__ready===true', null, { timeout: 60000 });
  if (opt.init) await p.evaluate(opt.init);
  for (const c of cam.split(';')) {
    const r = await p.evaluate(async ([cam, vs, N]) => {
      setCam(cam); const gl = E.gl, X = gl.getExtension('EXT_disjoint_timer_query_webgl2'), names = new Map(Object.entries(E).filter(([k]) => /^m[A-Z]/.test(k)).map(([k, m]) => [m, k])), rec = {}, V = [['base', '', ''], ...vs.map(s => { const i = s.indexOf('='), [on, off = ''] = s.slice(i + 1).split('|'); return [s.slice(0, i), on, off]; })].map(([n, on, off]) => [n, new Function(on), new Function(off)]);
      const qs = []; let cur = ''; const wrap = (n, f) => { const q = gl.createQuery(); gl.beginQuery(X.TIME_ELAPSED_EXT, q); f(); gl.endQuery(X.TIME_ELAPSED_EXT); qs.push([cur, n, q]); };
      const pass = E.pass, rr = E.r.render; let inPass = false; E.pass = function (m, t) { inPass = true; wrap(names.get(m) || '?', () => pass.call(E, m, t)); inPass = false; }; E.r.render = function (s, c) { if (inPass) return rr.call(E.r, s, c); wrap(c === E.cam ? 'main' : c === E.pipCam ? 'pip' : 'other', () => rr.call(E.r, s, c)); };
      for (const [, on, off] of V) { on(); draw(); await new Promise(requestAnimationFrame); off(); } qs.length = 0;
      for (let i = 0; i < N; i++) for (const [n, on, off] of V) { on(); cur = n + '#' + i; draw(); off(); await new Promise(requestAnimationFrame); }
      E.pass = pass; E.r.render = rr; for (let k = 0; k < 300 && qs.some(([, , q]) => !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)); k++) await new Promise(r => setTimeout(r, 10));
      for (const [f, n, q] of qs) { const [v, i] = f.split('#'), o = ((rec[v] ??= {})[n] ??= []); o[i] = (o[i] || 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; }
      const med = a => { a = [...a].sort((x, y) => x - y); return +a[a.length >> 1].toFixed(2); }; const out = {}; for (const v in rec) { out[v] = {}; let s = 0; for (const n in rec[v]) { out[v][n] = med(rec[v][n]); s += out[v][n]; } out[v].total = +s.toFixed(2); } return { cam, tris: E.r.info.render.triangles, calls: E.r.info.render.calls, res: E.w + 'x' + E.h, out }; }, [c, vs, +(opt.n || 14)]);
    console.log(r.cam, r.res, 'calls', r.calls, 'tris', r.tris); for (const v in r.out) console.log('  ', v.padEnd(10), JSON.stringify(r.out[v]));
  }
} finally { await Promise.race([b.close(), new Promise(r => setTimeout(r, 4000))]); process.exit(0); }
