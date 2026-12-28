// 假玩家：照協定連線、回報位置，給 mp.mjs（純伺服器）與 mpweb.mjs（真的瀏覽器）共用。
import WebSocket from 'ws'; import { PROTO, F } from '../../src/net/proto.js';
export const wait = s => new Promise(r => setTimeout(r, s * 1000)), until = async (f, s = 10) => { const e = performance.now() + s * 1000; while (performance.now() < e) { const v = await f(); if (v) return v; await wait(.02); } return null; };
export class Fake {
  constructor(name, url) { this.name = name; this.url = url; this.ev = []; this.x = []; this.w = null; this.pos = [0, 0, 0]; this.yaw = 0; this.hp = 100; this.shots = 0; this.flags = 0; this.live = false; }
  /** 測別台主機時要帶網頁的來源，不然伺服器不收；本機不用 */
  open(seat, opt = /^ws:\/\/127\./.test(this.url) ? undefined : { origin: new URL(this.url.replace(/^ws/, 'http')).origin }) { return new Promise((r, j) => { const w = this.ws = new WebSocket(this.url, opt); w.on('error', j); w.on('open', () => { this.raw({ t: 'hi', v: PROTO, name: this.name, ...seat }); r(this); }); w.on('message', (d, bin) => { if (bin) { (this.voice ??= []).push(d); return; } const m = JSON.parse(d); if (Array.isArray(m)) { this.w = m; this.nw = (this.nw || 0) + 1; return; } this.take(m); }); }); }
  raw(o) { this.ws.send(Buffer.isBuffer(o) ? o : JSON.stringify(o)); }
  take(m) { this.ev.push(m); if (m.t === 'in') this.seat = { code: m.code, key: m.key }, this.me = m.you; if (m.t === 'room') this.room = m; if (m.t === 'load') this.raw({ t: 'ok' }); if (m.t === 'go') { if (m.at) this.pos = [m.at[0], 0, m.at[1]]; this.live = true; this.hp = 100; this.go = m; } if (m.t === 'end') { this.live = false; this.end = m; } if (m.t === 'x') for (const e of m.e) { this.x.push(e); this.on?.(e); if (e.k === 'spawn' && e.id === this.me && e.at) { this.pos = [e.at[0], 0, e.at[1]]; this.hp = 100; } } }
  /** 正式離開再斷線，座位不會保留 */
  bye() { if (this.ws.readyState === 1) this.raw({ t: 'out' }); this.ws.close(); }
  got(t) { return this.ev.find(m => m.t === t); }
  tick() { if (this.live && this.ws.readyState === 1) this.raw(['s', ...this.pos, this.yaw, 0, 0, this.flags | F.GROUND, this.shots, this.hp]); }
  e(e) { this.raw({ t: 'e', e }); }
}
