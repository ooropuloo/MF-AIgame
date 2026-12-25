// 多人連線：房間、重新連上、訊息檢查與轉送。敵兵和勝負規則在 coop.mjs／duel.mjs。
import { WebSocketServer } from 'ws'; import { randomBytes, randomInt } from 'node:crypto'; import { readFileSync } from 'node:fs';
import { PROTO, SEATS, HZ, MODES, F } from '../src/net/proto.js';
import { Sim, Seat } from './sim.mjs'; import { Coop } from './coop.mjs'; import { Duel } from './duel.mjs'; import { who, local } from './who.mjs';
import M1 from '../src/game/levels/m1.js';
// rooms：同時最多幾間房；stale：房間滿了又有人要開時，閒置這麼久（毫秒）還沒開打的就讓出來
const ARENA = { m1: M1 }, STEP = 1 / 30, MAX = { conns: 64, same: 10, rooms: +process.env.COLD_ROOMS || 2, stale: +process.env.COLD_STALE || 6e5, msgs: 140, voice: 40, tries: 30 }, rooms = new Map(), tries = new Map(), PART = new Set(['head', 'torso', 'arm', 'leg']);
const num = (v, a, b) => { v = +v; if (!Number.isFinite(v)) throw new Error('數字不對'); return v < a ? a : v > b ? b : v; }, vec = (a, m = 100) => { if (!Array.isArray(a) || a.length !== 3) throw new Error('座標不對'); return a.map(v => Math.round(num(v, -m, m) * 1000) / 1000); }, clean = s => String(s ?? '').normalize('NFC').replace(/[\p{C}<>&"'`\\]/gu, '').trim().slice(0, 10);
let log = () => {}, tally = () => {}, pubAt = 0, pub = '';
/** 對外的 https 網址（tunnel.ps1 寫的）：邀請連結要用。開發伺服器沒有。 */
const outside = () => { if (process.env.COLD_DEV) return ''; if (Date.now() - pubAt > 5000) { pubAt = Date.now(); try { pub = JSON.parse(readFileSync(new URL('../.runtime/tunnel.json', import.meta.url), 'utf8')).url; } catch { pub = ''; } } return pub; };

/** 座位上的人。斷線後保留一陣子，憑 key 回來。 */
class Player {
  constructor(room, id, name) { this.room = room; this.id = id; this.name = name; this.key = randomBytes(12).toString('hex'); this.ws = null; this.gone = 0; this.seat = new Seat(id); this.s = null; this.loaded = this.ready = this.dead = this.out = this.away = false; this.score = null; }
  send(o) { const w = this.ws; if (w?.readyState === 1 && w.bufferedAmount < 1e6) w.send(typeof o === 'string' || Buffer.isBuffer(o) ? o : JSON.stringify(o)); }
}

class Room {
  constructor(code, mode) { this.code = code; this.mode = mode; this.pub = true; this.diff = 'normal'; this.arena = 'm1'; this.players = new Map(); this.host = 1; this.phase = 'lobby'; this.game = null; this.sim = null; this.acc = 0; this.snap = 0; this.idle = 0; this.used = Date.now(); }
  /** 已經進場、連著線的人 */
  active() { return [...this.players.values()].filter(p => p.loaded && p.ws); }
  cast(o, not) { const s = typeof o === 'string' || Buffer.isBuffer(o) ? o : JSON.stringify(o); for (const p of this.players.values()) if (p !== not) p.send(s); }
  tell() { if (!this.players.get(this.host)?.ws) this.host = [...this.players.values()].find(p => p.ws)?.id ?? this.host; const o = { t: 'room', code: this.code, mode: this.mode, diff: this.diff, pub: this.pub, host: this.host, phase: this.phase, list: [...this.players.values()].map(p => ({ id: p.id, name: p.name, on: !!p.ws, ready: p.loaded })) }; for (const p of this.players.values()) p.send({ ...o, you: p.id }); tally(); }
  add(ws, name) { let id = 1; while (this.players.has(id)) id++; if (id > SEATS) return null; const p = new Player(this, id, name); this.players.set(id, p); this.bind(p, ws); return p; }
  bind(p, ws) { if (p.ws && p.ws !== ws) { p.ws.who = null; p.ws.close(4001, '在別處連上'); } p.ws = ws; p.gone = 0; p.loaded = false; ws.who = p; p.send({ t: 'in', code: this.code, key: p.key, you: p.id }); this.tell(); if (this.phase !== 'lobby') p.send({ t: 'load', arena: this.arena, mode: this.mode }); }
  leave(p, hard) { p.ws = null; p.gone = Date.now(); p.loaded = false; if (hard || this.phase === 'lobby') this.players.delete(p.id); this.cast({ t: 'e', e: { k: 'gone', id: p.id, hard: !!hard } }); this.tell(); }
  start() { if (this.phase !== 'lobby' || (this.mode === 'duel' && this.players.size < 2)) return; this.phase = 'load'; this.t0 = Date.now(); for (const p of this.players.values()) { p.loaded = false; p.score = null; } this.tell(); this.cast({ t: 'load', arena: this.arena, mode: this.mode }); log(`房間 ${this.code} 開始載入：${this.mode} ${this.players.size} 人`); }
  async loaded(p) {
    p.loaded = true; if (this.phase === 'play') { this.enter(p); return; } this.tell(); if (this.phase !== 'load' || this.opening || [...this.players.values()].some(q => q.ws && !q.loaded) && Date.now() - this.t0 < 45e3) return;
    this.opening = true; try { const def = ARENA[this.arena], sim = await Sim.open(this.arena); if (this.phase !== 'load') { sim.close(); return; } this.sim = sim; this.game = new (this.mode === 'duel' ? Duel : Coop)(this, sim, def); this.phase = 'play'; this.last = performance.now(); this.tell(); for (const q of this.active()) this.enter(q); log(`房間 ${this.code} 開打`); } finally { this.opening = false; }
  }
  enter(p) { const o = this.game.join(p); p.seat.last.set(o.at[0], 0, o.at[1]); p.s = null; p.send({ t: 'go', mode: this.mode, at: o.at, e: o.wave, now: performance.now(), burnt: this.sim.burnt }); this.cast({ t: 'e', e: { k: 'came', id: p.id } }, p); }
  put(p, at) { p.dead = p.out = false; this.sim.emit({ k: 'spawn', id: p.id, at }); }
  state(p, m, now) { const s = [num(m[1], -60, 60), num(m[2], -20, 20), num(m[3], -60, 60), num(m[4], -99, 99), num(m[5], -1.6, 1.6), num(m[6], 0, 1), num(m[7], 0, 255) | 0, num(m[8], 0, 1e9) | 0, num(m[9], 0, 200) | 0]; p.s = s; p.away = false; p.heard = now; p.seat.put(s, now); }
  event(p, e) {
    const G = this.game; if (this.phase !== 'play' || !G || !p.loaded) return; const k = e?.k;
    if (k === 'hit') G.hit(p, { f: num(e.f ?? 0, 0, 1e9), to: num(e.to ?? 0, 0, 9), d: num(e.d, 0, 460), part: PART.has(e.part) ? e.part : 'torso', v: vec(e.v, 1.01), i: num(e.i ?? 78, 0, 400), b: e.b ? num(e.b, 0, 400) : 0 });
    else if (k === 'down') { G.down(p, { by: num(e.by ?? 0, 0, 9), part: PART.has(e.part) ? e.part : 'torso' }); p.seat.dead = true; }
    else if (k === 'rev') G.revive(p, num(e.id, 1, SEATS));
    else if (k === 'nade') this.cast({ t: 'e', e: { k, by: p.id, n: num(e.n, 0, 1e6), o: vec(e.o), v: vec(e.v, 40) } }, p);
    else if (k === 'boom') this.cast({ t: 'e', e: { k, by: p.id, n: num(e.n, 0, 1e6), p: vec(e.p) } }, p);
    else if (k === 'gate') { if (this.sim.gates.has(e.n)) this.cast({ t: 'e', e: { k, by: p.id, n: e.n, d: num(e.d, 0, 460), p: e.p ? vec(e.p) : null, v: e.v ? vec(e.v, 1.01) : null } }); }
    else if (k === 'bar') { if (this.sim.gates.has(e.n)) this.sim.burst(e.n); }
    else if (k === 'act' && ['reload', 'melee', 'throw'].includes(e.a)) this.cast({ t: 'e', e: { k: 'pact', id: p.id, a: e.a } }, p);
  }
  voice(p, b) { this.used = Date.now(); this.cast(Buffer.concat([Buffer.from([p.id]), b]), p); }
  tick(now) {
    if (this.phase === 'load' && now - (this.poke ?? 0) > 1000) { this.poke = now; if (Date.now() - this.t0 > 45e3) { const p = this.active()[0]; if (p) this.loaded(p); } }
    const gone = Date.now(); for (const p of [...this.players.values()]) { if (!p.ws && gone - p.gone > (this.phase === 'lobby' ? 15e3 : 60e3)) { this.players.delete(p.id); this.tell(); } else if (p.ws && p.heard && now - p.heard > 2500) p.away = true; p.seat.dead = p.dead; }
    if (this.phase !== 'play') return; const L = this.active(), dt = Math.min(.25, (now - this.last) / 1000); this.last = now; if (!L.some(p => !p.away)) { this.idle += dt; if (this.idle > 240) this.finish({ idle: true }); return; } this.idle = 0;   // 全部的人都切出去了：先暫停
    this.acc += dt; while (this.acc >= STEP) { this.acc -= STEP; this.game.step(STEP); if (this.game.done) { this.flush(now); this.finish(this.game.done); return; } }
    if (now - this.snap >= 1000 / HZ - 4) { this.snap = now; this.flush(now); }
  }
  flush(now) {
    const S = this.sim, n = Math.round(now); if (S.out.length) { const all = [], own = new Map(); for (const e of S.out) { if (e.k === 'ow') { const o = own.get(e.to) || own.set(e.to, []).get(e.to); o.push(e); } else all.push(e); } S.out.length = 0; for (const p of this.players.values()) { const a = own.has(p.id) ? [...all, ...own.get(p.id)] : all; if (a.length) p.send({ t: 'x', n, e: a }); } }
    const s = JSON.stringify(['w', n, this.active().filter(p => p.s).map(p => { const q = p.s.slice(); q[6] = (q[6] & ~(F.DOWN | F.OUT | F.AWAY)) | (p.dead ? F.DOWN : 0) | (p.out ? F.OUT : 0) | (p.away ? F.AWAY : 0); return [p.id, ...q]; }), this.mode === 'coop' ? S.dir.rows() : []]); for (const p of this.players.values()) if (p.loaded && (p.ws?.bufferedAmount ?? 0) < 2e5) p.send(s);
  }
  finish(o) { const L = [...this.players.values()]; this.cast({ t: 'end', mode: this.mode, ...o, s: L.filter(p => p.score).map(p => ({ id: p.id, name: p.name, ...p.score })) }); log(`房間 ${this.code} 結束：${JSON.stringify(o)}`); this.stop(); for (const p of L) { p.loaded = p.dead = p.out = false; if (!p.ws) this.players.delete(p.id); } this.phase = 'lobby'; this.used = Date.now(); this.tell(); }
  stop() { this.sim?.close(); this.sim = this.game = null; }
}

/** 大廳要顯示的：開了幾間、上限、公開的房間。不公開的只算進間數，房號不會送出去。 */
const open = () => ({ open: rooms.size, max: MAX.rooms, list: [...rooms.values()].filter(r => r.pub && [...r.players.values()].some(p => p.ws)).map(r => ({ code: r.code, mode: r.mode, diff: r.diff, by: r.players.get(r.host)?.name ?? '', n: r.players.size, play: r.phase !== 'lobby' })) });
/** 房間都滿了：把開著卻一直沒開打的那間讓出來 */
function spare() {
  const r = [...rooms.values()].filter(r => r.phase === 'lobby' && Date.now() - r.used > MAX.stale).sort((a, b) => a.used - b.used)[0]; if (!r) return false;
  for (const p of r.players.values()) { p.send({ t: 'no', why: 'stale' }); if (p.ws) p.ws.who = null; } r.players.clear(); rooms.delete(r.code); log(`房間 ${r.code} 閒置太久，讓給別人`); return true;
}

function handle(ws, m) {
  const p = ws.who, r = p?.room;
  if (Array.isArray(m)) { if (m[0] === 's' && r?.phase === 'play' && p.loaded) r.state(p, m, performance.now()); return; }
  if (r && m?.t !== 'ping') r.used = Date.now();
  switch (m?.t) {
    case 'hi': { if (m.v !== PROTO) { ws.send(JSON.stringify({ t: 'no', why: 'version' })); return; } ws.name = clean(m.name) || '冷光'; ws.hi = true; const o = rooms.get(String(m.code ?? '')), q = o && [...o.players.values()].find(q => q.key === m.key); if (q) { q.name = ws.name; o.bind(q, ws); } else ws.send(JSON.stringify({ t: 'hi', lost: !!m.key, https: outside(), ...open() })); break; }
    case 'ping': ws.send(JSON.stringify({ t: 'pong', n: num(m.n, 0, 1e12) })); break;
    case 'make': { if (!ws.hi || p || !MODES[m.mode]) return; if (rooms.size >= MAX.rooms && !spare()) { ws.send(JSON.stringify({ t: 'no', why: 'busy', max: MAX.rooms })); return; } let c; do c = String(randomInt(1000, 10000)); while (rooms.has(c)); const o = new Room(c, m.mode); o.pub = m.pub !== false; rooms.set(c, o); o.add(ws, ws.name); log(`房間 ${c} 建立：${m.mode}`); break; }
    case 'join': { if (!ws.hi || p) return; if ((tries.get(ws.ip) || 0) >= MAX.tries) { ws.close(4008, '試太多次'); return; } const o = rooms.get(String(m.code ?? '')); if (!o) { tries.set(ws.ip, (tries.get(ws.ip) || 0) + 1); ws.send('{"t":"no","why":"none"}'); } else if (!o.add(ws, ws.name)) ws.send('{"t":"no","why":"full"}'); break; }
    case 'set': if (r && p.id === r.host && r.phase === 'lobby') { if (MODES[m.mode]) r.mode = m.mode; if (['easy', 'normal', 'hard'].includes(m.diff)) r.diff = m.diff; if (typeof m.pub === 'boolean') r.pub = m.pub; r.tell(); } break;
    case 'go': if (r && p.id === r.host) r.start(); break;
    case 'ok': if (r && !p.loaded && r.phase !== 'lobby') r.loaded(p).catch(e => { log('開場失敗 ' + e.stack); r.finish({ fail: true }); }); break;
    case 'out': if (r) { ws.who = null; r.leave(p, true); } break;
    case 'e': r?.event(p, m.e); break;
  }
}

export function attach(server, logger = () => {}) {
  log = logger; const wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false }), deny = s => { s.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); s.destroy(); };
  // 只收自己網頁開的連線：別的網站就算知道網址，也不能借用玩家的瀏覽器連進來。沒有 Origin 的只收本機（測試程式）
  server.on('upgrade', (q, s, head) => { s.on('error', () => {}); if (q.url.split('?')[0] !== '/net' || wss.clients.size >= MAX.conns) return deny(s); const o = q.headers.origin, ip = who(q); try { if (o ? new URL(o).host !== q.headers.host : !local(q)) return deny(s); } catch { return deny(s); } if (!local(q) && [...wss.clients].filter(w => w.ip === ip).length >= MAX.same) return deny(s); wss.handleUpgrade(q, s, head, w => wss.emit('connection', w, q)); });
  wss.on('connection', (ws, q) => {
    ws.ip = who(q);
    ws.alive = true; ws.n = ws.nv = 0; ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {});
    ws.on('message', (d, bin) => { try { if (bin) { if (++ws.nv <= MAX.voice && ws.who?.room && d.length <= 1200) ws.who.room.voice(ws.who, d); return; } if (++ws.n > MAX.msgs) { if (ws.n > MAX.msgs * 4) ws.close(4008, '太快'); return; } handle(ws, JSON.parse(d)); } catch (e) { ws.bad = (ws.bad || 0) + 1; if (ws.bad < 4) log('訊息處理失敗 ' + (e.stack || e)); if (ws.bad > 30) ws.close(4000, '訊息不對'); } });
    ws.on('close', () => { const p = ws.who; if (p && p.ws === ws) p.room.leave(p, false); });
  });
  let due = 0; tally = () => { due ||= setTimeout(() => { due = 0; const s = JSON.stringify({ t: 'n', ...open() }); for (const w of wss.clients) if (w.hi && !w.who && w.readyState === 1) w.send(s); }, 60); };   // 還在大廳的人：房間列表有變就通知，短時間內的變動併成一次
  const beat = setInterval(() => { for (const w of wss.clients) { w.n = w.nv = 0; } }, 1000), check = setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 12e3);
  const loop = setInterval(() => { const now = performance.now(); for (const r of [...rooms.values()]) { try { r.tick(now); } catch (e) { log(`房間 ${r.code} 出錯 ${e.stack}`); try { r.finish({ fail: true }); } catch { r.stop(); r.phase = 'lobby'; } } if (!r.players.size) { r.stop(); rooms.delete(r.code); tally(); log(`房間 ${r.code} 關閉`); } } }, 15); const calm = setInterval(() => tries.clear(), 6e5); for (const t of [beat, check, loop, calm]) t.unref?.(); return wss;
}
