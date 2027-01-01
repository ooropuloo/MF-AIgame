// 一場多人比賽在這支裝置上的流程：收伺服器的事件、演出別人、回報自己、倒地與救援、重生、補給。
import * as THREE from 'three';
import { Director } from '../game/ai.js';
import { ARMS, CARBINE, SNIPER } from '../game/combat.js';
import { Ghost, Company, volley } from './bodies.js';
import { MatchHud } from './hud.js';
import { CSS, F, P, HZ, COOP, DUEL, TANK, ROCKET } from './proto.js';
import { LINES, HQ } from './lines.js';
import { DO } from './do.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), r3 = v => Math.round(v * 1000) / 1000, wrap = a => a - 6.283185 * Math.round(a / 6.283185);

/** 接手敵兵指揮的位置：清單裡是替身，自己不思考。 */
export class NetDir extends Company(Director) {
  constructor(g, m) { super(g, g.solo.kit); this.m = m; this.diff = g.solo.diff; this.byNid = new Map(); this.gone = new Set(); if (g.input.device === 'touch') this.maxBodies = 4; }
  get bodies() { return this.solo || this.m.duel && !this.m.split ? this.list : [...this.list, ...this.mates.filter(q => !this.list.includes(q))]; }
  alert() {} noise() {} seen() {} warm() {} blast() {}
  snap(n, ps, fs) {
    this.company(n, ps); let tank = null;
    for (const r of fs) { if (r[1] === TANK) { tank = r; continue; } const id = r[0]; if (this.gone.has(id)) continue; let f = this.byNid.get(id); if (!f) { this.byNid.set(id, f = new Ghost(this, r)); this.list.push(f); } f.seen = n; f.read(n, r); } this.g.boss?.read(n, tank);
    for (const [id, f] of this.byNid) if (!f.dead && n - f.seen > 1500) { this.byNid.delete(id); this.list.splice(this.list.indexOf(f), 1); f.dispose(); }
  }
  update(dt) { this.time += dt; for (const f of this.bodies) f.update(dt); this.render(); }
  clear() { super.clear(); this.byNid.clear(); this.gone.clear(); }
}

export class Match {
  constructor(g, net, m) {
    this.g = g; this.net = net; this.me = net.me; this.mode = m.mode; this.duel = m.mode === 'duel'; this.split = this.duel && !!net.room?.teams; this.q = []; this.sent = 0; this.nades = 0; this.part = 'torso'; this.guard = 0; this.fell = null; this.helps = new Map(); this.mine = null; this.wave = null; this.board = null; this.said = new Set(); this.live = true; this.t0 = performance.now(); this.begin(m);
    g.solo = g.dir; g.dir.clear(); this.dir = g.dir = this.director(); g.stats = g.newStats(); g.time = 0; g.taken = new Set(); this.refit(true); g.fx.clearDecals(); this.hud = new MatchHud(this); g.enter(this.place(m)); if (this.mode !== 'team') for (const [n, o] of Object.entries(g.def.open || {})) g.openGate(n, { ...o, sec: .01 }); g.hud.chapter(net.modeName, g.def.title); for (const n of m.burnt || []) g.topple(n, 1, 0);
    this.stock = (g.def.supply || []).map(([type, x, z]) => ({ type, x, z, it: null, t: 0 })); if (m.e) this.on(m.e); if (this.mode === 'coop') this.tell(LINES['start_' + g.def.id] ? 'start_' + g.def.id : 'start');
  }
  // ------------------------------------------------------------ 每種玩法不同的地方（任務合作在 team.js）
  begin() {}
  /** 建好、開始收訊息之後 */
  start() {}
  director() { return new NetDir(this.g, this); }
  place(m) { return m.at; }
  /** 裝備：進場是整套，重生也是 */
  refit() { const g = this.g; g.combat.reset(g.def.rule === 'snipe' ? SNIPER : CARBINE); g.player.mod = { speed: 1, regen: 1, dmg: 1 }; }
  /** 附在位置回報後面的東西 */
  tail() { return []; }
  /** 對戰分兩隊：哪一隊、是不是隊友（自己不算）、用第幾個顏色（分隊時照隊伍，不然照座位） */
  side(id) { return this.net.room?.list.find(p => p.id === id)?.side ?? 0; }
  ally(id) { return this.split && id !== this.me && this.side(id) === this.side(this.me); }
  hue(id) { return this.split ? this.side(id) + 1 : id; }
  css(id) { return CSS[this.hue(id) - 1]; }
  name(id) { return this.net.room?.list.find(p => p.id === id)?.name || `${id} 號`; }
  send(e) { this.net.link.raw({ t: 'e', e }); }
  /** 指揮部的台詞，一場只講一次 */
  tell(k) { if (this.said.has(k)) return; this.said.add(k); this.g.hud.say(HQ, LINES[k], 2.8); }
  // ------------------------------------------------------------ 每格
  tick(dt, real) {
    if (!this.live) return; const g = this.g, p = g.player, L = this.net.link, T = this.dir.T = L.now - L.delay; while (this.q.length && this.q[0].n <= T) { const { n, e } = this.q.shift(); for (const x of e) this.on(x, T - n > 700); }
    this.guard = Math.max(0, this.guard - dt); if (this.fell) { this.fell.t = Math.max(0, this.fell.t - real); if (p.dead && this.mine && !(this.mine[P.flags] & F.DOWN) && (this.fell.ask = (this.fell.ask ?? 0) + real) > 1.2) { this.fell.ask = 0; this.send({ k: 'down', by: 0, part: 'torso' }); } }
    if ((this.sent += real) >= 1 / HZ) { this.sent %= 1 / HZ; this.report(); }
    for (const s of this.stock) { if (s.it && !g.items.list.includes(s.it)) { s.it = null; s.t = s.type === 'nade' ? 40 : 24; } else if (!s.it && (s.t -= dt) <= 0) s.it = g.items.add({ type: s.type, x: s.x, z: s.z }); }
    if (!this.duel) this.rescue(); this.hud.update(real);
  }
  report() {
    const g = this.g, p = g.player, c = g.combat; let f = 0; if (p.ground) f |= F.GROUND; if (p.running) f |= F.RUN; if (p.ads > .5) f |= F.ADS; if (c.reloading) f |= F.RELOAD; if (this.net.voice?.talking) f |= F.TALK; f |= ARMS.indexOf(c.hand) << 8;
    if (c.reloading && !this.wasRl) this.send({ k: 'act', a: 'reload' }); this.wasRl = c.reloading; const a = g.vm.act?.name; if (a !== this.wasAct) { if (a === 'melee' || a === 'throw' || a === 'cast') this.send({ k: 'act', a: a === 'cast' ? 'throw' : a }); this.wasAct = a; }
    this.net.link.raw(['s', r3(p.pos.x), r3(p.pos.y), r3(p.pos.z), r3(wrap(p.yaw)), r3(p.pitch), r3(p.crouch), f, c.shots, Math.ceil(p.hp), ...this.tail()]);
  }
  /** 倒地的隊友身上放一個「救起」的互動點 */
  rescue() {
    const g = this.g; for (const q of this.dir.mates) { const can = q.dead && !(q.flags & F.OUT), u = this.helps.get(q.id); if (can && !u) { const h = q.lies(V()); const n = g.items.addUse({ at: [h.x, h.y, h.z], r: COOP.reach, hold: COOP.revive, keep: true, near: true, label: `救起${q.name}`, on: () => { n.k = 0; this.send({ k: 'rev', id: q.id }); } }); this.helps.set(q.id, n); } else if (!can && u) { u.off(); this.helps.delete(q.id); } else if (u) q.lies(u.p); }
  }
  // ------------------------------------------------------------ 自己倒下、起來
  down(kind, by = 0) {
    const g = this.g, p = g.player; g.stats.deaths++; this.send({ k: 'down', by, part: kind === 'bullet' ? this.part : 'torso' }); this.fell = { t: this.duel ? DUEL.back : COOP.bleed, by, out: false }; p.peek = true; p.tilt = 18; g.input.down.clear(); g.fx.torch = false; g.audio.play('st_dead', { gain: .8 }); g.audio.setMuffle(.45); g.hud.prompt(null); this.hud.fallen(true);
  }
  up(hp) { const g = this.g, p = g.player; p.dead = false; p.hp = hp; p.regenWait = 2.5; p.crouching = true; g.vm.stop(); g.vm.play('draw'); this.fell = null; this.free(); g.audio.setMuffle(0); this.hud.fallen(false); }
  /** 重生：對戰每次、合作在下一波開始前 */
  spawn(at) { const g = this.g; g.player.spawn(...at); this.refit(); g.vm.stop(); g.vm.play('draw'); g.audio.play('weapon_draw', { delay: .1 }); g.e.first = true; this.fell = null; this.guard = this.duel ? DUEL.guard : 1; this.free(); g.audio.setMuffle(0); this.hud.fallen(false); }
  free() { const g = this.g; g.player.peek = false; g.player.tilt = 52; if (g.cine) { g.cine = null; g.vm.root.visible = true; } }
  /** 流血過久：鏡頭跟在還站著的隊友後面看 */
  watch() {
    const g = this.g, to = V(), at = V(), dir = V(), look = V(), pos = V(); let q = null; this.fell ??= { t: 0 }; this.fell.out = true; g.vm.root.visible = false;
    g.cine = (cam, dt) => {
      const M = this.dir.mates, cut = !q || q.dead || !M.includes(q); if (cut) q = M.find(m => !m.dead); if (!q) return; q.eye(at); dir.copy(q.look).sub(at).setY(0).normalize(); to.copy(at).addScaledVector(dir, -2.5); to.y += .55; to.x -= dir.z * .5; to.z += dir.x * .5;
      const d = to.clone().sub(at), L = d.length(), h = g.world.cast(at, d.multiplyScalar(1 / L), L + .2); if (h) to.copy(at).addScaledVector(d, Math.max(.4, h.dist - .2)); at.addScaledVector(dir, 5); if (cut) { pos.copy(to); look.copy(at); } else { pos.lerp(to, 1 - Math.exp(-9 * dt)); look.lerp(at, 1 - Math.exp(-7 * dt)); } cam.position.copy(pos); cam.lookAt(look); cam.updateMatrixWorld(true);
    };
  }
  // ------------------------------------------------------------ 手榴彈與油桶
  thrown(n, o, v) { n.by = this.me; n.key = `${this.me}:${++this.nades}`; n.no = this.nades; this.send({ k: 'nade', n: n.no, o: o.toArray().map(r3), v: v.toArray().map(r3) }); }
  boomed(n) { if (n.no) this.send({ k: 'boom', n: n.no, p: n.p.toArray().map(r3) }); }
  /** 自己放了隕石法陣：別人那邊在同一點播一顆 */
  snaked(p, y, el) { this.send({ k: 'hyd', p: p.toArray().map(r3), y: r3(y), el }); }
  struck(p) { this.send({ k: 'met', p: p.toArray().map(r3) }); }
  gate(n, d, p, v) { this.send({ k: 'gate', n, d: r3(d), p: p.toArray().map(r3), v: v ? v.toArray().map(r3) : null }); }
  burst(n) { this.send({ k: 'bar', n }); }
  /** 手榴彈或油桶炸到我：隊友丟的不算 */
  harm(by) { return !by || by === this.me ? 1 : this.duel && !this.ally(by) ? DUEL.blast : 0; }
  // ------------------------------------------------------------ 伺服器事件
  on(e, late) { try { ON[e.k]?.(this, e, late); } catch (x) { console.error('事件處理失敗', e.k, x); } }
  get pins() { return this.duel ? this.split ? this.dir.mates.filter(q => this.ally(q.id)) : [] : this.dir.mates; }
  close() { const g = this.g; this.live = false; this.free(); for (const u of this.helps.values()) u.off(); this.dir.clear(); g.dir = g.solo; this.hud.close(); g.player.dead = false; g.items.clear(); }
}

const kick = (f, e) => { const d = V(...e.v).normalize(); f.t.hit(d, e.part, Math.min(3, e.d / 34)); return d; };
const ON = {
  fire(m, e, late) { if (late) return; if (e.f) m.dir.byNid.get(e.f)?.fire(e); else if (m.g.boss) volley(m.dir, m.g.boss.coax(V()), e); },
  act(m, e, late) { const f = m.dir.byNid.get(e.f); if (!f || f.dead || late) return; const a = m.g.audio, o = { pos: f.eye() }; f.t.play(e.a); if (e.a === 'throw') { a.play('radio_combat', o); a.play('grenade_pin', { ...o, delay: .25 }); } else if (e.a === 'melee') a.play('melee', o); else if (e.a === 'reload') { a.play('carbine_mag_out', { ...o, delay: .4 }); a.play('carbine_mag_in', { ...o, delay: 1.4 }); } },
  pact(m, e) { const q = m.dir.byId.get(e.id); if (!q || q.dead) return; const a = m.g.audio, o = { pos: q.eye() }; q.t.play(e.a); if (e.a === 'melee') a.play('melee', o); else if (e.a === 'throw') a.play('grenade_pin', o); else { const w = q.long ? 'sniper' : q.arm === 'pistol' ? 'pistol' : q.arm === 'flame' ? 'lmg' : 'carbine'; a.play(w + '_mag_out', { ...o, delay: .4 }); a.play(w + '_mag_in', { ...o, delay: 1.4 }); } },
  hurt(m, e, late) { const f = m.dir.byNid.get(e.f); if (f && !f.dead && !late) { const d = kick(f, e); m.g.fx.hitBody(f.t.joint(e.part === 'head' ? 'head' : 'chest', V()), d, e.part); } },
  die(m, e) {
    if (!e.f) return m.g.boss?.slain(e.by);
    const D = m.dir, f = D.byNid.get(e.f), g = m.g; D.gone.add(e.f); D.byNid.delete(e.f); if (!f || f.dead) return; if (m.boss?.id === e.f) { m.boss = null; g.hud.boss(null); } f.die(V(...e.v).normalize(), e.part, e.i); if (e.by !== m.me) return; const head = e.part === 'head'; g.combat.kills++; g.stats.kills++; if (head) { g.combat.heads++; g.stats.heads++; } g.onKill(f, e.part, e.b); g.hud.hit(true, head); g.audio.play('hit_kill', { gain: .9 });
  },
  ow(m, e) { const g = m.g; if (m.guard > 0) return; m.part = e.part || 'torso'; if (e.w === 'melee') g.audio.play('melee_hit'); g.hurt(e.d, V(...e.p), e.w, e.by || 0); },
  fnade(m, e, late) { if (!late) m.g.combat.spawnNade(V(...e.o), V(...e.v), e.t, false); },
  nade(m, e) { if (e.n >= ROCKET) return m.g.rpg?.launch(V(...e.o), V(...e.v), e.by, `${e.by}:${e.n}`); const n = m.g.combat.spawnNade(V(...e.o), V(...e.v), 3.4, false); n.by = e.by; n.key = `${e.by}:${e.n}`; },
  boom(m, e) { if (e.n >= ROCKET) return m.g.rpg?.land(`${e.by}:${e.n}`, V(...e.p)); const c = m.g.combat, i = c.nades.findIndex(n => n.key === `${e.by}:${e.n}`); if (i >= 0) { c.nades[i].p.set(...e.p); c.burst(i); } },
  hyd(m, e, late) { if (!late) m.g.combat.hydra.drop(V(...e.p), e.y, e.el, { by: e.by }); },
  met(m, e, late) { if (!late) m.g.combat.meteor.drop(V(...e.p), { by: e.by }); },
  gate(m, e) { if (m.g.level.gates.has(e.n)) m.g.hitGate(e.n, e.d, e.p && V(...e.p), e.v && V(...e.v), e.by); },
  wave(m, e) {
    const g = m.g, was = m.wave; m.wave = { ...e, end: performance.now() + e.sec * 1000 }; if (e.st === 'wave' && (was?.n !== e.n || was?.st !== 'wave')) { m.hud.banner(`第 ${e.n} 波`, e.n === e.of ? '最後一波' : ''); g.audio.play('st_objective'); if (LINES['w' + e.n]) m.tell('w' + e.n); } else if (e.st === 'rest' && was?.st === 'wave') { m.hud.banner('守住了', `${e.sec} 秒後下一波，先補彈藥`); g.audio.play('st_checkpoint'); }
  },
  boss(m, e) { m.boss = { id: e.f, hp: e.hp }; },
  down(m, e) { if (e.id === m.me) { if (m.fell) m.fell.t = e.sec; return; } m.dir.byId.get(e.id)?.fall(); m.g.hud.toast(`${m.name(e.id)}倒地了`, 2.4); m.g.audio.play('radio_down'); m.tell('down'); },
  up(m, e) { if (e.id === m.me) { m.up(e.hp); m.g.hud.toast(e.by ? `${m.name(e.by)}把你救起來了` : `自動修復，還剩 ${e.spare} 次`, 2.6); return; } if (e.by === m.me) m.g.hud.score(100, '救援'); },
  out(m, e) { if (m.fin) return; if (e.id === m.me) { m.watch(); m.hud.fallen(true); } else m.g.hud.toast(`${m.name(e.id)}陣亡，${m.mode === 'team' ? '到下一個檢查點' : '下一波'}回來`, 2.4); },
  spawn(m, e) { if (e.id === m.me) m.spawn(e.at); },   // 別人的重生看快照的旗標（bodies.js 的 read）
  frag(m, e) {
    const g = m.g, q = m.dir.byId.get(e.id), head = e.part === 'head'; if (e.id === m.me) { if (m.fell) { m.fell.t = e.sec; m.fell.by = e.by; } } else if (q && !q.dead) { const o = e.by === m.me ? g.player.pos : m.dir.byId.get(e.by)?.pos; q.fall(o ? q.pos.clone().sub(o).setY(0).normalize().setY(.2).multiplyScalar(head ? 95 : 78) : undefined); }
    m.hud.feed(e.by, e.id, head); if (e.by === m.me && e.id !== m.me) { g.stats.kills++; if (head) g.stats.heads++; g.hud.score(1, head ? '爆頭' : '擊倒', head); g.hud.hit(true, head); g.audio.play('hit_kill', { gain: .9 }); }
  },
  board(m, e) { const g = m.g, was = m.board; m.board = { ...e, end: performance.now() + e.sec * 1000, go: performance.now() + e.wait * 1000 }; if (was?.wait > 0 && !e.wait) { m.hud.banner('開始', `先拿 ${e.of} 分`); g.audio.play('st_objective'); } },
  gone(m, e) { if (e.hard) m.dir.lose(e.id); m.g.hud.toast(`${m.name(e.id)}${e.hard ? '離開了' : '斷線了'}`, 2.2); },
  // 任務合作：房主收的
  hit(m, e) { if (m.lead && !e.f) return m.g.boss?.struck(e); const f = m.lead && m.dir.list.find(q => q.nid === e.f); if (!f || f.dead) return; const d = V(...e.v).normalize(); m.g.fx.hitBody(f.t.joint(e.part === 'head' ? 'head' : 'chest', V()), d, e.part); f.damage(e.d, e.part, d, e.i, false, e.b, e.by); },
  use(m, e) { if (m.lead) m.used(e.id); },
  // 任務合作：隊友收的
  do(m, e) { for (const [f, a] of e.a) if (Object.hasOwn(DO, f)) DO[f](m, ...a); },
  sync(m, e) { if (m.mode !== 'team') return; for (const id of [...m.points.keys()]) DO.unuse(m, id); m.reach(e.i); ON.do(m, e); },
  cp(m, e) { m.reach?.(e.i); },
  wipe(m, e) { m.wipe?.(e); },
  held(m, e) { m.held = e.on; },
  came(m, e) { if (m.lead) m.sync(); if (performance.now() - m.t0 > 5000) m.g.hud.toast(`${m.name(e.id)}加入`, 2.2); },
};
