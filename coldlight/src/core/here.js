import { LAST } from '../game/levels/index.js';
// 雲端版的人數統計：遊戲開在眼前時，每 30 秒報到一次。只送隨機編號、手機或電腦、玩到哪裡，不送名字；伺服器那頭不記 IP（cloud/worker.js）。
let mine; const KEY = 'cold.id';   // 內容是 off 就不報到：站長在統計頁按過「這台不要算進去」
const own = () => { try { let v = localStorage.getItem(KEY); if (!v) localStorage.setItem(KEY, v = make()); return v; } catch { return mine ??= make(); } }, make = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
/** 0 剛打開、1 選單、多人連線或彩蛋小地圖、2～6 第一到第五章、7 全部破關 */
const place = g => !g.ready ? 0 : g.def?.bonus || (g.match && g.match.mode !== 'team') || !['play', 'pause', 'dead', 'result'].includes(g.state) ? 1 : g.state === 'result' && g.index === LAST ? 7 : 2 + (g.index || 0);

export function here(g) {
  if (!__CLOUD__ || (navigator.webdriver && !/[?&]here\b/.test(location.search))) return; const k = matchMedia('(pointer: coarse)').matches ? 'm' : 'p'; let last = '', at = -1e9;
  // 編號每次重讀：遊戲開著的時候，另一頁可能剛按了「不要算進去」
  const send = x => { const i = own(); if (i === 'off') return; const f = place(g), m = g.match || g.net?.room ? 1 : 0, b = JSON.stringify({ i, k, f, m, x }); last = x ? '' : f + '/' + m; at = performance.now(); if (x) navigator.sendBeacon?.('here', b); else fetch('here', { method: 'POST', body: b, keepalive: true }).catch(() => {}); };
  const look = () => { if (!document.hidden && (last !== place(g) + '/' + (g.match || g.net?.room ? 1 : 0) || performance.now() - at > 29e3)) send(); };
  setInterval(look, 3000); addEventListener('pagehide', () => send(1)); for (const e of ['pageshow', 'visibilitychange']) (e === 'pageshow' ? window : document).addEventListener(e, look); look();
}
