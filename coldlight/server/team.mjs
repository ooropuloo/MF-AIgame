// 任務合作：任務和敵兵在房主的裝置上跑，這裡檢查格式後轉給隊友，另外管倒地、救援、回檢查點、房主斷線。
import { Squad } from './squad.mjs';
import { E } from '../src/net/proto.js';
const WIDE = Object.keys(E).length, KEEP = new Set(['fire', 'act', 'hurt', 'die', 'fnade', 'ow', 'do', 'sync']), fin = Number.isFinite;

/** 代替 Sim：沒有自己的戰場，只排要送出去的事件 */
export class Relay { constructor() { this.out = []; this.burnt = []; this.list = []; this.gates = { has: n => typeof n === 'string' && n.length < 40 }; this.dir = { rows: () => this.list }; } emit(e) { this.out.push(e); } burst() {} close() {} }

export class Team extends Squad {
  /** patience：房主沒有回應多少秒就結束 */
  constructor(room, sim, patience) { super(room, sim); this.lead = room.host; this.patience = patience; this.ep = 1; this.stage = 0; this.off = 0; this.held = false; this.ran = false; }
  /** live：房主只是連線斷了一下，任務還在他那邊跑；重新整理的話就從檢查點再來 */
  join(p) { p.dead = p.away = p.out = false; p.score ??= { k: 0, h: 0, d: 0, r: 0 }; if (p.id === this.lead) { if (this.ran && !p.live) this.wipe(p.id); this.ran = true; } return { go: { lead: this.lead, ep: this.ep, stage: this.stage } }; }
  step(dt) {
    const R = this.room, L = R.active(), h = R.players.get(this.lead); if (!h) return this.over({ left: true }); const off = !h.ws || !h.loaded || h.away; if (off !== this.held) { this.held = off; this.sim.emit({ k: 'held', on: off }); } if (off) { if ((this.off += dt) > this.patience) this.over({ left: true }); return; }
    this.off = 0; this.time += dt; for (const p of L) if (p.dead && !p.out && (p.bleed -= dt) <= 0) this.bleed(p); if (L.some(p => !p.dead && !p.away && !p.bot) || (L.some(p => p.bot && !p.dead) && L.some(p => !p.bot && !p.out && !p.away))) this.lost = 0;   // 電腦救得到人才算還沒輸
     else if ((this.lost += dt) > 2.5) this.wipe();
  }
  /** 清場重來。編號加一，房主還沒清掉之前送來的就不收 */
  wipe(not) { this.ep++; this.lost = 0; this.sim.list = []; for (const p of this.room.players.values()) p.dead = p.out = false; this.sim.emit({ k: 'wipe', ep: this.ep, i: this.stage, not }); }
  /** 房主的回報 */
  feed(ep, rows, ev) { if (ep !== this.ep) return; if (Array.isArray(rows)) this.sim.list = rows.slice(0, 48).filter(r => Array.isArray(r) && r.length === WIDE && r.every(fin)); if (Array.isArray(ev)) for (const e of ev.slice(0, 80)) this.take(e); }
  take(e) {
    if (e?.k === 'win') return this.over({ win: true }); if (e?.k === 'cp') { const i = e.i | 0, up = i > this.stage; if (i < 0 || i > 99) return; this.stage = i; this.sim.emit({ k: 'cp', i, not: this.lead }); if (up) for (const p of this.room.players.values()) if (p.dead) this.room.put(p); return; }
    if (!KEEP.has(e?.k)) return; if (e.k === 'die') { const q = this.room.players.get(e.by); if (q?.score) { q.score.k++; if (e.part === 'head') q.score.h++; } } this.sim.emit({ ...e, not: this.lead });
  }
  /** 電腦隊友的位置和動作都由房主的裝置代報 */
  extra(p, id) { const q = p.id === this.lead && this.room.players.get(id); return q?.bot ? q : null; }
  tellLead(e) { if (!this.held) this.room.players.get(this.lead)?.send({ t: 'e', e }); }
  hit(p, m) { if (p.id !== this.lead) this.tellLead({ k: 'hit', by: p.id, ...m }); }
  use(p, id) { if (p.id !== this.lead) this.tellLead({ k: 'use', id }); }
  over(o) { this.done = { time: Math.round(this.time), ...o }; }
}
