// 語音：走遊戲同一條連線，伺服器只轉送、不保存。16 kHz 單聲道、每個取樣 4 bit（每秒約 8 KB），有人講話才送。
// 收音要 https 才拿得到麥克風；聽別人說話沒有這個限制。
const RATE = 16000, N = 640, IDX = [-1, -1, -1, -1, 2, 4, 6, 8], STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** 一步 ADPCM：s 是狀態 [預測值, 步階索引]，c 是 4 bit 碼 */
const step = (s, c) => { const q = STEP[s[1]]; let d = q >> 3; if (c & 4) d += q; if (c & 2) d += q >> 1; if (c & 1) d += q >> 2; s[0] = clamp(s[0] + (c & 8 ? -d : d), -32768, 32767); s[1] = clamp(s[1] + IDX[c & 7], 0, 88); return s[0]; };
/** 封包：序號 2 bytes、起始預測值 2 bytes、步階索引 1 byte，後面兩個取樣一個 byte。每包自己帶狀態，掉一包不會影響後面。 */
export function pack(x, s, n) {
  const o = new Uint8Array(5 + x.length / 2), v = new DataView(o.buffer); v.setUint16(0, n & 65535); v.setInt16(2, s[0]); o[4] = s[1];
  for (let i = 0; i < x.length; i++) { const t = clamp(Math.round(x[i] * 32767), -32768, 32767), q = STEP[s[1]]; let d = t - s[0], c = 0; if (d < 0) { c = 8; d = -d; } if (d >= q) { c |= 4; d -= q; } if (d >= q >> 1) { c |= 2; d -= q >> 1; } if (d >= q >> 2) c |= 1; step(s, c); o[5 + (i >> 1)] |= i & 1 ? c << 4 : c; } return o;
}
export function unpack(o) { const v = new DataView(o.buffer, o.byteOffset, o.length), s = [v.getInt16(2), clamp(o[4], 0, 88)], x = new Float32Array((o.length - 5) * 2); for (let i = 0; i < x.length; i++) x[i] = step(s, i & 1 ? o[5 + (i >> 1)] >> 4 : o[5 + (i >> 1)] & 15) / 32768; return { n: v.getUint16(0), x }; }
// 收音端：平均後降到 16 kHz，湊滿 40 毫秒交回主執行緒
const WORK = `class C extends AudioWorkletProcessor { constructor() { super(); this.b = new Float32Array(${N}); this.n = this.p = this.s = this.c = 0; this.k = sampleRate / ${RATE}; } process([i]) { const x = i[0]; if (x) for (let j = 0; j < x.length; j++) { this.s += x[j]; this.c++; if (++this.p >= this.k) { this.p -= this.k; this.b[this.n++] = this.s / this.c; this.s = this.c = 0; if (this.n === ${N}) { this.port.postMessage(this.b.slice()); this.n = 0; } } } return true; } } registerProcessor('cold-mic', C);`;
const session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch { /* 只有 iOS 有 */ } };

export class Voice {
  constructor(net) { this.net = net; this.on = false; this.last = new Map(); this.mix = new Map(); this.seq = 0; this.st = [0, 0]; this.floor = .01; this.open = 0; this.pre = []; }
  get audio() { return this.net.g.audio; }
  get talking() { return this.on && this.open > 0; }
  heard(id) { return id === this.net.me ? this.talking : (this.mix.get(id)?.src?.size > 0) || performance.now() - (this.last.get(id) ?? -1e9) < 320; }
  toggle() { if (this.on) this.off(); else this.start(); }
  say(t) { const g = this.net.g; if (this.net.match) g.hud.toast(t, 2.4); else this.net.note(t); }
  async start() {
    if (this.busy) return; if (!navigator.mediaDevices?.getUserMedia) return this.net.match || !this.net.https ? this.say('這個網址是 http，瀏覽器不給用麥克風。') : this.net.note('這個網址不能用麥克風。', this.net.link2().href); this.busy = true;
    try {
      const a = this.audio; a.resume(); session('play-and-record'); this.ms = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); const c = a.ctx; if (!this.mod) { const u = URL.createObjectURL(new Blob([WORK], { type: 'text/javascript' })); await c.audioWorklet.addModule(u); URL.revokeObjectURL(u); this.mod = true; }
      this.src = c.createMediaStreamSource(this.ms); this.hp = c.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 110; this.wk = new AudioWorkletNode(c, 'cold-mic', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' }); this.wk.port.onmessage = e => this.chunk(e.data); this.src.connect(this.hp).connect(this.wk); this.ms.getAudioTracks()[0].onended = () => this.off(); this.on = true; this.say('麥克風開著，講話就會傳出去。');
    } catch (e) { session('playback'); this.stop(); this.say(e.name === 'NotAllowedError' ? '麥克風沒有允許，請到瀏覽器的網站設定打開。' : e.name === 'NotFoundError' ? '找不到麥克風。' : `麥克風打不開：${e.message}`); } finally { this.busy = false; this.paint(); }
  }
  stop() { this.ms?.getTracks().forEach(t => t.stop()); this.src?.disconnect(); this.hp?.disconnect(); if (this.wk) { this.wk.port.onmessage = null; this.wk.disconnect(); } this.ms = this.src = this.hp = this.wk = null; this.open = 0; this.pre.length = 0; }
  off() { if (!this.on) return; this.on = false; this.net.mate?.muted(); this.stop(); session('playback'); this.paint(); }
  /** 40 毫秒的聲音：比環境噪音大才送；開口前那 80 毫秒一起補送，第一個字才不會被切掉。 */
  chunk(x) {
    this.net.mate?.hear(x);   // 語音隊友自己判斷有沒有人講話，靜音也要給
    let e = 0; for (const v of x) e += v * v; const r = this.level = Math.sqrt(e / x.length), was = this.open > 0; this.floor = r < this.floor ? this.floor * .8 + r * .2 : Math.min(.03, this.floor * 1.004); if (r > Math.max(.007, this.floor * 2.8)) this.open = 9; else this.open = Math.max(0, this.open - 1); if (was !== this.open > 0) this.paint();
    if (this.open > 0) { for (const p of this.pre) this.send(p); this.pre.length = 0; this.send(x); } else { this.pre.push(x); if (this.pre.length > 2) this.pre.shift(); }
  }
  send(x) { if (this.net.room?.list.some(q => !q.bot && q.id !== this.net.me)) this.net.link.raw(pack(x, this.st, this.seq++)); }
  // ------------------------------------------------------------ 聽
  /** 收到別人的一包：排進那個人自己的播放佇列。取樣率先補到跟輸出一樣，前後兩包才接得起來。 */
  hear(buf) {
    const c = this.audio.ctx, o = new Uint8Array(buf); if (!c || c.state !== 'running' || o.length < 7) return; this.play(o[0], unpack(o.subarray(1)).x, RATE);
  }
  /** 排進播放佇列。all：語音隊友的聲音來得比講得快，全部排著，不丟 */
  play(id, x, rate, all) {
    const c = this.audio.ctx; if (!c || c.state !== 'running' || !x.length) return; const k = c.sampleRate / rate; let p = this.mix.get(id); if (!p) { const lp = c.createBiquadFilter(), hp = c.createBiquadFilter(), g = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 5600; hp.type = 'highpass'; hp.frequency.value = 210; g.gain.value = 2.1; lp.connect(hp).connect(g).connect(this.audio.bus.radio); this.mix.set(id, p = { in: lp, t: 0, e: 0, f: 0 }); }
    const now = c.currentTime, fresh = p.t < now + .012; if (fresh) { p.t = Math.ceil((now + .09) * c.sampleRate) / c.sampleRate; p.e = 0; p.f = 0; } else if (!all && p.t > now + .5) return;   // 積太多就丟，不然會越講越慢
    const n = Math.floor((x.length - p.f) * k), b = c.createBuffer(1, n, c.sampleRate), y = b.getChannelData(0); let q = p.f; for (let i = 0; i < n; i++, q += 1 / k) { const j = Math.floor(q), a = j ? x[j - 1] : p.e; y[i] = a + (x[Math.min(j, x.length - 1)] - a) * (q - j); } p.f = Math.max(0, q - x.length); p.e = x[x.length - 1]; if (fresh) for (let i = 0; i < 96 && i < n; i++) y[i] *= i / 96;
    const s = c.createBufferSource(); s.buffer = b; s.connect(p.in); s.start(p.t); if (all) { const L = p.src ??= new Set(); L.add(s); s.onended = () => L.delete(s); } p.t += n / c.sampleRate; const w = performance.now(); this.last.set(id, w); if (w - (this.dk ?? 0) > 240) { this.dk = w; this.audio.duck(.34, .5); }   // 有人講話時，槍聲和音樂先讓一點
  }
  /** 被插話：還沒講完的不講了 */
  cut(id) { const p = this.mix.get(id); if (!p?.src) return; for (const s of p.src) { s.onended = null; s.stop(); } p.src.clear(); p.t = 0; }
  /** 按鈕的樣子：關著、開著、正在送 */
  paint() { const b = this.net.g.touch.b.mic, e = this.net.p2?.querySelector('[data-a="n:mic"]'); b.classList.toggle('live', this.on); b.classList.toggle('tk', this.talking); if (e) { e.textContent = this.on ? '關麥克風' : '開麥克風'; e.classList.toggle('on', this.on); } }
}
