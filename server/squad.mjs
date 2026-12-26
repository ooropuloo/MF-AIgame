// 倒地與救援：守點和任務合作共用。
import { COOP } from '../src/net/proto.js';
export class Squad {
  constructor(room, sim) { this.room = room; this.sim = sim; this.time = 0; this.lost = 0; }
  down(p) { if (p.dead) return; p.dead = true; p.bleed = COOP.bleed; p.score.d++; this.sim.emit({ k: 'down', id: p.id, sec: COOP.bleed }); }
  up(p, by) { p.dead = p.out = false; this.sim.emit({ k: 'up', id: p.id, by, hp: COOP.back, spare: p.spare }); }
  revive(p, id) { const q = this.room.players.get(id); if (!q?.dead || q.out || p.dead || Math.hypot(q.seat.pos.x - p.seat.pos.x, q.seat.pos.z - p.seat.pos.z) > COOP.reach + 1.2) return; p.score.r++; this.up(q, p.id); }
  bleed(p) { p.out = true; this.sim.emit({ k: 'out', id: p.id }); }
}
