// 多人連線：房間、重新連上、訊息檢查與轉送。敵兵和勝負規則在 coop.mjs／duel.mjs；任務合作的敵兵在房主的裝置上，team.mjs 只轉送。
// 這一份跟主機無關：113 由 rooms.mjs 接上 ws，雲端由 cloud/worker.js 接上 Durable Object，兩邊規則完全相同。
import { randomBytes, randomInt } from 'node:crypto';
import { PROTO, SEATS, HZ, MODES, TEAM, HOLD, DUELS, ROOM, NEED, F } from '../src/net/proto.js';
import { Sim, Seat } from './sim.mjs'; import { Coop } from './coop.mjs'; import { Duel } from './duel.mjs'; import { Team, Relay } from './team.mjs'; import { NAMES } from '../src/net/bot.js';
import M1 from '../src/game/levels/m1.js'; import E1 from '../src/game/levels/e1.js'; import S1 from '../src/game/levels/s1.js';
// rooms：同時最多幾間房。在房間等人的時間（毫秒）：wait 開房後等多久，join 有新的人進來後至少還有多久；時間到還沒開始，房間就關掉
// 斷線的人座位留多久：shut 關掉分頁的（重新整理來得及回來），away 切到別的 App 的（傳邀請給朋友，回來要還在）
const W = +process.env.COLD_WAIT || 3e5;
export const MAX = { conns: +process.env.COLD_CONNS || 64, same: +process.env.COLD_SAME || 10, rooms: +process.env.COLD_ROOMS || 2, wait: W, join: W * .6, shut: W / 12, away: W * .3, spare: W * .2, msgs: 140, voice: 40, tries: 30, size: 4096 }, clients = new Set();
const ARENA = { m1: M1, e1: E1, s1: S1 } /* 守點與對戰的地圖，跟 proto.js 的 HOLD、DUELS 一致 */, STEP = 1 / 30, rooms = new Map(), PART = new Set(['head', 'torso', 'arm', 'leg']);
const num = (v, a, b) => { v = +v; if (!Number.isFinite(v)) throw new Error('數字不對'); return v < a ? a : v > b ? b : v; }, vec = (a, m = 100) => { if (!Array.isArray(a) || a.length !== 3) throw new Error('座標不對'); return a.map(v => Math.round(num(v, -m, m) * 1000) / 1000); }, clean = s => String(s ?? '').normalize('NFC').replace(/[\p{C}<>&"'`\\]/gu, '').trim().slice(0, 10);
let log = () => {}, tally = () => {}, outside = () => '', tries = new Map(), triesAt = 0;
/** 亂猜房號的次數，每十分鐘歸零 */
const tried = () => { if (Date.now() - triesAt > 6e5) { tries.clear(); triesAt = Date.now(); } return tries; };

/** 座位上的人。斷線後保留一陣子，憑 key 回來。 */
class Player {
  constructor(room, id, name) { this.room = room; this.id = id; this.name = name; this.key = randomBytes(12).toString('hex'); this.ws = null; this.gone = 0; this.shut = false; this.seat = new Seat(id); this.s = null; this.loaded = this.ready = this.dead = this.out = this.away = false; this.score = null; this.side = 0; }
  send(o) { const w = this.ws; if (w?.readyState === 1 && w.bufferedAmount < 1e6) w.send(typeof o === 'string' || Buffer.isBuffer(o) ? o : JSON.stringify(o)); }
}

/** 電腦隊友的座位：一直連著、隨時準備好，但不算人：不能當房主，也不能讓房間留著（腦袋在 src/net/bot.js） */
const WIRE = { readyState: 0, bufferedAmount: 0, close() {} };
class Extra extends Player { constructor(room, id, name) { super(room, id, name); this.bot = true; this.ws = WIRE; this.loaded = true; } send() {} }

class Room {
  constructor(code, mode) { this.code = code; this.mode = mode; this.pub = true; this.diff = 'normal'; this.ch = TEAM[0]; this.arena = this.map = HOLD[0]; this.pit = DUELS[0]; this.teams = false; this.bots = 0; this.players = new Map(); this.owner = this.host = 1; this.phase = 'lobby'; this.game = null; this.sim = null; this.acc = 0; this.snap = 0; this.idle = 0; this.end = Date.now() + MAX.wait; }
  /** 最多幾個真人；座位一律四個，剩下的電腦可以坐 */
  get cap() { return ROOM[this.mode]; }
  get here() { return this.people.filter(p => p.ws).length; }
  /** 真人 */
  get people() { return [...this.players.values()].filter(p => !p.bot); }
  /** 補電腦隊友：房主要幾個就幾個，真人優先坐。電腦從最後一個座位往前坐，前面留給真人 */
  fill() { const L = [...this.players.values()].filter(p => p.bot), n = Math.min(this.bots, SEATS - this.people.length); while (L.length > n) this.drop(L.pop()); for (let i = L.length; i < n; i++) { let id = SEATS; while (this.players.has(id)) id--; const used = new Set(L.map(p => p.name)), b = new Extra(this, id, NAMES.find(t => !used.has(t))); L.push(b); this.players.set(id, b); } }
  /** 對戰分兩隊 */
  get split() { return this.mode === 'duel' && this.teams; }
  /** 人少的那一隊 */
  less(L) { return +(L.filter(p => p.side).length * 2 < L.length); }
  /** 電腦補到人少的那一隊。真人有進出或換隊才重排，房主自己移的電腦才留得住 */
  even() { const L = [...this.people], k = L.map(p => `${p.id}:${p.side}`).join() + '|' + this.players.size; if (k === this.mix) return; this.mix = k; for (const b of this.players.values()) if (b.bot) { b.side = this.less(L); L.push(b); } }
  drop(b) { this.players.delete(b.id); this.cast({ t: 'e', e: { k: 'gone', id: b.id, hard: true } }); }
  /** 已經進場、連著線的人 */
  active() { return [...this.players.values()].filter(p => p.loaded && p.ws); }
  cast(o, not) { const s = typeof o === 'string' || Buffer.isBuffer(o) ? o : JSON.stringify(o); for (const p of this.players.values()) if (p !== not) p.send(s); }
  /** 房主暫時斷線時由別人代理，回來就還給他；真的離開才換人 */
  tell() { if (this.phase === 'lobby') { this.fill(); this.even(); } const P = this.people, on = P.find(p => p.ws); if (!P.some(p => p.id === this.owner)) this.owner = (on ?? P[0])?.id ?? 0; this.host = this.players.get(this.owner)?.ws ? this.owner : on?.id ?? this.owner; const o = { t: 'room', code: this.code, mode: this.mode, ch: this.ch, map: this.map, pit: this.pit, teams: this.teams, diff: this.diff, bots: this.bots, pub: this.pub, host: this.host, phase: this.phase, left: Math.max(0, this.end - Date.now()), list: [...this.players.values()].map(p => ({ id: p.id, name: p.name, side: p.side, on: !!p.ws, ready: p.loaded, ...(p.bot && { bot: true }) })) }; for (const p of this.players.values()) p.send({ ...o, you: p.id }); tally(); }
  add(ws, name) { if (this.people.length >= this.cap) return null; if (this.players.size >= SEATS) this.drop([...this.players.values()].findLast(p => p.bot)); let id = 1; while (this.players.has(id)) id++; const p = new Player(this, id, name); p.side = this.less(this.phase === 'lobby' ? this.people : [...this.players.values()]); if (this.players.size) { this.met = true; this.end = Math.max(this.end, Date.now() + MAX.join); } this.players.set(id, p); this.bind(p, ws); return p; }
  bind(p, ws) { if (p.ws && p.ws !== ws) { p.ws.who = null; p.ws.close(4001, '在別處連上'); } p.ws = ws; p.gone = 0; p.loaded = false; ws.who = p; p.send({ t: 'in', code: this.code, key: p.key, you: p.id }); this.tell(); if (this.phase !== 'lobby') p.send({ t: 'load', arena: this.arena, mode: this.mode }); }
  leave(p, hard, shut = false) { p.ws = null; p.gone = Date.now(); p.shut = shut; p.loaded = false; if (hard) this.players.delete(p.id); this.cast({ t: 'e', e: { k: 'gone', id: p.id, hard: !!hard } }); this.tell(); }
  /** 斷線的人座位留多久。在房間等人時，全部的人都斷線就留到房間自己關（房主開了房、切去傳邀請，朋友可能先到） */
  hold(p) { return this.phase !== 'lobby' ? 60e3 : p.shut ? MAX.shut : this.here ? MAX.away : Infinity; }
  /** 等太久：關掉房間，裡面的人回大廳 */
  expire() { const why = this.met ? 'idle' : 'alone'; for (const p of this.players.values()) { p.send({ t: 'no', why }); if (p.ws) p.ws.who = null; } this.players.clear(); log(`房間 ${this.code} 等太久沒有開始`); }
  start() { if (this.phase !== 'lobby' || this.active().length + this.people.filter(p => p.ws && !p.loaded).length < NEED[this.mode]) return; if (this.split && new Set([...this.players.values()].filter(p => p.ws).map(p => p.side)).size < 2) return; this.phase = 'load'; this.arena = this.mode === 'team' ? this.ch : this.mode === 'coop' ? this.map : this.pit; this.t0 = Date.now(); for (const p of this.players.values()) { p.loaded = !!p.bot; p.score = null; } this.tell(); this.cast({ t: 'load', arena: this.arena, mode: this.mode }); log(`房間 ${this.code} 開始載入：${this.mode} ${this.people.length} 人${this.players.size > this.people.length ? `＋電腦 ${this.players.size - this.people.length}` : ''}`); }
  async loaded(p) {
    p.loaded = true; if (this.phase === 'play') { this.enter(p); return; } this.tell(); if (this.phase !== 'load' || this.opening || [...this.players.values()].some(q => q.ws && !q.loaded) && Date.now() - this.t0 < 45e3) return;
    this.opening = true; try { const team = this.mode === 'team', def = ARENA[this.arena], sim = team ? new Relay() : await Sim.open(this.arena, def.open); if (this.phase !== 'load') { sim.close(); return; } this.sim = sim; this.game = team ? new Team(this, sim, MAX.away / 1000) : new (this.mode === 'duel' ? Duel : Coop)(this, sim, def); this.phase = 'play'; this.last = performance.now(); this.tell(); for (const q of this.active()) this.enter(q); log(`房間 ${this.code} 開打`); } finally { this.opening = false; }
  }
  enter(p) { const o = this.game.join(p); if (o.at) p.seat.last.set(o.at[0], 0, o.at[1]); p.s = null; p.send({ t: 'go', mode: this.mode, at: o.at, e: o.wave, now: performance.now(), burnt: this.sim.burnt, ...o.go }); this.cast({ t: 'e', e: { k: 'came', id: p.id } }, p); }
  put(p, at) { p.dead = p.out = false; p.ai?.reset(at); this.sim.emit({ k: 'spawn', id: p.id, at }); }
  state(p, m, now) { const s = this.pose(m); p.s = s; p.away = false; p.heard = now; p.seat.put(s, now); if (m.length > 10 && p.id === this.game?.lead) { this.game.feed(m[10], m[11], m[12]); if (Array.isArray(m[13])) for (const r of m[13].slice(0, SEATS)) { const b = Array.isArray(r) && this.game.extra(p, r[0]); if (b) { b.s = this.pose(r); b.seat.put(b.s, now); } } } }
  pose(m) { return [num(m[1], -60, 60), num(m[2], -20, 20), num(m[3], -60, 60), num(m[4], -99, 99), num(m[5], -1.6, 1.6), num(m[6], 0, 1), num(m[7], 0, 2047) | 0, num(m[8], 0, 1e9) | 0, num(m[9], 0, 200) | 0]; }
  event(p, e) {
    const G = this.game; if (this.phase !== 'play' || !G || !p.loaded) return; const k = e?.k; if ((k === 'nade' || k === 'boom' || k === 'hyd' || k === 'met') && ARENA[this.arena]?.rule === 'snipe' && this.mode === 'duel') return;   // 狙擊對戰只有槍和近戰
    if (k === 'hit') G.hit(p, { f: num(e.f ?? 0, 0, 1e9), to: num(e.to ?? 0, 0, 9), d: num(e.d, 0, 460), part: PART.has(e.part) ? e.part : 'torso', v: vec(e.v, 1.01), i: num(e.i ?? 78, 0, 400), b: e.b ? num(e.b, 0, 400) : 0, w: num(e.w ?? 0, 0, 2) | 0 });
    else if (k === 'down') { G.down(p, { by: num(e.by ?? 0, 0, 9), part: PART.has(e.part) ? e.part : 'torso' }); p.seat.dead = true; }
    else if (k === 'bot') { const b = G.extra?.(p, e.id); if (b && ['down', 'rev', 'act'].includes(e.e?.k)) this.event(b, e.e); }
    else if (k === 'rev') G.revive(p, num(e.id, 1, SEATS));
    else if (k === 'use') G.use?.(p, num(e.id, 0, 1e6));
    else if (k === 'nade') this.cast({ t: 'e', e: { k, by: p.id, n: num(e.n, 0, 1e6), o: vec(e.o), v: vec(e.v, 40) } }, p);
    else if (k === 'boom') { G.blast?.(p, vec(e.p)); this.cast({ t: 'e', e: { k, by: p.id, n: num(e.n, 0, 1e6), p: vec(e.p) } }, p); }
    else if (k === 'hyd') { const t = Date.now(); if (t - (p.hyd ?? 0) < 8000) return; p.hyd = t; G.spell?.(p, { k, p: vec(e.p), el: num(e.el, 0, 3) | 0 }); this.cast({ t: 'e', e: { k, by: p.id, p: vec(e.p), y: num(e.y, -7, 7), el: num(e.el, 0, 3) | 0 } }, p); }
    else if (k === 'met') { const t = Date.now(); if (t - (p.met ?? 0) < 8000) return; p.met = t; G.spell?.(p, { k, p: vec(e.p) }); this.cast({ t: 'e', e: { k, by: p.id, p: vec(e.p) } }, p); }
    else if (k === 'gate') { if (this.sim.gates.has(e.n)) this.cast({ t: 'e', e: { k, by: p.id, n: e.n, d: num(e.d, 0, 460), p: e.p ? vec(e.p) : null, v: e.v ? vec(e.v, 1.01) : null } }); }
    else if (k === 'bar') { if (this.sim.gates.has(e.n)) this.sim.burst(e.n); }
    else if (k === 'act' && ['reload', 'melee', 'throw'].includes(e.a)) this.cast({ t: 'e', e: { k: 'pact', id: p.id, a: e.a } }, p);
  }
  /** 分隊打的時候，對手聽不到 */
  voice(p, b) { const d = Buffer.concat([Buffer.from([p.id]), b]), own = this.split && this.phase !== 'lobby'; for (const q of this.players.values()) if (q !== p && !(own && q.side !== p.side)) q.send(d); }
  tick(now) {
    if (this.phase === 'load' && now - (this.poke ?? 0) > 1000) { this.poke = now; if (Date.now() - this.t0 > 45e3) { const p = this.active().find(p => !p.bot); if (p) this.loaded(p); } }
    const gone = Date.now(); if (this.phase === 'lobby' && gone > this.end) return this.expire(); for (const p of [...this.players.values()]) { if (!p.ws && gone - p.gone > this.hold(p)) { this.players.delete(p.id); this.tell(); } else if (p.ws && p.heard && now - p.heard > 2500) p.away = true; p.seat.dead = p.dead; } const e = deserted(this); if (e !== this.empty) { this.empty = e; tally(); }
    if (this.phase !== 'play') return; const L = this.active(), dt = Math.min(.25, (now - this.last) / 1000); this.last = now; if (!L.some(p => !p.away && !p.bot)) { this.idle += dt; if (this.idle > 240) this.finish({ idle: true }); return; } this.idle = 0;   // 全部的人都切出去了：先暫停
    this.acc += dt; while (this.acc >= STEP) { this.acc -= STEP; this.game.step(STEP); if (this.game.done) { this.flush(now); this.finish(this.game.done); return; } }
    if (now - this.snap >= 1000 / HZ - 4) { this.snap = now; this.flush(now); }
  }
  flush(now) {
    const S = this.sim, n = Math.round(now); if (S.out.length) { const all = []; let mix = false; for (const e of S.out) { all.push(e); if (e.k === 'ow' || e.not) mix = true; } S.out.length = 0; for (const p of this.players.values()) { const a = mix ? all.filter(e => (e.k !== 'ow' || e.to === p.id) && e.not !== p.id) : all; if (a.length) p.send({ t: 'x', n, e: a }); } }
    const s = JSON.stringify(['w', n, this.active().filter(p => p.s).map(p => { const q = p.s.slice(); q[6] = (q[6] & ~(F.DOWN | F.OUT | F.AWAY)) | (p.dead ? F.DOWN : 0) | (p.out ? F.OUT : 0) | (p.away ? F.AWAY : 0); return [p.id, ...q]; }), this.mode === 'duel' ? [] : S.dir.rows()]); for (const p of this.players.values()) if (p.loaded && (p.ws?.bufferedAmount ?? 0) < 2e5) p.send(s);
  }
  finish(o) { const L = [...this.players.values()]; this.cast({ t: 'end', mode: this.mode, ...o, s: L.filter(p => p.score).map(p => ({ id: p.id, name: p.name, side: p.side, ...p.score })) }); log(`房間 ${this.code} 結束：${JSON.stringify(o)}`); this.stop(); for (const p of L) p.loaded = p.dead = p.out = false; for (const p of L) if (p.bot) p.loaded = true; this.phase = 'lobby'; this.end = Date.now() + MAX.wait; this.tell(); }
  stop() { this.sim?.close(); this.sim = this.game = null; }
}

/** 等待室裡的人全都斷線一分鐘以上：還留著等他們回來，但有人要開房就先讓出來，所以大廳不算它占著 */
const deserted = r => r.phase === 'lobby' && r.people.every(p => !p.ws && Date.now() - p.gone > MAX.spare);
/** 大廳要顯示的：開了幾間、上限、公開的房間。不公開的只算進間數，房號不會送出去。 */
const open = () => ({ open: [...rooms.values()].filter(r => !deserted(r)).length, max: MAX.rooms, list: [...rooms.values()].filter(r => r.pub && r.people.length).map(r => ({ code: r.code, mode: r.mode, diff: r.diff, ch: r.ch, map: r.map, pit: r.pit, teams: r.split, by: r.players.get(r.host)?.name ?? '', n: r.people.length, of: r.cap, play: r.phase !== 'lobby' })) });
function spare() {
  const r = [...rooms.values()].find(deserted); if (!r) return false;
  r.players.clear(); rooms.delete(r.code); log(`房間 ${r.code} 沒有人在，讓給別人`); return true;
}

function handle(ws, m) {
  const p = ws.who, r = p?.room;
  if (Array.isArray(m)) { if (m[0] === 's' && r?.phase === 'play' && p.loaded) r.state(p, m, performance.now()); return; }
  switch (m?.t) {
    case 'hi': { if (m.v !== PROTO) { ws.send(JSON.stringify({ t: 'no', why: 'version' })); return; } ws.name = clean(m.name) || '冷光'; ws.hi = true; const o = rooms.get(String(m.code ?? '')), q = o && [...o.players.values()].find(q => q.key === m.key); if (q) { q.name = ws.name; o.bind(q, ws); } else ws.send(JSON.stringify({ t: 'hi', lost: !!m.key, https: outside(), ...open() })); break; }
    case 'ping': ws.send(JSON.stringify({ t: 'pong', n: num(m.n, 0, 1e12) })); break;
    case 'make': { if (!ws.hi || p || !MODES[m.mode]) return; if (rooms.size >= MAX.rooms && !spare()) { ws.send(JSON.stringify({ t: 'no', why: 'busy', max: MAX.rooms })); return; } let c; do c = String(randomInt(1000, 10000)); while (rooms.has(c)); const o = new Room(c, m.mode); if (TEAM.includes(m.ch)) o.ch = m.ch; if (HOLD.includes(m.map)) o.map = m.map; if (DUELS.includes(m.pit)) o.pit = m.pit; o.pub = m.pub !== false; rooms.set(c, o); o.add(ws, ws.name); log(`房間 ${c} 建立：${m.mode}`); break; }
    case 'join': { if (!ws.hi || p) return; if ((tried().get(ws.ip) || 0) >= MAX.tries) { ws.close(4008, '試太多次'); return; } const o = rooms.get(String(m.code ?? '')); if (!o) { tries.set(ws.ip, (tries.get(ws.ip) || 0) + 1); ws.send('{"t":"no","why":"none"}'); } else if (!o.add(ws, ws.name)) ws.send('{"t":"no","why":"full"}'); break; }
    case 'set': if (r && p.id === r.host && r.phase === 'lobby') { if (MODES[m.mode] && r.people.length <= ROOM[m.mode]) r.mode = m.mode; if (TEAM.includes(m.ch)) r.ch = m.ch; if (HOLD.includes(m.map)) r.map = m.map; if (DUELS.includes(m.pit)) r.pit = m.pit; if (['easy', 'normal', 'hard'].includes(m.diff)) r.diff = m.diff; if (typeof m.pub === 'boolean') r.pub = m.pub; if (typeof m.teams === 'boolean') r.teams = m.teams; if ([0, 1, 2, 3].includes(+m.bots) && m.bots !== null && m.bots !== '') r.bots = +m.bots; r.tell(); } break;
    case 'side': { const q = r?.split && r.phase === 'lobby' && r.players.get(m.id); if (q && (q === p || p.id === r.host)) { q.side ^= 1; r.tell(); } break; }   // 自己換隊；房主可以移動任何人
    case 'go': if (r && p.id === r.host) r.start(); break;
    case 'stay': if (r?.phase === 'lobby') { r.end = Date.now() + MAX.wait; r.tell(); } break;
    case 'ok': if (r && !p.loaded && r.phase !== 'lobby') p.live = !!m.live, r.loaded(p).catch(e => { log('開場失敗 ' + e.stack); r.finish({ fail: true }); }); break;
    case 'out': if (r) { ws.who = null; r.leave(p, true); } break;
    case 'e': r?.event(p, m.e); break;
  }
}

let timers = [], due = 0;
/** 有人連著、或還有房間沒收掉，才讓時鐘跑（雲端按存在的時間計算額度，沒人就該停下來） */
function run() {
  if (timers.length) return; const each = (ms, f) => { const t = setInterval(f, ms); t.unref?.(); timers.push(t); };
  each(1000, () => { for (const w of clients) w.n = w.nv = 0; }); each(12e3, () => { for (const w of [...clients]) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } });
  each(15, () => {
    const now = performance.now(); for (const r of [...rooms.values()]) { try { r.tick(now); } catch (e) { log(`房間 ${r.code} 出錯 ${e.stack}`); try { r.finish({ fail: true }); } catch { r.stop(); r.phase = 'lobby'; } } if (!r.people.length) { r.stop(); rooms.delete(r.code); tally(); log(`房間 ${r.code} 關閉`); } }
    if (!clients.size && !rooms.size) { for (const t of timers) clearInterval(t); timers = []; }
  });
}

/** 雲端的物件被收掉再重建時，這個檔案裡的舊資料可能還在，但連線和時鐘都已經失效：全部清掉重來 */
export function fresh() { for (const r of rooms.values()) { try { r.stop(); } catch { /* 物理世界已經不在 */ } } rooms.clear(); clients.clear(); tries.clear(); timers = []; due = 0; }
/** 主機開始前設定一次。log：寫記錄；outside：對外的 https 網址（沒有就空字串） */
export function setup(o) { log = o.log ?? log; outside = o.outside ?? outside; }
/** 還在大廳的人：房間列表有變就通知，短時間內的變動併成一次 */
tally = () => { due ||= setTimeout(() => { due = 0; const s = JSON.stringify({ t: 'n', ...open() }); for (const w of clients) if (w.hi && !w.who && w.readyState === 1) w.send(s); }, 60); };
/** 收一條新連線。ws 的介面照 node 的 ws 套件：on(message|close(代碼)|pong|error)、send、close、terminate、ping、readyState、bufferedAmount */
export function connect(ws, ip) {
  ws.ip = ip; ws.alive = true; ws.n = ws.nv = 0; clients.add(ws); run(); ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => {});
  ws.on('message', (d, bin) => { ws.alive = true; try { if (bin) { if (++ws.nv <= MAX.voice && ws.who?.room && d.length <= 1200) ws.who.room.voice(ws.who, d); return; } if (++ws.n > MAX.msgs) { if (ws.n > MAX.msgs * 4) ws.close(4008, '太快'); return; } handle(ws, JSON.parse(d)); } catch (e) { ws.bad = (ws.bad || 0) + 1; if (ws.bad < 4) log('訊息處理失敗 ' + (e.stack || e)); if (ws.bad > 30) ws.close(4000, '訊息不對'); } });
  ws.on('close', code => { clients.delete(ws); const p = ws.who; if (p && p.ws === ws) p.room.leave(p, false, code === 1001); });   // 1001：網頁關掉或重新整理
}
/** 現在幾間房、裡面幾個人（統計用） */
export const count = () => ({ rooms: rooms.size, players: [...rooms.values()].reduce((n, r) => n + r.here, 0) });
