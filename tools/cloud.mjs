// 雲端房間伺服器（Cloudflare Worker「coldlight-rooms」，程式在 cloud/）。遊戲本體是靜態檔，由 tools/pages.mjs 上傳；第一次要先跑這支的 deploy，那邊才接得到房間。
//   node tools/cloud.mjs dev      本機試跑，只綁 127.0.0.1:6105（6108 給檢查工具接）
//   node tools/cloud.mjs check    只打包、看大小，不上傳
//   node tools/cloud.mjs deploy   上傳。更新時房間會消失，所以有人在房間裡就不傳（加 --now 照樣傳）
import fs from 'node:fs'; import path from 'node:path'; import { createHash, randomBytes } from 'node:crypto'; import { wrangler } from './wrangler.mjs';
const root = path.resolve(import.meta.dirname, '..'), at = f => path.join(root, f), what = process.argv[2] || 'check';
/** 統計頁的鑰匙：只存在這台電腦（.runtime 不進版控），雲端只放它的雜湊 */
export const key = () => { const f = at('.runtime/stats.key'); if (!fs.existsSync(f)) { fs.mkdirSync(at('.runtime'), { recursive: true }); fs.writeFileSync(f, randomBytes(18).toString('base64url')); } return fs.readFileSync(f, 'utf8').trim(); };
/** 物理引擎：拿掉 JS 裡內嵌的二進位，換成旁邊那個一樣的檔 */
export function gen() {
  const d = at('node_modules/@dimforge/rapier3d-compat/dist'), js = fs.readFileSync(path.join(d, 'rapier.mjs'), 'utf8'), wasm = fs.readFileSync(path.join(d, 'rapier_wasm3d_bg.wasm')), i = js.indexOf('"AGFzbQ') + 1, j = js.indexOf('"', i);
  if (!i || !Buffer.from(js.slice(i, j), 'base64').equals(wasm)) throw new Error('物理引擎改版了：內嵌的二進位跟旁邊的檔不同，要重看 cloud/rapier.js'); fs.mkdirSync(at('cloud/gen'), { recursive: true }); fs.writeFileSync(at('cloud/gen/rapier.mjs'), js.slice(0, i) + js.slice(j).replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n')); fs.writeFileSync(at('cloud/gen/rapier.wasm'), wasm);
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const d = new Date(), v = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16).replace(/-/g, '.').replace('T', '-').replace(':', ''), site = 'https://coldlight-mfai.pages.dev', stats = () => fetch(site + '/stats.json', { headers: { Authorization: 'Bearer ' + key() } }).then(r => r.ok ? r.json() : null).catch(() => null);
  gen(); const c = ['--config', at('cloud/wrangler.json'), '--var', 'STATS_HASH:' + createHash('sha256').update(key()).digest('hex'), '--var', 'BUILD:' + v, ...['COLD_ROOMS', 'COLD_WAIT', 'COLD_CONNS', 'COLD_SAME'].filter(k => process.env[k]).flatMap(k => ['--var', k + ':' + process.env[k]])];   // 測試時才會帶的上限與時間
  if (what === 'dev') process.exit(await wrangler(['dev', ...c, '--ip', '127.0.0.1', '--port', '6105', '--inspector-port', '6108', '--var', 'DEV:1', '--persist-to', at('.runtime/cloud'), '--show-interactive-dev-session=false', '--log-level', 'info'], { cwd: at('cloud') }));
  if (what === 'deploy' && !process.argv.includes('--now')) { const o = await stats(); if (o?.rooms.players) { console.error(`現在有 ${o.rooms.players} 個人在房間裡，更新會讓他們的房間消失。等他們玩完，或加 --now 照樣上傳。`); process.exit(2); } }
  const code = await wrangler(['deploy', ...c, ...(what === 'deploy' ? [] : ['--dry-run'])], { cwd: at('cloud') }); if (code || what !== 'deploy') process.exit(code);
  // 上傳成功不等於已經換版：正在跑的那一份最多會再撐五分鐘。叫它重來，等到統計回報的版本是新的才算完成
  const t = Date.now(), wait = s => new Promise(r => setTimeout(r, s * 1000)); while (Date.now() - t < 33e4) { await wait(2); const o = await stats(); if (o?.v === v) { console.log(`已換成 ${v}（等了 ${Math.round((Date.now() - t) / 1000)} 秒）`); process.exit(0); } await fetch(site + '/stats.json', { method: 'POST', headers: { Authorization: 'Bearer ' + key() }, body: '{"restart":1}' }).catch(() => {}); await wait(3); } console.error('五分半了還是舊版，去 Cloudflare 後台看一下'); process.exit(1);
}
