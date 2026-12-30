// 電腦隊友的腦袋：跟著真人走、挑看得到敵人的位置開槍、換彈、救倒地的人。只管想和走，不碰連線：
// 場地由 W 給（nav、world），規則由 act 給（打中、救人、動作）。守點在伺服器跑（server/coop.mjs），任務合作在房主的裝置跑（aide.js），狀態陣列跟真人回報的一樣，別人看不出差別。
import * as THREE from 'three';
import { F, COOP } from './proto.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp, wrap = a => a - 6.283185 * Math.round(a / 6.283185), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** 比真人弱一截：打得到但不搶光。dmg 每發傷害，acc 五公尺內的命中率，far 每公尺掉多少，tough 挨打時算幾成（電腦不太會躲，不然會一直要人救），react 看到敵人到開槍的秒數 */
export const BOT = { hp: 100, mag: 30, rpm: 640, dmg: 24, acc: .55, far: .013, head: .06, tough: .68, react: [.4, .85], burst: [3, 5], rest: [.6, 1.2], reload: 2.3, walk: 2.6, run: 4.6, see: 40, leash: 8, regen: 20, wait: 4.5 };
export const NAMES = ['電腦甲', '電腦乙', '電腦丙'];

export class Bot {
  /** seat：給敵兵看的玩家（squad.js 的 Seat）；act：{ hit(敵人, 傷害, 部位, 方向), down(), revive(編號), play(動作), block(位置, 方向 x, z)：前面有沒有關著的門（可以不給） } */
  constructor(seat, W, act) { this.seat = seat; this.W = W; this.act = act; this.pos = V(); this.yaw = this.pitch = 0; this.shots = 0; this.path = null; this.goal = null; this.eye = V(); this.at = V(); this.ea = V(); this.eb = V(); this.ec = V(); this.reset([0, 0, 0]); }
  /** 進場與重生：[x, z, 朝向的角度] */
  reset([x, z, yaw]) { this.pos.set(x, this.W.nav.height(x, z), z); this.yaw = yaw * Math.PI / 180; this.pitch = 0; this.back(BOT.hp); }
  /** 站起來：被救起來是半條命 */
  back(hp) { this.hp = hp; this.ammo = BOT.mag; this.foe = null; this.path = null; this.look = Math.random() * .15; this.think = Math.random() * .4; this.fireT = this.restT = this.reT = this.help = 0; this.burst = 0; this.wait = this.halt = this.feel = 0; this.crouch = 0; this.speed = 0; this.aiming = false; this.sees = false; this.free(); }
  /** 照玩家交代的做（語音隊友）：post 守住一個點、hunt 主動找敵人、mute 停火、job 去操作或打壞一樣東西（aide.js）。free 回到平常跟著走 */
  free() { this.post = this.job = null; this.hunt = this.mute = this.busy = false; }
  turnTo(o) { this.post = o.post ?? null; this.job = o.job ?? null; this.busy = false; this.hunt = !!o.hunt; this.path = this.goal = null; this.think = 0; }
  /** 挨打。回傳倒了沒有 */
  hurt(n) { this.hp -= n * BOT.tough; this.wait = BOT.wait; if (this.hp > 0) return false; this.hp = 0; this.act.down(); return true; }
  /** foes：敵兵；mates：其他人 [{ id, pos, yaw, dead, out, bot }] */
  step(dt, foes, mates) {
    if (this.wait > 0) this.wait -= dt; else this.hp = Math.min(BOT.hp, this.hp + BOT.regen * dt); this.halt -= dt; this.eye.set(this.pos.x, this.pos.y + 1.62 - .64 * this.crouch, this.pos.z);
    if ((this.look -= dt) <= 0) { this.look = .14 + Math.random() * .05; this.scan(foes); } if ((this.think -= dt) <= 0) { this.think = .35 + Math.random() * .2; this.plan(foes, mates); }
    this.rescue(dt, mates); this.work(dt); this.walk(dt, mates); this.turn(dt); this.shoot(dt);
  }
  /** 看得到的敵人裡挑最近的；正在打的那隻不輕易換 */
  scan(foes) {
    let b = null, bs = BOT.see; const L = []; for (const f of foes) if (!f.dead && !f.dormant) { const d = flat(f.pos, this.pos); if (d < BOT.see) L.push([d - (f === this.foe ? 4 : 0), f]); } L.sort((a, b) => a[0] - b[0]);
    for (const [d, f] of L.slice(0, 5)) if (d < bs && this.W.world.sees(this.eye, f.eye(this.at), .1)) { b = f; bs = d; break; } const J = this.job?.box; if (J && !J.dead && bs > 6 && J.clear(this.eye)) b = J; if (b && b !== this.foe) this.fireT = rnd(...BOT.react); if (b) this.foe = b; else if (this.foe?.dead) this.foe = null; this.sees = !!b;
  }
  /** 要去哪裡：先救人，再打看得到的，沒事就待在真人旁邊 */
  plan(foes, mates) {
    const N = this.W.nav, me = this.pos, up = mates.filter(q => !q.dead && !q.out), near = foes.filter(f => !f.dead && !f.dormant).sort((a, b) => flat(a.pos, me) - flat(b.pos, me))[0], man = up.filter(q => !q.bot).sort((a, b) => flat(a.pos, me) - flat(b.pos, me))[0] ?? up[0]; if (this.hunt && !near) { this.hunt = false; this.goal = null; this.act.done?.('hunt'); } const lead = this.hunt ? { pos: near.pos } : this.post ? { pos: this.post } : man; this.fallen = null; this.lead = lead;
    const D = mates.filter(q => q.dead && !q.out).sort((a, b) => a.bot - b.bot || flat(a.pos, me) - flat(b.pos, me)); for (const q of D) if (!mates.some(o => o.bot && !o.dead && o.helps === q.id)) { this.fallen = q; break; } this.helps = this.fallen?.id ?? 0;
    if (this.fallen) { if (flat(this.fallen.pos, me) > 1.3) this.go(this.fallen.pos.x, this.fallen.pos.z, .8); else this.path = null; return; }
    if (this.job) { if (flat(this.job.at, me) > .35) this.go(this.job.at.x, this.job.at.z, .2); return; }
    if (this.hunt && this.sees && flat(this.foe.pos, me) < 14) this.path = null; if (this.post && !this.sees && flat(this.post, me) > 1.2) { this.go(this.post.x, this.post.z, .3); if (this.path) return; }
    const far = lead ? flat(lead.pos, me) : 0; if (this.sees && far < BOT.leash + 4) { const d = flat(this.foe.pos, me); if (d < 4.5) this.spot(lead?.pos ?? me, 1.5, 6, q => flat(q, this.foe.pos) * 1.5); else if (!this.path && Math.random() < .12) this.spot(me, .8, 2.4, () => Math.random() * 2); return; }
    if (this.post && far < 1.6) return this.arrive(); if (!lead) return; const tight = mates.some(q => !q.dead && flat(q.pos, me) < 1.1);
    if (near && !this.sees && far < BOT.leash && (!this.path || Math.random() < .25)) { this.spot(lead.pos, 1.5, BOT.leash, q => -.8 * flat(q, near.pos) + (this.W.world.sees(this.ec.set(q.x, N.height(q.x, q.z) + 1.5, q.z), near.eye(this.at), .1) ? 6 : 0), mates); return; }   // 知道有敵人卻看不到：找打得到的位置
    if (far > BOT.leash || tight || (!this.path && this.goal && flat(lead.pos, this.goal) > 6) || !this.goal) this.spot(lead.pos, 1.8, 5, q => near ? -.25 * flat(q, near.pos) : 0, mates);
  }
  /** 走到要操作的東西旁邊，面向它按住；期間不開槍 */
  work(dt) { const J = this.job; this.busy = !!J?.use && !this.fallen && flat(J.at, this.pos) < .5; if (!this.busy) { if (J) J.t = 0; return; } this.path = null; if ((J.t += dt) >= J.hold) { this.job = null; this.busy = false; this.act.done?.('job', J); } }
  /** 走到交代的點：講一次 */
  arrive() { if (this.post.ok) return; this.post.ok = true; this.act.done?.('post'); }
  /** 在 c 附近找一個站得住、沒有別人的點，分數最高的走過去 */
  spot(c, r0, r1, score, mates = []) {
    const N = this.W.nav; let b = null, bs = -1e9; for (let i = 0; i < 9; i++) { const a = rnd(0, 6.283), r = rnd(r0, r1), q = { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r }; if (!N.walkable(q.x, q.z) || !N.mains.has(N.area[N.id(q.x, q.z)]) || mates.some(o => flat(o.pos, q) < 1.5)) continue; const s = score(q) - .3 * flat(q, this.pos) + Math.random() - .5 * N.near[N.id(q.x, q.z)] - (this.front(c, q) ? 2 : 0); if (s > bs && this.W.world.sees(this.ea.set(c.x, N.height(c.x, c.z) + 1.2, c.z), this.eb.set(q.x, N.height(q.x, q.z) + 1.2, q.z))) { bs = s; b = q; } }
    if (b) this.go(b.x, b.z, .3); else if (flat(c, this.pos) > BOT.leash) this.go(c.x, c.z, 1.8); else this.goal ??= { x: c.x, z: c.z };
  }
  /** 站在真人正前方會擋住視線；靠牆、門口的格子（nav.near）也少站 */
  front(c, q) { const y = this.lead?.yaw; if (y === undefined || flat(c, this.lead.pos) > .1) return false; const d = flat(q, c) || 1; return (-Math.sin(y) * (q.x - c.x) - Math.cos(y) * (q.z - c.z)) / d > .75; }
  go(x, z, stop) { if (this.halt > 0) return; if (this.path && this.goal && Math.hypot(this.goal.x - x, this.goal.z - z) < .5) return; const P = this.W.nav.path(this.pos.x, this.pos.z, x, z); this.goal = { x, z }; this.stop = stop; this.path = P; this.pi = P ? this.W.nav.first(P, this.pos.x, this.pos.z) : 0; }
  walk(dt, mates) {
    const P = this.path, p = this.pos, N = this.W.nav; let want = 0; if (P) { let left = 0; const last = P[P.length - 1]; left = Math.hypot(last[0] - p.x, last[1] - p.z); if (left < this.stop || this.pi >= P.length) this.path = null; else want = this.pace(left); }
    if (want && this.act.block && (this.feel -= dt) <= 0) { this.feel = .1; const [x, z] = P[this.pi], L = Math.hypot(x - p.x, z - p.z); if (L > .05 && this.act.block(p, (x - p.x) / L, (z - p.z) / L)) { this.path = null; this.halt = .9; want = this.speed = 0; } }   // 門還關著：停下來等
    this.speed += (want - this.speed) * Math.min(1, dt * 9); if (this.path && this.speed > .05) { let go = this.speed * dt; while (go > 0 && this.pi < P.length) { const [x, z] = P[this.pi], dx = x - p.x, dz = z - p.z, L = Math.hypot(dx, dz); if (L <= go) { p.x = x; p.z = z; go -= L; this.pi++; } else { p.x += dx / L * go; p.z += dz / L * go; this.hx = dx / L; this.hz = dz / L; go = 0; } } }
    else for (const q of mates) { const d = flat(q.pos, p); if (q.dead || d > .75) continue; const k = (.75 - d) * dt * 3 / (d || 1), x = p.x + (p.x - q.pos.x || .01) * k, z = p.z + (p.z - q.pos.z) * k; if (N.walkable(x, z)) { p.x = x; p.z = z; } }   // 真人擠過來就讓開
    const y = N.height(p.x, p.z); p.y += (y - p.y) * Math.min(1, dt * 14); const low = this.low() ? 1 : 0; this.crouch += (low - this.crouch) * Math.min(1, dt * 7);
  }
  low() { return this.help > 0 || (this.reT > 0 && !this.path); }
  pace(left) { return this.sees && !this.fallen && !this.job?.use ? BOT.walk : left > 3.5 || this.fallen ? BOT.run : BOT.walk; }
  turn(dt) {
    let yaw = this.yaw, pitch = 0; if (this.busy) yaw = Math.atan2(this.pos.x - this.job.look.x, this.pos.z - this.job.look.z); else if (this.foe && !this.foe.dead && this.sees) { const e = this.foe.eye(this.at), dx = e.x - this.eye.x, dz = e.z - this.eye.z; yaw = Math.atan2(-dx, -dz); pitch = Math.atan2(e.y - .25 - this.eye.y, Math.hypot(dx, dz)); } else if (this.path) yaw = Math.atan2(-this.hx || 0, -this.hz || 0); else if (this.foe && !this.foe.dead) yaw = Math.atan2(this.pos.x - this.foe.pos.x, this.pos.z - this.foe.pos.z);
    const d = wrap(yaw - this.yaw), m = 7 * dt; this.off = Math.abs(d); this.yaw = wrap(this.yaw + clamp(d, -m, m)); this.pitch += clamp(pitch - this.pitch, -4 * dt, 4 * dt);
  }
  shoot(dt) {
    if (this.reT > 0) { this.aiming = false; if ((this.reT -= dt) <= 0) this.ammo = BOT.mag; return; } if (this.ammo <= 0 || (!this.sees && this.ammo < BOT.mag * .4)) { this.reT = BOT.reload; this.burst = 0; this.act.play('reload'); return; }
    this.aiming = this.sees && this.help <= 0 && !this.mute && !this.busy; if (this.restT > 0) this.restT -= dt; if (!this.aiming || this.off > .22 || this.foe.dead) return; if ((this.fireT -= dt) > 0 || this.restT > 0) return; if (this.burst <= 0) this.burst = Math.round(rnd(...BOT.burst));
    this.fireT = 60 / BOT.rpm; this.shots++; this.ammo--; if (--this.burst <= 0) this.restT = rnd(...BOT.rest); const f = this.foe, d = flat(f.pos, this.pos); if (Math.random() > (f.still ?? BOT.acc - Math.max(0, d - 5) * BOT.far) * (this.speed > 3 ? .6 : 1)) return;
    const v = f.eye(this.at).sub(this.eye).normalize(), head = Math.random() < BOT.head; this.act.hit(f, head ? BOT.dmg * 3 : BOT.dmg, head ? 'head' : 'torso', v);
  }
  /** 蹲在倒地的人旁邊，時間到就救起來；期間不開槍 */
  rescue(dt) { const q = this.fallen; if (!q || !q.dead || q.out || flat(q.pos, this.pos) > 1.7) { this.help = 0; return; } this.path = null; if ((this.help += dt) >= COOP.revive * 1.25) { this.help = 0; this.fallen = null; this.act.revive(q.id); } }
  /** 跟真人回報的同一種狀態陣列（proto.js 的 P） */
  row() { const r = v => Math.round(v * 1000) / 1000; return [r(this.pos.x), r(this.pos.y), r(this.pos.z), r(this.yaw), r(this.pitch), r(this.crouch), F.GROUND | (this.speed > 3.4 ? F.RUN : 0) | (this.aiming ? F.ADS : 0) | (this.reT > 0 ? F.RELOAD : 0), this.shots, Math.ceil(this.hp)]; }
}
