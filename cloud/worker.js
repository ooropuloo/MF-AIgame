// 雲端的房間伺服器（Cloudflare Worker＋一個 Durable Object）。規則跟 113 用的是同一份 server/hall.mjs，人數統計在 crowd.js，這裡只負責接線。
// 全部的房間和統計放在同一個物件「hall」裡：同一間房的人一定連到同一個地方，免費額度也只算一份存在時間。
import { memory } from './rapier.js';   // 要排第一個
import { DurableObject } from 'cloudflare:workers';
import { MAX, clients, connect, count, fresh, setup } from '../server/hall.mjs';
import { Crowd } from './crowd.js'; import PAGE from './stats.html'; import front from './front.js';

/** 把雲端的 WebSocket 包成 node 的 ws 套件那種介面 */
class Sock {
  constructor(w, got) { this.w = w; this.f = {}; this.bufferedAmount = 0; w.binaryType = 'arraybuffer'; w.accept(); w.addEventListener('message', e => { if (this.done) return; got(); const s = typeof e.data === 'string', d = s ? e.data : Buffer.from(e.data); if (d.length > MAX.size) return this.close(1009, '太大'); this.f.message?.(d, !s); }); w.addEventListener('close', e => { try { w.close(e.code === 1005 || e.code === 1006 ? 1000 : e.code); } catch { /* 已經關了 */ } this.end(e.code); }); w.addEventListener('error', () => this.end()); }
  get readyState() { return this.done ? 3 : this.w.readyState; }
  on(k, f) { this.f[k] = f; }
  send(d) { if (this.done) return; try { this.w.send(d); } catch { this.end(); } }
  close(code, why) { if (this.done) return; try { this.w.close(code, why); } catch { /* 對方已經不在 */ } this.end(); }
  terminate() { this.close(1001, '太久沒有回應'); }
  ping() {}   // 雲端送不出 ping；玩家的網頁每秒都會送一則對時訊息，用那個判斷還在不在
  end(code = 1006) { if (this.done) return; this.done = true; queueMicrotask(() => this.f.close?.(code)); }   // 晚一拍：跟 ws 套件一樣，不會在房間對大家送訊息的半路把人移走
}

const none = s => new Response(null, { status: s }), json = o => new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const HTML = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
const hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

export class Hall extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); fresh(); setup({ log: t => { console.log(t); if (/出錯|開場失敗/.test(t)) this.note('伺服器 ' + t); } }); this.sql = ctx.storage.sql; this.crowd = new Crowd(this.sql); this.use = { d: '', req: 0, msg: 0 };
    // quota：每天用掉的免費額度；note：玩家裝置回報的錯誤，只留最近 300 則
    this.sql.exec('CREATE TABLE IF NOT EXISTS quota (d TEXT PRIMARY KEY, req INTEGER, msg INTEGER) WITHOUT ROWID; CREATE TABLE IF NOT EXISTS note (n INTEGER PRIMARY KEY, at INTEGER, t TEXT);');
  }
  async fetch(q) {
    const u = new URL(q.url), p = u.pathname; this.roll().req++; this.stay();
    if (p === '/net') return this.net(q, u); if (p === '/stats') return new Response(PAGE, { headers: HTML }); if (p === '/stats.json') return this.stats(q, u);
    // 只收自己網頁送的
    if (q.headers.get('Upgrade')) return none(403); if (q.method !== 'POST') return none(405); const o = q.headers.get('Origin'); if (o ? o !== u.origin : q.headers.get('Sec-Fetch-Site') !== 'same-origin' && !this.env.DEV) return none(403); const t = await q.text(); if (t.length > 12000) return none(413);
    if (p === '/here') { let m; try { m = JSON.parse(t); } catch { return none(400); } return none(this.crowd.here(m, q.headers.get('CF-Connecting-IP') || '', Date.now()) ? 204 : 400); } if (p === '/report') return none(this.note(t) ? 204 : 429); return none(404);
  }
  /** 閒置十秒就會被收出記憶體，「誰在線上」就不見了。所以最後一次有人來之後，掛一個計時器撐過下一次報到；真的沒人了才存檔、讓它睡 */
  stay() { clearTimeout(this.wake); this.wake = setTimeout(() => { if (clients.size) return this.stay(); this.crowd.sweep(Date.now()); this.flush(); }, 8e4); }

  net(q, u) {
    if (q.headers.get('Upgrade') !== 'websocket') return none(426); const o = q.headers.get('Origin'), ip = q.headers.get('CF-Connecting-IP') || '';
    // 只收自己網頁開的連線。沒有 Origin 的是程式，只有本機試跑（DEV）才收
    const near = !!this.env.DEV && /^(127\.|::1|$)/.test(ip); let ok = near; try { if (o) ok = new URL(o).host === u.host; } catch { ok = false; } if (!ok || clients.size >= MAX.conns || (!near && [...clients].filter(w => w.ip === ip).length >= MAX.same)) return none(403);
    const [a, b] = Object.values(new WebSocketPair()); connect(new Sock(b, () => { this.roll().msg++; }), ip); return new Response(null, { status: 101, webSocket: a });
  }

  /** 今天用掉多少免費額度：進來的請求，加上每 20 則連線訊息算一次。照格林威治時間歸零，台灣早上八點 */
  roll() { const t = Date.now(), d = new Date(t).toISOString().slice(0, 10); if (this.use.d !== d) { if (this.use.d) this.flush(); const r = this.sql.exec('SELECT req, msg FROM quota WHERE d = ?', d).toArray()[0]; this.use = { d, req: r?.req || 0, msg: r?.msg || 0 }; this.wrote = t; } else if (t - this.wrote > 6e4) this.flush(); return this.use; }
  flush() { const s = this.use; this.wrote = Date.now(); this.sql.exec('INSERT INTO quota (d, req, msg) VALUES (?, ?, ?) ON CONFLICT (d) DO UPDATE SET req = excluded.req, msg = excluded.msg', s.d, s.req, s.msg); }

  /** 遊戲在玩家裝置上出錯時的回報：手機沒有主控台可以看，只有這裡查得到原因 */
  note(t) { const m = Math.floor(Date.now() / 6e4); if (m !== this.min) { this.min = m; this.cnt = 0; } if (++this.cnt > 12) return false; this.sql.exec('INSERT INTO note (at, t) VALUES (?, ?)', Date.now(), t.replace(/[\x00-\x1f\x7f]+/g, ' ').slice(0, 1500)); this.sql.exec('DELETE FROM note WHERE n <= (SELECT MAX(n) FROM note) - 300'); return true; }

  async stats(q, u) {
    const k = (q.headers.get('Authorization') || '').replace(/^Bearer /, ''); if (!this.env.STATS_HASH || await hex(k) !== this.env.STATS_HASH) return none(403);
    if (q.method === 'POST') {
      const m = await q.json().catch(() => null); if (m?.drop) this.crowd.drop(String(m.drop));   // 站長自己的裝置不要算進去
      if (m?.restart) { for (const [i, o] of this.crowd.on) this.crowd.keep(i, o, Date.now()); this.flush(); setTimeout(() => this.ctx.abort('換成新版'), 100); } return none(204);   // 上傳新程式後，正在跑的這一份最多會再撐五分鐘；讓它馬上重來
    }
    const now = Date.now(), o = { at: now, v: this.env.BUILD, ...this.crowd.look(now), rooms: { ...count(), max: MAX.rooms }, quota: { req: this.use.req, msg: this.use.msg, max: 1e5 }, wasm: memory() };
    if (u.searchParams.has('notes')) o.notes = this.sql.exec('SELECT at, t FROM note ORDER BY n DESC LIMIT 300').toArray(); if (u.searchParams.has('where')) o.where = /colo=(\w+)/.exec(await (await fetch('https://www.cloudflare.com/cdn-cgi/trace')).text())?.[1]; return json(o);
  }
}

export default front;
