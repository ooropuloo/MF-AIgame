// 公開版打包，放 Cloudflare Pages：node tools/pages.mjs　建置 → 壓縮 → 檢查，結果在 dist-pages/（113 用的 dist/ 不會動到）
//   內容是五章＋彩蛋小地圖＋多人地圖＋多人連線＋人數統計；房間和統計的程式在另一支 Worker（tools/cloud.mjs），兩支要一起更新
//   --solo 不帶多人和統計，給只能放檔案的主機用（不能跟 --deploy 一起用）
//   --deploy 檢查通過才上傳；加 --preview 傳到 https://preview.coldlight-mfai.pages.dev 先試，正式網址不動（房間和統計是同一份）
//   --no-build 不重建，沿用現有的 dist-pages/（要上傳剛剛在本機測過的那一份，或上次沒傳完要接著傳）
//   --dev 檢查完在本機 127.0.0.1:6104 跑起來；要先在另一個視窗跑 node tools/cloud.mjs dev
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'; import { createHash } from 'node:crypto'; import { promisify } from 'node:util'; import { split } from './tex/split.mjs'; import { wrangler } from './wrangler.mjs';
const PROJECT = 'coldlight-mfai' /* coldlight.pages.dev 是別人的 */, root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'dist-pages'), has = k => process.argv.includes('--' + k), mb = n => (n / 1048576).toFixed(1) + ' MiB';
const gzip = promisify(zlib.gzip), packed = b => b[0] === 0x1f && b[1] === 0x8b, open = b => packed(b) ? zlib.gunzipSync(b) : b /* 跟 fetchBin 一樣，只解一層 */, sha = b => createHash('sha256').update(b).digest('hex'), walk = (d = '') => fs.readdirSync(path.join(out, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d + e.name + '/') : [d + e.name]), size = f => fs.statSync(path.join(out, f)).size;
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); globalThis.location = { search: '' }; const { LEVELS, ARENAS } = await import('../src/game/levels/index.js'), solo = has('solo'), maps = [...LEVELS.map(l => l.id), ...(solo ? [] : Object.keys(ARENAS))]; if (solo && has('deploy')) throw new Error('--solo 不能上傳到這個專案：網址上的多人和統計會不見');
// 只壓前端用 fetchBin 讀的檔：它看檔頭會自己解壓。readPack（人物、武器、戰車）和音效包不會，壓了就讀不到；改讀檔方式時這裡要一起改。貼圖在 tools/tex/pack.py 就壓好了，再壓一層會讀壞，所以已經壓過的一律不動
const PACK = /^assets\/(tex\/(bc7|astc)\/.+\.(bc7|astc)|levels\/\w+\/(probes|probes_on|terrain)\.bin)$/;

if (!has('no-build')) {
  process.env[solo ? 'COLD_SOLO' : 'COLD_CLOUD'] = '1'; process.env.RAYON_NUM_THREADS ??= '4'; const { build } = await import('vite'), { output } = await build({ root, logLevel: 'warn', build: { outDir: out, emptyOutDir: true, copyPublicDir: false, chunkSizeWarningLimit: 1e4 } }), hashed = output.map(o => o.fileName).filter(f => f !== 'index.html');
  fs.cpSync(path.join(root, 'public'), out, { recursive: true, filter: f => { const m = /[\\/]assets[\\/]levels[\\/]([^\\/]+)/.exec(f); return !m || maps.includes(m[1]); } });   // 只帶玩得到的關卡：白模、測試關、重烤時的暫存都不帶
  const list = walk().filter(f => PACK.test(f)); let i = 0, n = 0, a = 0, b = 0, old = 0;
  await Promise.all([0, 1, 2].map(async () => {
    while (i < list.length) {
      const f = list[i++], raw = await fs.promises.readFile(path.join(root, 'public', f)); if (packed(raw)) { old++; continue; } const z = await gzip(raw, { level: 9 }); if (z.length > raw.length * .95) continue;
      await fs.promises.writeFile(path.join(out, f), z); if (sha(open(await fs.promises.readFile(path.join(out, f)))) !== sha(raw)) throw new Error(`${f} 解開後跟原檔不同`); n++; a += raw.length; b += z.length;
    }
  }));
  console.log(`壓縮 ${n} 個檔：${mb(a)} → ${mb(b)}，逐檔解開比對都跟原檔相同；${old} 個本來就壓過、${list.length - n - old} 個省不到 5%，不動`); console.log(await split(out));
  fs.writeFileSync(path.join(out, '_headers'), `/*\n  X-Content-Type-Options: nosniff\n  X-Robots-Tag: noindex, nofollow\n  X-Frame-Options: DENY\n  Referrer-Policy: same-origin\n` + hashed.map(f => `/${f}\n  Cache-Control: public, max-age=31536000, immutable\n`).join(''));
  // 會動的路徑交給房間伺服器；其他都是靜態檔，不經過程式也不算進免費額度
  if (!solo) { fs.copyFileSync(path.join(root, 'cloud/front.js'), path.join(out, '_worker.js')); fs.writeFileSync(path.join(out, '_routes.json'), JSON.stringify({ version: 1, include: ['/net', '/here', '/report', '/stats', '/stats.json'], exclude: [] })); }
  // 沒有這一頁的話，找不到的路徑會回首頁（200）
  fs.writeFileSync(path.join(out, '404.html'), `<!doctype html>\n<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#050708"><title>找不到頁面｜冷光</title><link rel="icon" href="data:,"><style>html,body{margin:0;height:100%;background:#050708;color:#eef3f2;font:700 20px/1.8 'Noto Sans TC','Microsoft JhengHei','PingFang TC',sans-serif}body{display:grid;place-content:center;text-align:center}p{margin:.3em}a{display:inline-block;padding:.3em 1em;background:#c9ff2f;color:#050708;text-decoration:none}</style></head>\n<body><p>沒有這個頁面</p><p><a href="/">回到冷光</a></p></body></html>\n`);
}

// 檢查：只能有編譯好的遊戲檔案，不能帶到原始碼、內部位址、信箱。TXT 那組太短，在貼圖資料裡會碰巧出現，只查文字檔
const files = walk(), total = files.reduce((s, f) => s + size(f), 0), big = files.reduce((a, b) => size(b) > size(a) ? b : a), bad = [], no = (f, t) => bad.push(`${t}　${f}`), ANY = /192\.168\.|100\.79\.|C:[\\/]{1,2}Users|try[c]loudflare/i, TXT = /D:[\\/]|(?<=[\w.+-])@[\w-]+(\.[\w-]+)*\.[a-z]{2,}/i;
if (files.length > 2e4) no(files.length, '超過 20,000 個檔'); if (size(big) > 25 * 1048576) no(`${big} ${mb(size(big))}`, '單檔超過 25 MiB'); for (const f of ['index.html', '404.html', '_headers', ...(solo ? [] : ['_worker.js', '_routes.json'])]) if (!files.includes(f)) no(f, '少了檔案');
for (const f of files) {
  if (!/\.(html|js|css|json|txt|bin|gz|bc7|astc|webp|glb|mp3|woff2?)$|^_headers$/.test(f)) no(f, '不該公開的檔'); const m = /^assets\/levels\/([^/]+)/.exec(f); if (m && !maps.includes(m[1])) no(f, '玩不到的關卡');
  const b = open(fs.readFileSync(path.join(out, f))); if (packed(b)) no(f, '壓了兩層'); const text = /\.(html|js|css|json|txt)$|^_headers$/.test(f), s = b.toString(text ? 'utf8' : 'latin1');
  for (const r of text ? [ANY, TXT] : [ANY]) { const q = r.exec(s); if (q) no(`${f}：${s.slice(Math.max(0, q.index - 30), q.index + 40).replace(/\s+/g, ' ')}`, '內部資訊'); }
}
const js = files.filter(f => /^assets\/index-.+\.js$/.test(f)).map(f => fs.readFileSync(path.join(out, f), 'utf8')).join(''), ver = /v\d[\w.]*　[\d.]+-\d{4}/.exec(js)?.[0]; if (!ver) no('index-*.js', '讀不到版本字串'); if (/new WebSocket/.test(js) === solo) no('index-*.js', solo ? '單人版開關沒有生效' : '沒有帶到多人連線'); if (/sourceMappingURL/.test(js)) no('index-*.js', '帶了原始碼對照');
console.log(`版本 ${ver}\n關卡 ${maps.join('、')}\n檔案 ${files.length} 個，共 ${mb(total)}，最大 ${big} ${mb(size(big))}`); if (bad.length) { console.error(`檢查不通過，沒有上傳：\n${bad.slice(0, 40).join('\n')}`); process.exit(1); } console.log('檢查通過');

// 房間接在哪支 Worker：寫在設定檔裡，每次上傳都一起設定，不用到後台點
const setup = tmp => fs.writeFileSync(path.join(tmp, 'wrangler.json'), JSON.stringify({ name: PROJECT, pages_build_output_dir: out, compatibility_date: JSON.parse(fs.readFileSync(path.join(root, 'cloud/wrangler.json'), 'utf8')).compatibility_date, durable_objects: { bindings: [{ name: 'HALL', class_name: 'Hall', script_name: 'coldlight-rooms' }] } }));
if (has('deploy')) { const code = await wrangler(['pages', 'deploy', '--branch=' + (has('preview') ? 'preview' : 'main'), '--commit-dirty=true', '--commit-message=release ' + ver.replace('　', ' ')], { setup }); console.log(code ? '沒有傳完：再跑一次 node tools/pages.mjs --deploy --no-build，傳過的檔會跳過' : '上傳完成'); process.exit(code); }
if (has('dev')) process.exit(await wrangler(['pages', 'dev', '--ip', '127.0.0.1', '--port', '6104', '--show-interactive-dev-session=false'], { setup }));
