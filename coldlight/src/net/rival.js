// 對戰的電腦對手：各自為戰，跟真人搶分。走路和姿勢沿用 bot.js，這裡是找人和開槍。在伺服器跑（server/duel.mjs）。
// 只知道自己看到的、聽到的：背後的人看不到，躲起來的人只記得最後在哪裡。太久沒遇到人，才會得到一次大概的方向（不然人少的時候兩邊一直碰不到）。
// 步槍（手術教室）：到處走、聽到槍聲過去、邊打邊換位置。狙擊（月下屋頂）：蹲著換位置 → 站起來找人 → 瞄準開槍 → 蹲回去拉栓。
import * as THREE from 'three';
import { Bot } from './bot.js';
import { F } from './proto.js';
const V = () => new THREE.Vector3(), rnd = (a, b) => a + Math.random() * (b - a), clamp = THREE.MathUtils.clamp, wrap = a => a - 6.283185 * Math.round(a / 6.283185), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), to = (a, b) => Math.atan2(a.x - b.x, a.z - b.z);
/** acc 命中率、head 命中裡有幾成是頭、react 看到人到開槍（秒）、turn 轉身多快（弧度／秒）；burst 一次幾發、rest 中間停多久（秒） */
export const SKILL = {
  rifle: { easy: { acc: .22, head: .03, react: [.8, 1.3], turn: 4, burst: [2, 4], rest: [.9, 1.5] }, normal: { acc: .34, head: .06, react: [.45, .85], turn: 6, burst: [3, 5], rest: [.6, 1.1] }, hard: { acc: .48, head: .1, react: [.25, .5], turn: 8, burst: [4, 7], rest: [.35, .7] } },
  snipe: { easy: { acc: .24, head: .05, react: [1.6, 2.5], turn: 2.2 }, normal: { acc: .44, head: .14, react: [1, 1.7], turn: 3.2 }, hard: { acc: .56, head: .28, react: [.7, 1.2], turn: 4.5 } },
};
const GUN = { rifle: { mag: 30, gap: 60 / 640, reload: 2.3, far: .012 }, snipe: { mag: 5, gap: 1.35, reload: 2.8, far: 0 } }, CONE = 1.15, CLUB = 1.9;

export class Rival extends Bot {
  /** W 另外要給 watch：[[x, z]…]，圖上大家會出現的地方；snipe 是狙擊規則。act.hit(對手, 部位, 方向, 近戰) */
  constructor(seat, W, act, snipe) { super(seat, W, act); this.snipe = snipe; this.G = GUN[snipe ? 'snipe' : 'rifle']; this.gaze = V(); }
  set level(d) { this.K = SKILL[this.snipe ? 'snipe' : 'rifle'][d] ?? SKILL[this.snipe ? 'snipe' : 'rifle'].normal; }
  back(hp) { super.back(hp); this.K ??= SKILL.rifle.normal; this.ammo = this.G?.mag ?? 30; this.now = 0; this.known = null; this.lost = 9; this.st = 'hide'; this.till = rnd(.2, 1.4); this.quiet = 0; this.club = 0; this.gazeT = 0; this.kick = [0, 0, 0]; this.tries = 0; this.crouch = this.snipe ? 1 : 0; }
  /** 中彈：狙擊馬上蹲下換位置，步槍轉向打我的人 */
  hurt(n, by, part, fire) {
    this.hp -= n; this.wait = 4.2; if (this.hp <= 0) { this.hp = 0; this.act.down(by?.id ?? 0, part); return; }
    if (fire) this.flee(fire); else if (by) { this.known = { x: by.pos.x, z: by.pos.z, id: by.id, at: this.now }; if (this.snipe) this.shift(); }
  }
  /** 站在火裡、被炸：先跑開 */
  flee(p) { if (this.path && this.scare > this.now) return; this.scare = this.now + 1.2; this.path = null; this.spot(this.pos, 2.5, 7, q => flat(q, p) * 2); if (this.snipe) this.st = 'move'; }
  /** 聽到槍聲：知道大概的方向，不是準確位置 */
  hear(f) { if (this.sees || f === this.foe) return; const d = flat(f.pos, this.pos), e = d * .12; this.known = { x: f.pos.x + rnd(-e, e), z: f.pos.z + rnd(-e, e), id: f.id, at: this.now }; }
  step(dt, foes, all) { this.now += dt; this.club -= dt; this.quiet += dt; this.lost = this.sees ? 0 : this.lost + dt; if (this.kick[2] > 0) this.kick[2] -= dt; if (this.quiet > 12 && !this.sees) { this.quiet = 4; const L = foes.filter(f => !f.dead && !f.dormant); if (L.length) this.hear(L[Math.random() * L.length | 0]); } super.step(dt, foes, all); }
  scan(foes) {
    let b = null, bs = 1e9; for (const f of foes) { if (f.dead || f.dormant) continue; const d = flat(f.pos, this.pos), old = f === this.foe && this.lost < 1.5; if (!old && d > 4 && Math.abs(wrap(to(this.pos, f.pos) - this.yaw)) > (this.snipe ? .9 : CONE)) continue; const s = d - (old ? 8 : 0); if (s < bs && this.W.world.sees(this.eye, f.eye(this.at), .1)) { b = f; bs = s; } }
    if (b) { if (b !== this.foe) { this.fireT = rnd(...this.K.react); this.tries = 0; } else if (!this.sees && this.lost > .7) this.fireT = Math.max(this.fireT, rnd(...this.K.react) * .7); this.foe = b; this.known = { x: b.pos.x, z: b.pos.z, id: b.id, at: this.now }; this.quiet = 0; } else if (this.foe && (this.foe.dead || this.foe.dormant || this.lost > 4)) { if (this.foe.dead) this.known = null; this.foe = null; } this.sees = !!b;
  }
  plan() {
    if (this.snipe) return this.perch(); const me = this.pos, k = this.known;
    if (this.sees) { if (!this.path && Math.random() < .55) this.spot(me, 1, 3.5, q => this.W.world.sees(this.ec.set(q.x, this.W.nav.height(q.x, q.z) + 1.5, q.z), this.foe.eye(this.at), .1) ? 2 : 0); return; }
    if (k && this.now - k.at < 9) { if (flat(k, me) > 2) return this.go(...this.on(k), 1.2); this.known = null; } if (this.path) return; const L = this.W.watch.filter(q => Math.hypot(q[0] - me.x, q[1] - me.z) > 6), q = L[Math.random() * L.length | 0]; if (q) this.go(q[0], q[1], .6);
  }
  /** 走得到的最近一格 */
  on(k) { const N = this.W.nav; if (N.walkable(k.x, k.z)) return [k.x, k.z]; const i = N.nearest(k.x, k.z, 4); return i < 0 ? [this.pos.x, this.pos.z] : [N.cx(i % N.w), N.cz(i / N.w | 0)]; }
  // ------------------------------------------------------------ 狙擊
  perch() {
    if (this.st === 'move') { if (!this.path) { this.st = 'hide'; this.till = this.now + rnd(.1, .5); } }
    else if (this.st === 'hide') { if (this.now > this.till && this.reT <= 0 && this.restT <= 0) { this.st = 'peek'; this.till = this.now + rnd(4, 7); this.gazeT = 0; } }
    else if (!this.sees && this.now > this.till) this.shift();
  }
  /** 蹲下，換到附近另一個看得到對面、蹲著又有遮蔽的位置。太久沒遇到人就走遠一點 */
  shift() {
    const N = this.W.nav, W = this.W.world, me = this.pos, R = this.quiet > 9 ? 13 : 7, k = this.known && this.now - this.known.at < 15 ? [[this.known.x, this.known.z]] : null, far = k ?? this.W.watch; let b = null, bs = -1e9;
    for (let i = 0; i < 14; i++) { const a = rnd(0, 6.283), r = rnd(2, R), x = me.x + Math.cos(a) * r, z = me.z + Math.sin(a) * r; if (!N.walkable(x, z) || !N.mains.has(N.area[N.id(x, z)])) continue; const y = N.height(x, z); let see = 0, bare = 0; for (const [u, v] of far) { this.eb.set(u, N.height(u, v) + 1.5, v); if (Math.hypot(u - x, v - z) < 10) continue; if (W.sees(this.ea.set(x, y + 1.62, z), this.eb, .1)) see++; if (W.sees(this.ea.set(x, y + .98, z), this.eb, .1)) bare++; } const s = (see * 3 - bare * 2) / far.length + Math.random() * .8; if (s > bs) { bs = s; b = [x, z]; } }
    this.path = null; this.st = 'move'; if (b) this.go(b[0], b[1], .2);
  }
  /** 探頭時看哪裡：剛剛看到或聽到人的地方，不然就輪流看對面大家會出現的位置 */
  glance(dt) {
    if ((this.gazeT -= dt) > 0) return; this.gazeT = rnd(.7, 1.2); const N = this.W.nav, k = this.known; if (k && this.now - k.at < 12 && Math.random() < .7) { this.gaze.set(k.x, N.height(k.x, k.z) + 1.4, k.z); return; }
    const L = this.W.watch.filter(([x, z]) => Math.hypot(x - this.pos.x, z - this.pos.z) > 10 && this.W.world.sees(this.eye, this.eb.set(x, N.height(x, z) + 1.5, z), .1)), q = L[Math.random() * L.length | 0]; if (q) this.gaze.set(q[0], N.height(...q) + 1.4, q[1]);
  }
  // ------------------------------------------------------------ 姿勢、轉身、開槍
  low() { return this.snipe ? this.st !== 'peek' && !(this.scare > this.now) : super.low(); }
  pace(left) { return this.snipe ? this.scare > this.now ? 4.4 : 2.1 : this.sees ? 2.8 : left > 2 ? 4.4 : 2.6; }
  turn(dt) {
    let yaw = this.yaw, pitch = 0; const look = p => { const dx = p.x - this.eye.x, dz = p.z - this.eye.z; yaw = Math.atan2(-dx, -dz); pitch = Math.atan2(p.y - this.eye.y, Math.hypot(dx, dz)); };
    if (this.sees && !this.foe.dead) { look(this.foe.eye(this.at)); if (!this.snipe) pitch -= .02; } else if (this.snipe && this.st === 'peek') { this.glance(dt); look(this.gaze); } else if (this.path) yaw = Math.atan2(-this.hx || 0, -this.hz || 0); else if (this.known) yaw = to(this.pos, this.known);
    const d = wrap(yaw - this.yaw), m = this.K.turn * dt; this.off = Math.abs(d); this.yaw = wrap(this.yaw + clamp(d, -m, m)); this.pitch += clamp(pitch - this.pitch, -3 * dt, 3 * dt);
  }
  shoot(dt) {
    const K = this.K, G = this.G, f = this.foe; if (this.restT > 0) this.restT -= dt; if (this.reT > 0) { this.aiming = false; if ((this.reT -= dt) <= 0) this.ammo = G.mag; return; } if (this.ammo <= 0 || (!this.sees && this.lost > 3 && this.ammo < G.mag * .4)) { this.reT = G.reload; this.burst = 0; this.act.play('reload'); return; }
    this.aiming = this.snipe ? this.st === 'peek' && this.crouch < .4 : this.sees; if (!this.sees || f.dead) return; const d = flat(f.pos, this.pos), v = f.eye(this.at).sub(this.eye).normalize();
    if (d < CLUB && Math.abs(f.pos.y - this.pos.y) < 1) { if (this.club <= 0 && this.off < .5) { this.club = rnd(1.1, 1.7); this.act.play('melee'); if (Math.random() < .75) this.act.hit(f, 'torso', v, true); } return; }
    if (!this.aiming || this.off > (this.snipe ? .03 : .2)) return; if ((this.fireT -= dt) > 0 || this.restT > 0) return; if (!this.W.world.sees(this.eye, f.eye(this.at), .1)) return;
    this.shots++; this.ammo--; if (this.snipe) this.restT = G.gap; else { if (this.burst <= 0) this.burst = Math.round(rnd(...K.burst)); this.fireT = G.gap; if (--this.burst <= 0) this.restT = rnd(...K.rest); }
    const p = (K.acc + Math.min(.2, this.tries * .08) * +this.snipe - Math.max(0, d - 5) * G.far) * (1 - Math.min(.55, f.speed * .11)) * (this.speed > 3 ? .6 : 1); this.tries++;
    if (Math.random() < p) this.act.hit(f, Math.random() < K.head ? 'head' : 'torso', v, false); else { const e = .5 + Math.random() * .9; this.kick = [(Math.random() < .5 ? -1 : 1) * e / Math.max(4, d), rnd(-.2, .6) / Math.max(4, d), .18]; }   // 沒打中：彈道從旁邊過去，不要看起來穿過身體
    if (this.snipe) { if (Math.random() < .5) this.shift(); else { this.st = 'hide'; this.till = this.now + rnd(1.3, 1.9); } }
  }
  row() { const r = super.row(); if (this.kick[2] > 0) { r[3] += this.kick[0]; r[4] += this.kick[1]; } if (this.snipe && this.crouch > .4) r[6] &= ~F.ADS; return r; }
}
