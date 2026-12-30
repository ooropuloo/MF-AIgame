// 任務合作的電腦隊友：在房主的裝置上跑，腦袋跟守點同一份（bot.js）。伺服器那邊它有座位，所以畫面、敵兵瞄準、倒地救援都照真人隊友的路走，
// 這裡只負責三件事：每格想一次、把狀態附在房主的回報後面、跟丟了帶回來。任務腳本的觸發不看它（lead.js 的 party），不會搶先開戰。
import * as THREE from 'three';
import { F } from './proto.js';
import { Bot, BOT } from './bot.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** 交代的地方離玩家最遠幾公尺 */
const FAR = 34;

export class Aide {
  constructor(m, id) {
    this.m = m; this.id = id; this.dead = this.out = false; this.guard = 1.5; this.lost = 0; this.ask = this.jam = 0; this.foes = []; const g = m.g;
    this.ai = new Bot(null, { get nav() { return g.nav; }, get world() { return g.world; } }, {
      hit: (f, d, part, v) => f.still ? f.hurt(BOT.dmg, v) : m.on({ k: 'hit', by: id, f: f.nid, d, part, v: v.toArray(), i: 78, b: 0 }), down: () => { this.dead = true; m.net.mate?.tell(this, '你中彈倒地了，叫玩家來救你'); this.ask = 0; this.send({ k: 'down', by: 0, part: 'torso' }); }, revive: who => this.send({ k: 'rev', id: who }), done: (k, J) => k === 'job' ? this.did(J) : m.net.mate?.tell(this, k === 'post' ? '你走到玩家交代的位置，守住了' : '附近的敵人清完了，你回到玩家身邊'), play: a => this.send({ k: 'act', a }),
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
  /** 任務現在可以操作的東西（開關、門、電梯；不含救人和文件），離目標標記近的排前面 */
  get uses() { const c = this.m.mark ?? this.m.g.player.pos; return [...this.m.points.values()].filter(u => !u.done).sort((a, b) => flat(a.p, c) - flat(b.p, c)); }
  /** 任務要打壞的東西，名稱寫在關卡的 aims */
  get boxes() { const g = this.m.g, c = this.m.mark ?? g.player.pos; return Object.keys(g.def.aims ?? {}).filter(n => g.mission?.hits.has(n) && g.level.gates.has(n)).map(n => ({ name: n, label: g.def.aims[n], p: g.gateAt(g.level.gates.get(n)) })).sort((a, b) => flat(a.p, c) - flat(b.p, c)); }
  /** 從 from 開槍打不打得到那個東西 */
  clear(n, p, from) { const d = V().subVectors(p, from), L = d.length(); return L < 30 && this.m.g.world.bullet(from, d.multiplyScalar(1 / L), L + 1).hit?.mesh?.userData.gate === n; }
  /** 在 p 附近找站得住、走得到、ok 也同意的點；近的先挑 */
  stand(p, r0, r1, ok) {
    const N = this.m.g.nav, A = this.ai.pos, L = []; for (let r = r0; r <= r1; r += r1 > 3 ? 1.5 : .3) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (N.walkable(x, z)) L.push({ x, z, d: r1 > 3 ? flat({ x, z }, A) : r }); }
    for (const q of L.sort((a, b) => a.d - b.d)) if (ok(q, N.height(q.x, q.z)) && N.path(A.x, A.z, q.x, q.z)) return q; return null;
  }
  use() {
    const m = this.m, L = this.uses, far = u => flat(u.p, m.g.player.pos) > FAR; if (!L.length) return { ok: false, reason: '現在沒有可以操作的東西，要先完成目前的目標', 目標: m.g.hud.el.obt.textContent }; const free = L.filter(u => ![...m.aides.values()].some(a => a !== this && !a.dead && a.ai.job?.use === u)); if (!free.length) return { ok: false, reason: '已經有隊友去弄了' };
    if (far(free[0])) return { ok: false, reason: '離玩家太遠，要一起走' }; const u = free[0], at = this.stand(u.p, .4, u.r, (q, y) => Math.abs(y + 1.6 - u.p.y) < 1.6); if (!at) return { ok: false, reason: '那裡走不過去' }; this.ai.turnTo({ job: { use: u, at, look: u.p, hold: Math.max(.6, u.hold || 0), t: 0 } }); return { ok: true, now: `過去${u.label}` };
  }
  /** 打得到 b 的位置。走到定點會差個三十公分，所以偏一點也要看得到；bad 是試過卻看不到的地方 */
  nest(b, bad) {
    const A = this.ai.pos, see = (x, y, z) => this.clear(b.name, b.p, V(x, y, z)), good = (q, y) => bad.every(o => flat(o, q) > .8) && [[0, 0], [.35, 0], [-.35, 0], [0, .35], [0, -.35]].every(([i, k]) => see(q.x + i, y + 1.62, q.z + k));
    if (good(A, A.y)) return { x: A.x, z: A.z }; return this.stand(b.p, 3, 13.5, (q, y) => good(q, y) && see(q.x, y + .98, q.z)) ?? this.stand(b.p, 3, 13.5, good);
  }
  shoot() {
    const m = this.m, b = this.boxes[0], A = this.ai; if (!b) return { ok: false, reason: '現在沒有任務要打壞的東西', 目標: m.g.hud.el.obt.textContent }; if (flat(b.p, m.g.player.pos) > FAR) return { ok: false, reason: '離玩家太遠，要一起走' };
    const at = this.nest(b, []); if (!at) return { ok: false, reason: '找不到打得到的位置' };
    const g = m.g, box = { name: b.name, still: .9, pos: b.p, eye: v => (v ?? V()).set(b.p.x, b.p.y + .25, b.p.z), clear: e => this.clear(b.name, b.p, e), dormant: false, get dead() { return !g.mission?.hits.has(b.name); }, hurt: (d, v) => { g.mission?.hits.get(b.name)?.(d, b.p, v); } };   // 瞄的時候會往下壓 .25
    A.mute = false; A.turnTo({ job: { box, b, at, bad: [], label: b.label, t: 0 } }); return { ok: true, now: `去打${b.label}`, 還有幾個: this.boxes.length };
  }
  /** 按完了：跟玩家自己按的一樣算 */
  did(J) { const u = J.use, m = this.m; if (!this.uses.includes(u)) return; u.done = true; u.on?.(); if (!u.keep) u.off(); m.net.mate?.tell(this, `你完成了：${u.label}`); }
  /** 差事中途沒得做了：別人先弄好，或東西打壞了 */
  check() { const J = this.ai.job; if (!J) return; if (J.use) { J.use.k = Math.max(J.use.k, J.t / J.hold); if (J.use.done || !this.uses.includes(J.use)) { this.ai.turnTo({}); this.m.net.mate?.tell(this, '已經有人先弄好了，你回到玩家身邊'); } } else if (J.box.dead) { this.ai.turnTo({}); const n = this.boxes.length; this.m.net.mate?.tell(this, `${J.label}打壞了，${n ? `還剩 ${n} 個` : '全部清掉了'}`); } else this.shift(J); }
  /** 站到定點還是看不到箱子：換一個位置，都不行就說 */
  shift(J) { const A = this.ai, now = this.m.g.time; if (A.sees || flat(J.at, A.pos) > .4) { J.since = now; return; } if (now - (J.since ??= now) < 1.2) return; J.since = now; J.bad.push({ x: A.pos.x, z: A.pos.z }); const at = J.bad.length < 5 && this.nest(J.b, J.bad); if (at) { J.at = at; A.path = null; return; } A.turnTo({}); this.m.net.mate?.tell(this, `找不到打得到${J.label}的位置`); }
  lamp(on) { const m = this.m; if (m.lamps.has(this.id) !== on) { m.show('lamp', [this.id, on], true); m.g.mission.play('lamp', [this.id, on]); } return { ok: true, now: on ? '手電筒開著' : '手電筒關了' }; }
  /** 語音下的命令（mate.js）。做不到就說原因，讓他照實回報 */
  order({ action: k, place, meters }) {
    const A = this.ai, g = this.m.g, p = g.player, N = g.nav; if (k === 'follow') { A.turnTo({}); return { ok: true, now: this.doing }; } if (k === 'hold') { A.turnTo({ post: { x: A.pos.x, z: A.pos.z, ok: true } }); return { ok: true, now: this.doing }; }
    if (k === 'cease_fire' || k === 'open_fire') { A.mute = k === 'cease_fire'; return { ok: true, now: this.doing }; } if (k === 'reload') { if (A.reT <= 0 && A.ammo < 30) A.ammo = 0; return { ok: true }; }
    if (k === 'use') return this.use(); if (k === 'shoot') return this.shoot(); if (k === 'light_on' || k === 'light_off') return this.lamp(k === 'light_on');
    if (k === 'attack') { if (!this.foes.length && this.boxes.length) return this.shoot(); if (!this.foes.length) return { ok: false, reason: '附近沒有醒著的敵人' }; A.mute = false; A.turnTo({ hunt: true }); return { ok: true, now: this.doing }; } if (k !== 'go') return { ok: false, reason: '沒有這個動作' };
    let x, z; const w = { front: 0, left: 1, back: 2, right: 3 }[place]; if (w !== undefined) { const a = p.yaw + w * Math.PI / 2, d = Math.min(20, Math.max(1, +meters || 6)); x = p.pos.x - Math.sin(a) * d; z = p.pos.z - Math.cos(a) * d; } else if (place === 'goal') { const q = this.m.mark; if (!q) return { ok: false, reason: '現在沒有標出目標' }; x = q.x; z = q.z; }
    else if (place === 'aim') { const c = Math.cos(p.pitch), d = V(-Math.sin(p.yaw) * c, Math.sin(p.pitch), -Math.cos(p.yaw) * c), t = Math.min(35, (g.world.cast(p.cam, d, 35)?.dist ?? 35) - .5); x = p.cam.x + d.x * t; z = p.cam.z + d.z * t; } else { x = p.pos.x; z = p.pos.z; }
    const took = [...this.m.aides.values()].filter(a => a !== this && !a.dead && a.ai.post).map(a => a.ai.post), at = (x, z) => { const i = N.nearest(x, z, 24); return i < 0 ? null : N.pos(i, V()); }; let q = at(x, z);
    for (let k = 0; q && k < 24 && took.some(o => flat(o, q) < 1); k++) { const a = k * Math.PI / 4, d = 1.4 + Math.floor(k / 8) * .8, t = at(x + Math.cos(a) * d, z + Math.sin(a) * d); if (t && Math.abs(t.y - q.y) < .6 && !took.some(o => flat(o, t) < 1) && N.path(A.pos.x, A.pos.z, t.x, t.z)) q = t; }   // 別的隊友已經佔住的點，往旁邊站
    const way = q && N.path(A.pos.x, A.pos.z, q.x, q.z); if (!way) return { ok: false, reason: '那裡走不過去' }; if (flat(q, p.pos) > FAR) return { ok: false, reason: '離玩家太遠，要一起走' }; A.turnTo({ post: { x: q.x, z: q.z } }); return { ok: true, now: '走過去', 公尺: Math.round(way.length_) };
  }
  get doing() { const A = this.ai; return (A.job ? A.job.use ? `${A.busy ? '正在' : '正要去'}${A.job.use.label}` : `在打${A.job.label}` : A.hunt ? '主動進攻' : A.post ? A.post.ok ? '守在原地' : '正要走過去' : '跟著玩家') + (A.mute ? '，停火中' : ''); }
  /** 玩家的畫面裡看得到它嗎 */
  shown() { const g = this.m.g, p = g.player, A = this.ai, dx = A.pos.x - p.pos.x, dz = A.pos.z - p.pos.z, L = Math.hypot(dx, dz) || 1; return (-Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz) / L > .35 && g.world.sees(p.cam, V(A.pos.x, A.pos.y + 1.2, A.pos.z)); }
  step(dt) {
    const m = this.m, g = m.g, p = g.player, A = this.ai; if (m.fin) return; this.guard -= dt;
    if (this.dead) { const q = m.dir.byId.get(this.id); if (q && !(q.flags & F.DOWN) && (this.ask += dt) > 1.5) { this.ask = 0; this.send({ k: 'down', by: 0, part: 'torso' }); } return; }   // 斷線時沒送到的補送
    this.check(); if ((A.hunt || (A.job && !A.busy) || (A.post && !A.post.ok)) && (!A.sees || A.job?.use) && A.speed < .3 && !A.fallen) { if ((this.jam += dt) > 6) { this.jam = 0; A.turnTo({}); m.net.mate?.tell(this, '路被擋住，你過不去，先回到玩家身邊'); } } else this.jam = 0;
    if ((A.post || A.hunt || A.job) && !p.dead && (flat(A.pos, p.pos) > FAR + 6 || g.nav.area[g.nav.nearest(A.pos.x, A.pos.z)] !== g.nav.area[g.nav.nearest(p.pos.x, p.pos.z)])) { A.turnTo({}); m.net.mate?.tell(this, '玩家走遠了，你跟上去'); }   // 玩家搭電梯或走遠：不再守，跟上
    A.step(dt, this.foes = m.dir.list.filter(f => f.awake && !f.dormant && !f.dead && (f.kind !== 'sniper' || flat(f.pos, A.pos) < 12)), [{ id: m.me, pos: p.pos, yaw: p.yaw, dead: p.dead, out: !!m.fell?.out, bot: false }, ...m.dir.mates.map(q => { const a = m.aides.get(q.id)?.ai; return { id: q.id, pos: a?.pos ?? q.pos, dead: q.dead, out: !!(q.flags & F.OUT), bot: !!a, helps: a?.helps }; }).filter(q => q.id !== this.id)]);
    const d = flat(A.pos, p.pos); if (p.dead || A.post || A.hunt || A.job || d < 4 || (d < 13 && !(A.halt > 0))) this.lost = Math.max(0, this.lost - dt * .5); else if ((this.lost += dt) > (d > 25 ? 1 : 6) && !this.shown()) this.bring();
  }
  hurt(n) { if (!this.dead && this.guard <= 0) this.ai.hurt(n); }
  hear(e) { if (e.k === 'up') { this.dead = this.out = false; this.guard = 1.5; this.ai.back(e.hp); } else if (e.k === 'spawn') { this.dead = this.out = false; this.guard = 1.5; this.place(); } else if (e.k === 'out') this.out = true; }
  row() { return [this.id, ...this.ai.row()]; }
}
