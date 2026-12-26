// 同時有好幾位玩家時的敵兵指揮：每隻各自挑一位玩家打。守點的伺服器（server/sim.mjs）和任務合作的房主（lead.js）共用。
import * as THREE from 'three';
import { Director } from '../game/ai.js';
import { KINDS } from './proto.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), r2 = v => Math.round(v * 100) / 100;

/** 給敵兵程式看的玩家：位置與姿勢由那個人的裝置回報 */
export class Seat {
  constructor(id) { this.id = id; this.pos = V(); this.cam = V(); this.last = V(); this.anchor = V(); this.h = 1.74; this.crouch = 0; this.speed = 0; this.running = false; this.dead = false; this.took = 0; this.still = 0; this.seenAt = -99; this.at = 0; }
  put(s, now) {
    const [x, y, z, , , c, fl] = s, dt = (now - this.at) / 1000; if (this.at && dt > .01 && dt < 1) this.speed += (Math.min(8, Math.hypot(x - this.pos.x, z - this.pos.z) / dt) - this.speed) * .5; this.at = now;
    this.pos.set(x, y, z); this.crouch = c; this.h = 1.74 - .62 * c; this.cam.set(x, y + 1.62 - .64 * c, z); this.running = !!(fl & 2);
  }
}

/** 子類別要提供 up：還站著的玩家（Seat） */
export class SquadDirector extends Director {
  none = Object.assign(new Seat(0), { dead: true });
  get crowd() { return this.up; }
  /** 找最近的人打，但不要全部擠去同一個人；看得到的目標不輕易換，看不到就改打近的（不然會從別人身邊擠過去）。 */
  pick(f) {
    let b = null, bs = 1e9; for (const p of this.up) { let n = 0; for (const q of this.list) if (q !== f && !q.dead && q.tgt === p) n++; const d = Math.hypot(p.pos.x - f.pos.x, p.pos.z - f.pos.z), s = d - (p === f.tgt && f.los ? Math.min(4, d * .35) : 0) + n * 1.1; if (s < bs) { bs = s; b = p; } }
    if (b) { if (f.tgt !== b) { f.los = false; f.losT = 0; } f.tgt = b; } else f.tgt ||= this.none;
  }
  seen(pos, p) { p.last.copy(pos); p.seenAt = this.time; this.lastSeen = this.time; }
  warm(dt) { if ((this.warmT = (this.warmT ?? 0) - dt) > 0) return; this.warmT = 1; for (const p of this.up) if (this.time - p.seenAt > 3) p.last.lerp(p.pos, .7); }
  wantNade(f) { return this.nades && this.nadeCd <= 0 && (f.tgt?.still ?? 0) > 4 && f.kind === 'rifle' && f.d > 5 && f.d < 15 && f.lostT > .8; }
  /** 每個人各自記：最近挨了多少、在同一個地方待多久 */
  tend(dt) { for (const p of this.up) { p.took = Math.max(0, p.took - this.diff.cap * dt); if (p.pos.distanceTo(p.anchor) > 1.8) { p.anchor.copy(p.pos); p.still = 0; } else p.still += dt; } }
  /** 送給別人看的：每隻一列，欄位順序見 proto.js 的 E */
  rows() { return this.list.filter(f => !f.dead).map(f => [f.nid, KINDS.indexOf(f.kind), r2(f.pos.x), r2(f.pos.y), r2(f.pos.z), r2(f.yaw), r2(f.look.x), r2(f.look.y), r2(f.look.z), r2(f.reloadT > 0 ? .2 : f.aimW || 0), r2(f.crouch), Math.ceil(f.hp), r2(f.aimK || 0), (f.awake ? 1 : 0) | (f.dormant ? 2 : 0)]); }
}
