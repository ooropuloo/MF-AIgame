import { chromium } from './pw.mjs';
const jobs = process.argv.slice(2).filter(a => !a.startsWith('--'));
const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || '1']; }));
const [w, h] = (opt.size || '1280x720').split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-features=OptimizationGuideModelDownloading'] });
try {
  await Promise.all(jobs.map(async j => {
    const [out, url] = j.split('::');
    const p = await b.newPage({ viewport: { width: w, height: h } });
    p.on('pageerror', e => console.log(out, 'PAGEERROR', e.message)); p.on('console', m => { if (m.type() === 'error') console.log(out, 'CONSOLE', m.text().slice(0, 300)); });
    await p.goto((opt.base || 'http://127.0.0.1:6100') + url);
    await p.waitForFunction('window.__ready===true', null, { timeout: +(opt.timeout || 40000) }).catch(e => console.log(out, 'TIMEOUT'));
    if (opt.eval) console.log(out, JSON.stringify(await p.evaluate(opt.eval)));
    await p.screenshot({ path: out }); await p.close();
  }));
} finally { await b.close(); }
