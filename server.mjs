// 正式版伺服器：送 dist/ 底下的檔案，另外在 /net 收多人連線（server/rooms.mjs）。用 start.ps1 啟動（隱藏視窗，不隨終端機關閉）。
import { createServer } from 'node:http'; import { createReadStream, appendFileSync, mkdirSync, statSync } from 'node:fs'; import { realpath, stat, readFile } from 'node:fs/promises'; import { resolve, relative, isAbsolute, extname, sep } from 'node:path'; import { pipeline } from 'node:stream/promises'; import { gzipSync } from 'node:zlib'; import { attach } from './server/rooms.mjs'; import { who } from './server/who.mjs';
const port = +(process.argv[2] || 6102), root = resolve(import.meta.dirname, 'dist'), logs = process.env.COLD_LOGS || resolve(import.meta.dirname, '.runtime/logs'); mkdirSync(logs, { recursive: true });
const log = t => appendFileSync(logs + '/aigame.log', new Date().toISOString() + ' pid=' + process.pid + ' ' + t + '\n'); process.on('uncaughtExceptionMonitor', e => log(e.stack));
const mime = new Map(Object.entries({ '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.webm': 'audio/webm', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8', '.bc7': 'application/octet-stream', '.astc': 'application/octet-stream', '.gz': 'application/octet-stream' })), zip = new Set(['.js', '.html', '.css', '.json', '.svg', '.bin', '.glb', '.wasm', '.bc7', '.astc']), cache = new Map();
async function locate(name) {
  if (/[\\:\x00-\x1f]/.test(name) || name.split('/').some(s => !s || s.startsWith('.') || /[. ]$/.test(s)) || !mime.has(extname(name).toLowerCase())) return;
  const file = await realpath(resolve(root, name)), rel = relative(await realpath(root), file); if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep)) return; const info = await stat(file); if (info.isFile()) return { file, info, ext: extname(name).toLowerCase() };
}
// 裝置回報：遊戲把手機上的錯誤傳回來，寫進另一個記錄檔。只收短文字、每分鐘最多 120 則、檔案滿 5 MB 就不再寫
const notes = logs + '/aigame_report.log'; let minute = 0, count = 0;
async function note(q, r) {
  const m = Math.floor(Date.now() / 6e4); if (m !== minute) { minute = m; count = 0; } if (++count > 120 || (statSync(notes, { throwIfNoEntry: false })?.size || 0) > 5e6) return r.writeHead(429, { Connection: 'close' }).end();
  const a = []; let n = 0; for await (const c of q) { if ((n += c.length) > 12000) return r.writeHead(413, { Connection: 'close' }).end(); a.push(c); }
  appendFileSync(notes, `${new Date().toISOString()} ${who(q)} ${Buffer.concat(a).toString('utf8').replace(/[\x00-\x1f\x7f]+/g, ' ')}\n`); r.writeHead(204).end();
}
const server = createServer(async (q, r) => {
  r.setHeader('X-Content-Type-Options', 'nosniff'); r.setHeader('X-Robots-Tag', 'noindex, nofollow'); r.setHeader('X-Frame-Options', 'DENY'); r.setHeader('Referrer-Policy', 'same-origin'); if (q.method === 'POST' && q.url === '/report') return note(q, r).catch(() => r.destroy()); if (q.method !== 'GET' && q.method !== 'HEAD') return r.writeHead(405, { Allow: 'GET, HEAD' }).end();
  try {
    const p = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html', a = await locate(p); if (!a) return r.writeHead(404).end(); const { file, info, ext } = a, tag = `W/"${info.size.toString(36)}-${Math.round(info.mtimeMs).toString(36)}"`;
    r.setHeader('Content-Type', mime.get(ext)); r.setHeader('ETag', tag); r.setHeader('Cache-Control', /^assets\/[\w.]+-[\w-]{8}\.(js|css|woff2?)$/.test(p) ? 'public, max-age=31536000, immutable' : 'no-cache'); r.setHeader('Vary', 'Accept-Encoding'); if (q.headers['if-none-match'] === tag) return r.writeHead(304).end();
    if (zip.has(ext) && info.size < 40e6 && /\bgzip\b/.test(q.headers['accept-encoding'] || '')) { let z = cache.get(file); if (!z || z.tag !== tag) { z = { tag, b: gzipSync(await readFile(file), { level: 6 }) }; cache.set(file, z); } r.setHeader('Content-Encoding', 'gzip'); r.setHeader('Content-Length', z.b.length); return r.end(q.method === 'HEAD' ? undefined : z.b); }
    r.setHeader('Content-Length', info.size); if (q.method === 'HEAD') return r.end(); await pipeline(createReadStream(file), r);
  } catch (e) { if (r.destroyed || r.headersSent) return; if (e instanceof URIError) return r.writeHead(400).end(); if (['ENOENT', 'ENOTDIR', 'EACCES', 'EINVAL'].includes(e.code)) return r.writeHead(404).end(); log(e.stack); r.writeHead(500).end(); }
}); attach(server, log); const host = process.env.COLD_HOST || '0.0.0.0'; server.listen(port, host, () => log('listening on ' + host + ':' + port));
