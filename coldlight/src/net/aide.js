// 任務合作的電腦隊友：在房主的裝置上跑，腦袋跟守點同一份（bot.js）。伺服器那邊它有座位，所以畫面、敵兵瞄準、倒地救援都照真人隊友的路走，
// 這裡只負責三件事：每格想一次、把狀態附在房主的回報後面、跟丟了帶回來。任務腳本的觸發不看它（lead.js 的 party），不會搶先開戰。
import * as THREE from 'three';
import { F } from './proto.js';
import { Bot } from './bot.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Aide {
  constructor(m, id) {
    this.m = m; this.id = id; this.dead = this.out = false; this.guard = 1.5; this.lost = 0; this.ask = 0; const g = m.g;
    this.ai = new Bot(null, { get nav() { return g.nav; }, get world() { return g.world; } }, {
      hit: (f, d, part, v) => m.on({ k: 'hit', by: id, f: f.nid, d, part, v: v.toArray(), i: 78, b: 0 }), down: () => { this.dead = true; this.ask = 0; this.send({ k: 'down', by: 0, part: 'torso' }); }, revive: who => this.send({ k: 'rev', id: who }), play: a => this.send({ k: 'act', a }),
      block: (p, x, z) => !!g.world.cast(V(p.x, p.y + 1.1, p.z), V(x, 0, z), .6),
    }); this.place();
  }
  send(e) { this.m.send({ k: 'bot', id: this.id, e }); }
  place() { const p = this.m.g.player, q = this.spot() ?? this.m.beside([p.pos.x, p.pos.z, 0], true); this.ai.reset([q[0], q[1], p.yaw * 57.2958]); }
  /** 玩家背後站得住、玩家看得到、又沒有別人的點 */
  spot() {
    const m = this.m, g = m.g, p = g.player, N = g.nav, from = V(p.pos.x, p.pos.y + 1.2, p.pos.z); for (let i = 0; i < 20; i++) { const a = p.yaw + (Math.random() - .5) * 2.2, r = 1.4 + Math.random() * 2.8, x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r; if (N.walkable(x, z) && N.mains.has(N.area[N.id(x, z)]) && ![...m.aides.values()].some(o => o !== this && flat(o.ai.pos, { x, z }) < 1.1) && g.world.sees(from, V(x, N.height(x, z) + 1.2, z))) return [x, z]; } return null;
  }
  /** 跟丟了：帶到玩家背後，血和彈匣照舊 */
  bring() { const A = this.ai, { hp, ammo } = A; this.lost = 0; this.place(); A.hp = hp; A.ammo = ammo; }
  /** 玩家的畫面裡看得到它嗎 */
  shown() { const g = this.m.g, p = g.player, A = this.ai, dx = A.pos.x - p.pos.x, dz = A.pos.z - p.pos.z, L = Math.hypot(dx, dz) || 1; return (-Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz) / L > .35 && g.world.sees(p.cam, V(A.pos.x, A.pos.y + 1.2, A.pos.z)); }
  step(dt) {
    const m = this.m, g = m.g, p = g.player, A = this.ai; if (m.fin) return; this.guard -= dt;
    if (this.dead) { const q = m.dir.byId.get(this.id); if (q && !(q.flags & F.DOWN) && (this.ask += dt) > 1.5) { this.ask = 0; this.send({ k: 'down', by: 0, part: 'torso' }); } return; }   // 斷線時沒送到的補送
    A.step(dt, m.dir.list.filter(f => f.awake && !f.dormant && !f.dead && (f.kind !== 'sniper' || flat(f.pos, A.pos) < 12)), [{ id: m.me, pos: p.pos, yaw: p.yaw, dead: p.dead, out: !!m.fell?.out, bot: false }, ...m.dir.mates.map(q => { const a = m.aides.get(q.id)?.ai; return { id: q.id, pos: a?.pos ?? q.pos, dead: q.dead, out: !!(q.flags & F.OUT), bot: !!a, helps: a?.helps }; }).filter(q => q.id !== this.id)]);
    const d = flat(A.pos, p.pos); if (p.dead || d < 4 || (d < 13 && !(A.halt > 0))) this.lost = Math.max(0, this.lost - dt * .5); else if ((this.lost += dt) > (d > 25 ? 1 : 6) && !this.shown()) this.bring();
  }
  hurt(n) { if (!this.dead && this.guard <= 0) this.ai.hurt(n); }
  hear(e) { if (e.k === 'up') { this.dead = this.out = false; this.guard = 1.5; this.ai.back(e.hp); } else if (e.k === 'spawn') { this.dead = this.out = false; this.guard = 1.5; this.place(); } else if (e.k === 'out') this.out = true; }
  row() { return [this.id, ...this.ai.row()]; }
}
