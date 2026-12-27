// 連線：握手、斷線自動重連、對時。只管收送，內容交給 on 的人處理。
import { PROTO } from './proto.js';
const SEAT = 'cold.seat', clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const url = () => { const u = new URL('net', location.href); u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'; u.search = u.hash = ''; return u.href; };

export class Link {
  /** on：{ up(back), down(), fail(), message(m), voice(buffer) } */
  constructor(on) { this.on = on; this.ws = null; this.want = false; this.tries = 0; this.rtt = 0; this.reset(); setInterval(() => this.beat(), 1000); document.addEventListener('visibilitychange', () => { if (!document.hidden && this.want && !this.open) { this.tries = 0; this.dial(); } }); }
  reset() { this.off = null; this.jit = 45; this.delay = 110; this.heard = performance.now(); }
  get open() { return this.ws?.readyState === 1; }
  /** 伺服器時間（毫秒）。畫面上的別人要再往回看 delay 那麼多，兩筆快照之間才有東西可以內插。 */
  get now() { return performance.now() - (this.off ?? 0); }
  /** 保住座位的鑰匙：重新整理或被系統收掉分頁，都能回到原來的位子 */
  get seat() { try { const s = JSON.parse(sessionStorage.getItem(SEAT)); return s && Date.now() - s.at < 3e5 ? s : null; } catch { return null; } }
  set seat(s) { try { s ? sessionStorage.setItem(SEAT, JSON.stringify({ ...s, at: Date.now() })) : sessionStorage.removeItem(SEAT); } catch { /* 無痕模式沒有儲存空間 */ } }
  connect(name) { this.name = name; this.want = true; this.tries = 0; if (this.open) this.hello(); else this.dial(); }
  hello() { const s = this.seat; this.raw({ t: 'hi', v: PROTO, name: this.name, ...(s && { code: s.code, key: s.key }) }); }
  dial() {
    clearTimeout(this.tm); if (!this.want || (this.ws && this.ws.readyState < 2)) return; const w = this.ws = new WebSocket(url()); w.binaryType = 'arraybuffer'; const late = setTimeout(() => w.readyState === 0 && w.close(), 6000);
    w.onopen = () => { clearTimeout(late); this.reset(); this.hello(); }; w.onmessage = e => { this.heard = performance.now(); if (typeof e.data !== 'string') return this.on.voice(e.data); let m; try { m = JSON.parse(e.data); } catch { return; } this.take(m); };
    w.onclose = e => { clearTimeout(late); if (this.ws !== w) return; this.ws = null; if (!this.want) return; if (e.code === 4001) { this.want = false; this.on.fail('elsewhere'); return; } this.on.down(); if (++this.tries > 14) { this.want = false; this.on.fail('lost'); return; } this.tm = setTimeout(() => this.dial(), Math.min(4000, 250 * 1.7 ** this.tries)); };
  }
  take(m) {
    const n = Array.isArray(m) ? m[1] : m.t === 'x' ? m.n : null; if (n !== null) this.clock(n); if (m.t === 'pong') { this.rtt = this.rtt ? this.rtt * .8 + (performance.now() - m.n) * .2 : performance.now() - m.n; return; }
    if (m.t === 'in') { this.seat = { code: m.code, key: m.key }; this.tries = 0; } if (m.t === 'hi') { this.tries = 0; if (m.lost) this.seat = null; } this.on.message(m);
  }
  /** 對時：取最快到的那幾封當基準，慢到的當成抖動；網路抖就把畫面往後挪一點，換取不跳格。 */
  clock(n) { const d = performance.now() - n; if (this.off === null || d < this.off) this.off = d; else this.off += Math.min(d - this.off, 400) * .0015; const late = Math.min(d - this.off, 400); this.jit = Math.max(this.jit * .996, late); const want = clamp(62 + this.jit * 1.1, 95, 320); this.delay += clamp(want - this.delay, -.35, 2.5); }
  beat() { if (!this.want) return; const s = this.seat; if (s && this.open) this.seat = s; if (this.open) { this.raw({ t: 'ping', n: performance.now() }); if (performance.now() - this.heard > 7000) this.ws.close(); } }
  raw(o) { if (this.open) this.ws.send(o instanceof ArrayBuffer || ArrayBuffer.isView(o) ? o : JSON.stringify(o)); }
  quit() { this.want = false; clearTimeout(this.tm); this.seat = null; this.raw({ t: 'out' }); const w = this.ws; this.ws = null; w?.close(); }
}
