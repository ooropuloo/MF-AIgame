// 單人版（四章）打包，放 Cloudflare Pages：node tools/pages.mjs　建置 → 壓縮 → 檢查，結果在 dist-pages/（線上版用的 dist/ 不會動到）
//   --deploy 檢查通過才上傳；--no-build 不重建，沿用現有的 dist-pages/（要上傳剛剛在本機測過的那一份，或上次沒傳完要接著傳）
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'; import { createHash } from 'node:crypto'; import { spawn } from 'node:child_process'; import { promisify } from 'node:util'; import { split } from './tex/split.mjs';
const PROJECT = 'coldlight-mfai' /* coldlight.pages.dev 是別人的 */, root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'dist-pages'), has = k => process.argv.includes('--' + k), mb = n => (n / 1048576).toFixed(1) + ' MiB';
const gzip = promisify(zlib.gzip), packed = b => b[0] === 0x1f && b[1] === 0x8b, open = b => packed(b) ? zlib.gunzipSync(b) : b /* 跟 fetchBin 一樣，只解一層 */, sha = b => createHash('sha256').update(b).digest('hex'), walk = (d = '') => fs.readdirSync(path.join(out, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + e.name + '/') : [d + e.name]), size = f => fs.statSync(path.join(out, f)).size;
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); globalThis.location = { search: '' }; const { LEVELS } = await import('../src/game/levels/index.js'), maps = LEVELS.map(l => l.id);
// 只壓前端用 fetchBin 讀的檔：它看檔頭會自己解壓。readPack（人物、武器、戰車）和音效包不會，壓了就讀不到；改讀檔方式時這裡要一起改。貼圖在 tools/tex/pack.py 就壓好了，再壓一層會讀壞，所以已經壓過的一律不動
const PACK = /^assets\/(tex\/(bc7|astc)\/.+\.(bc7|astc)|levels\/\w+\/(probes|probes_on|terrain)\.bin)$/;

if (!has('no-build')) {
  process.env.COLD_SOLO = '1'; process.env.RAYON_NUM_THREADS ??= '4'; const { build } = await import('vite'), { output } = await build({ root, logLevel: 'warn', build: { outDir: out, emptyOutDir: true, copyPublicDir: false, chunkSizeWarningLimit: 1e4 } }), hashed = output.map(o => o.fileName).filter(f => f !== 'index.html');
  fs.cpSync(path.join(root, 'public'), out, { recursive: true, filter: f => { const m = /[\\/]assets[\\/]levels[\\/]([^\\/]+)/.exec(f); return !m || maps.includes(m[1]); } });   // 只帶章節清單裡的關卡：多人地圖、白模、測試關、重烤時的暫存都不帶
  const list = walk().filter(f => PACK.test(f)); let i = 0, n = 0, a = 0, b = 0, old = 0;
  await Promise.all([0, 1, 2].map(async () => {
    while (i < list.length) {
      const f = list[i++], raw = await fs.promises.readFile(path.join(root, 'public', f)); if (packed(raw)) { old++; continue; } const z = await gzip(raw, { level: 9 }); if (z.length > raw.length * .95) continue;
      await fs.promises.writeFile(path.join(out, f), z); if (sha(open(await fs.promises.readFile(path.join(out, f)))) !== sha(raw)) throw new Error(`${f} 解開後跟原檔不同`); n++; a += raw.length; b += z.length;
    }
  }));
  console.log(`壓縮 ${n} 個檔：${mb(a)} → ${mb(b)}，逐檔解開比對都跟原檔相同；${old} 個本來就壓過、${list.length - n - old} 個省不到 5%，不動`); console.log(await split(out));
  fs.writeFileSync(path.join(out, '_headers'), `/*\n  X-Content-Type-Options: nosniff\n  X-Robots-Tag: noindex, nofollow\n  X-Frame-Options: DENY\n  Referrer-Policy: same-origin\n` + hashed.map(f => `/${f}\n  Cache-Control: public, max-age=31536000, immutable\n`).join(''));
  // 沒有這一頁的話，找不到的路徑會回首頁（200）
  fs.writeFileSync(path.join(out, '404.html'), `<!doctype html>\n<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#050708"><title>找不到頁面｜冷光</title><link rel="icon" href="data:,"><style>html,body{margin:0;height:100%;background:#050708;color:#eef3f2;font:700 20px/1.8 'Noto Sans TC','Microsoft JhengHei','PingFang TC',sans-serif}body{display:grid;place-content:center;text-align:center}p{margin:.3em}a{display:inline-block;padding:.3em 1em;background:#c9ff2f;color:#050708;text-decoration:none}</style></head>\n<body><p>沒有這個頁面</p><p><a href="/">回到冷光</a></p></body></html>\n`);
}

// 檢查：只能有編譯好的遊戲檔案，不能帶到原始碼、內部位址、信箱。TXT 那組太短，在貼圖資料裡會碰巧出現，只查文字檔
const files = walk(), total = files.reduce((s, f) => s + size(f), 0), big = files.reduce((a, b) => size(b) > size(a) ? b : a), bad = [], no = (f, t) => bad.push(`${t}　${f}`), ANY = /192\.168\.|100\.79\.|C:[\\/]{1,2}Users|try[c]loudflare/i, TXT = /D:[\\/]|(?<=[\w.+-])@[\w-]+(\.[\w-]+)*\.[a-z]{2,}/i;
if (files.length > 2e4) no(files.length, '超過 20,000 個檔'); if (size(big) > 25 * 1048576) no(`${big} ${mb(size(big))}`, '單檔超過 25 MiB'); for (const f of ['index.html', '404.html', '_headers']) if (!files.includes(f)) no(f, '少了檔案');
for (const f of files) {
  if (!/\.(html|js|css|json|txt|bin|gz|bc7|astc|webp|glb|mp3|woff2?)$|^_headers$/.test(f)) no(f, '不該公開的檔'); const m = /^assets\/levels\/([^/]+)/.exec(f); if (m && !maps.includes(m[1])) no(f, '不在章節清單的關卡');
  const b = open(fs.readFileSync(path.join(out, f))); if (packed(b)) no(f, '壓了兩層'); const text = /\.(html|js|css|json|txt)$|^_headers$/.test(f), s = b.toString(text ? 'utf8' : 'latin1');
  for (const r of text ? [ANY, TXT] : [ANY]) { const q = r.exec(s); if (q) no(`${f}：${s.slice(Math.max(0, q.index - 30), q.index + 40).replace(/\s+/g, ' ')}`, '內部資訊'); }
}
const js = files.filter(f => /^assets\/index-.+\.js$/.test(f)).map(f => fs.readFileSync(path.join(out, f), 'utf8')).join(''), ver = /v\d[\w.]*　[\d.]+-\d{4}/.exec(js)?.[0]; if (!ver) no('index-*.js', '讀不到版本字串'); if (/new WebSocket|sourceMappingURL/.test(js)) no('index-*.js', '單人版開關沒有生效，或帶了原始碼對照');
console.log(`版本 ${ver}\n關卡 ${maps.join('、')}\n檔案 ${files.length} 個，共 ${mb(total)}，最大 ${big} ${mb(size(big))}`); if (bad.length) { console.error(`檢查不通過，沒有上傳：\n${bad.slice(0, 40).join('\n')}`); process.exit(1); } console.log('檢查通過');

if (has('deploy')) {
  // wrangler 會把帳號代碼寫進快取和記錄檔：都導到暫存資料夾，傳完就刪；畫面上的代碼與信箱也遮掉
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cold_pages_')), cli = path.join(path.dirname(process.execPath), 'node_modules/wrangler/bin/wrangler.js'), hide = t => t.replace(/[0-9a-f]{32}/g, '＊').replace(/[\w.+-]+@[\w.-]+/g, '＊');
  const p = spawn(process.execPath, [cli, 'pages', 'deploy', out, '--project-name=' + PROJECT, '--branch=main', '--commit-dirty=true', '--commit-message=release ' + ver.replace('　', ' ')], { cwd: tmp, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_CACHE_DIR: path.join(tmp, 'cache'), WRANGLER_LOG_PATH: path.join(tmp, 'logs') }, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const k of ['stdout', 'stderr']) p[k].setEncoding('utf8').on('data', t => process[k].write(hide(t))); const code = await new Promise(r => p.on('close', r)); fs.rmSync(tmp, { recursive: true, force: true }); console.log(code ? '沒有傳完：再跑一次 node tools/pages.mjs --deploy --no-build，傳過的檔會跳過' : '上傳完成'); process.exit(code ?? 1);
}
