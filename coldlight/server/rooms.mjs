// 113 的多人連線入口：把 node 的 ws 接到 hall.mjs（規則都在那邊）。
import { WebSocketServer } from 'ws'; import { readFileSync } from 'node:fs';
import { MAX, clients, connect, setup } from './hall.mjs'; import { who, local } from './who.mjs';
let pubAt = 0, pub = '';
/** 對外的 https 網址（tunnel.ps1 寫的）：邀請連結要用。開發伺服器沒有。 */
const outside = () => { if (process.env.COLD_DEV) return ''; if (Date.now() - pubAt > 5000) { pubAt = Date.now(); try { pub = JSON.parse(readFileSync(new URL('../.runtime/tunnel.json', import.meta.url), 'utf8')).url; } catch { pub = ''; } } return pub; };

export function attach(server, log = () => {}) {
  setup({ log, outside }); const wss = new WebSocketServer({ noServer: true, clientTracking: false, maxPayload: MAX.size, perMessageDeflate: false }), deny = s => { s.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); s.destroy(); };
  // 只收自己網頁開的連線：別的網站就算知道網址，也不能借用玩家的瀏覽器連進來。沒有 Origin 的只收本機（測試程式）
  server.on('upgrade', (q, s, head) => { s.on('error', () => {}); if (q.url.split('?')[0] !== '/net' || clients.size >= MAX.conns) return deny(s); const o = q.headers.origin, ip = who(q); try { if (o ? new URL(o).host !== q.headers.host : !local(q)) return deny(s); } catch { return deny(s); } if (!local(q) && [...clients].filter(w => w.ip === ip).length >= MAX.same) return deny(s); wss.handleUpgrade(q, s, head, w => connect(w, ip)); });
}
