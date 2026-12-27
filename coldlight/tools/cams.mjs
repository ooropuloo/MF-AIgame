// 載入一次、連拍多個鏡位：node tools/cams.mjs <輸出前綴> "<名稱>=<x,y,z,yaw,pitch,fov>" ... [--size=] [--q=額外網址參數] [--eval=JS]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { chromium } from './pw.mjs';
const a = process.argv.slice(2), opt = Object.fromEntries(a.filter(x => x.startsWith('--')).map(x => { const [k, ...v] = x.slice(2).split('='); return [k, v.join('=') || '1']; })), [pre, ...cams] = a.filter(x => !x.startsWith('--'));
const [w, h] = (opt.size || '1280x720').split('x').map(Number), t0 = Date.now(), log = new Set();
// 固定設定檔才留得住著色器快取；同時跑兩支時各用一份
let dir; for (let i = 0; i < 6 && !dir; i++) { const d = path.join(os.tmpdir(), 'aigame_shot_' + i); fs.mkdirSync(d, { recursive: true }); try { fs.writeFileSync(d + '/busy', String(process.pid), { flag: 'wx' }); dir = d; } catch { try { process.kill(+fs.readFileSync(d + '/busy', 'utf8'), 0); } catch { fs.writeFileSync(d + '/busy', String(process.pid)); dir = d; } } }
const b = await chromium.launchPersistentContext(dir + '/p', { channel: 'chrome', headless: true, viewport: { width: w, height: h }, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-features=OptimizationGuideModelDownloading'] });
try {
  const p = b.pages()[0] || await b.newPage(); await p.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; } addEventListener() {} removeEventListener() {} send() {} close() {} }; });   // 別的程序存檔時開發伺服器會叫頁面重載，量測途中不能被打斷
  p.on('pageerror', e => log.add('PAGEERROR ' + e.message)); p.on('console', m => { if (/error|warning/.test(m.type())) log.add(m.type() + ' ' + m.text().slice(0, 900)); });
  await p.goto(`http://127.0.0.1:6100/${opt.page || ''}?${opt.q || ''}`); await p.waitForFunction('window.__ready===true', null, { timeout: 60000 }).catch(() => log.add('TIMEOUT')); console.log('載入', Date.now() - t0, 'ms');
  if (opt.eval) console.log(JSON.stringify(await p.evaluate(opt.eval)));
  for (const c of cams) { const [n, ...r] = c.split('='); const [cam, js] = r.join('=').split('@'); const v = js && await p.evaluate(js); if (v !== undefined && v !== '' && v !== null && js) console.log(n, '→', typeof v === 'string' ? v : JSON.stringify(v)); const i = await p.evaluate(s => window.shoot(s), cam); await p.screenshot({ path: `${pre}${n}.png` }); console.log(n, JSON.stringify(i)); }
} finally { await b.close(); fs.rmSync(dir + '/busy', { force: true }); for (const l of log) console.log(l); }
