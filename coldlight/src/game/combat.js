import * as THREE from 'three';
import { dynMaterial } from '../core/dynamic.js';
import { Meteor } from './meteor.js';
import { Hydra, magic, TORCH } from './hydra.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), D = Math.PI / 180;
/** 步槍基準值；升級只改這份的副本。 */
export const CARBINE = { mag: 30, reserve: 150, max: 210, rpm: 760, dmg: 34, head: 3.1, arm: .72, leg: .72, hip: 1.45, sight: .045, recoil: 1, reload: 1, adsTime: .19, pierce: 0, nades: 3, nadeMax: 4 };
/** 拉栓狙擊槍：一次一發，打完拉一次槍機；plain＝沒有手榴彈和法術。傷害只在單獨試玩時有用，對戰由伺服器的 SNIPE 決定。sway：開鏡時準星晃動的度數（站著，蹲下剩三分之一）；zoom：鏡內放大後轉動要跟著變慢 */
export const SNIPER = { ...CARBINE, id: 'snipe', snd: 'sniper', mag: 5, reserve: 25, max: 35, rpm: 48, dmg: 60, head: 3, arm: .9, leg: .9, hip: 4.6, sight: .004, recoil: 4.4, reload: .92, adsTime: .30, nades: 0, nadeMax: 0, bolt: true, plain: true, sway: .17, zoom: .46, aimSnd: 1 };
/** 手槍：一次一發，單發比步槍重、收放和換彈都快，拿著跑得比較快。semi：按住不放時每分鐘幾發（連點可以到 rpm） */
export const PISTOL = { ...CARBINE, id: 'pistol', snd: 'pistol', mag: 15, reserve: 60, max: 90, rpm: 420, semi: 230, dmg: 40, hip: 1.05, sight: .10, recoil: 1.35, reload: 1.3, adsTime: .13, draw: 1.55, move: 1.08, pack: .34 };
/** 火焰槍：近距離一條火，掃到的都燒，離開火之後還會燒一下。jet：每一下燒掉一格燃料；reach：噴多遠（公尺）；wide：每公尺散開多少；burn：著火後每秒扣多少、燒幾秒 */
export const FLAMER = { ...CARBINE, id: 'flame', snd: 'flame', mag: 80, reserve: 80, max: 160, rpm: 480, dmg: 19, hip: 2.6, recoil: .3, reload: .92, adsTime: .2, draw: .95, move: .96, pack: .5, jet: true, reach: 9, wide: .15, burn: [22, 2.6] };
/** 從狙擊手身上撿來的槍：比對戰那把重，身體一槍放倒步槍兵。一次給十發，再撿到同樣的槍或彈藥會補 */
export const PICKED = { ...SNIPER, plain: false, dmg: 120, pierce: 1, reserve: 5, max: 30, draw: .85, move: .95, pack: .1, zoom: .7 };
/** 切換的順序；多人連線也用這個順序的編號告訴別人手上是哪一把 */
/** 狙擊鏡可以調的倍率；沒調過的話，狙擊對戰用 6 倍、章節裡撿來的用 3 倍 */
export const ZOOMS = [2, 3, 4, 6, 8, 10, 12], ZOOM0 = { duel: 6, pick: 3 };
export const ARMS = ['m4', 'pistol', 'flame', 'rpg', 'snipe'], NAMES = { m4: '步槍', pistol: '手槍', flame: '火焰槍', rpg: '火箭筒', snipe: '狙擊槍' };
const SIDE = { pistol: PISTOL, flame: FLAMER }, CANCEL = /^(reload|p_reload|reload_empty|rpg_reload|draw|holster|bolt)$/;   // 這些動作做到一半可以直接換武器

export class Combat {
  constructor(g) { this.g = g; this.fires = new Map(); this.nades = []; this.meteor = new Meteor(g); this.hydra = new Hydra(g); this.reset(); this.nadeGeo = null; }
  /** 目前這把的規格、彈匣裡幾發、身上還有幾發 */
  get s() { return this.gun.s; } get ammo() { return this.gun.ammo; } set ammo(v) { this.gun.ammo = v; } get reserve() { return this.gun.reserve; } set reserve(v) { this.gun.reserve = v; }
  /** 手上拿的：ARMS 裡的其中一個 */
  get hand() { return this.g.rpg?.on ? 'rpg' : this.cur; }
  /** 第一人稱要擺哪個模型：狙擊地圖的主武器是狙擊槍 */
  get model() { return this.cur === 'm4' ? this.main.s.id || 'm4' : this.cur; }
  /** 現在換得到的武器 */
  get kit() { return ARMS.filter(k => k === 'rpg' ? this.g.rpg?.own : this.guns[k]); }
  /** 主武器 s 加上手槍、火焰槍。改裝只改主武器，但換彈速度、備彈上限、手榴彈上限全部通用 */
  arm(s) {
    this.guns = { m4: { s: { ...s }, ammo: s.mag, reserve: s.reserve } }; if (!s.plain) for (const k in SIDE) this.guns[k] = this.fit(SIDE[k], s);
    this.main = this.guns.m4; this.pick('m4');
  }
  /** 規格 b 套上主武器 s 的改裝 */
  fit(b, s) { const up = s.max / CARBINE.max; return { s: { ...b, reload: b.reload * s.reload / CARBINE.reload * (s.mag > CARBINE.mag ? 1 / .92 : 1), max: Math.round(b.max * up), nades: s.nades, nadeMax: s.nadeMax }, ammo: b.mag, reserve: b.reserve }; }
  /** 撿到狙擊槍：還沒有就拿在手上，有了就補子彈。回傳補了幾發（滿了是 0） */
  loot(n = 5) { const q = this.guns.snipe; if (q) { const m = Math.min(n, q.s.max - q.reserve); q.reserve += Math.max(0, m); return Math.max(0, m); } this.carry(); this.want('snipe'); return PICKED.mag + PICKED.reserve; }
  /** 身上多一把狙擊槍。模型可能還沒載好（從存檔直接進來），載好再換上 */
  carry() { const { vm } = this.g; this.guns.snipe = this.fit(PICKED, this.main.s); vm.addSniper?.().then(() => { if (this.cur === 'snipe' && !this.g.rpg?.on && vm.wp !== 'snipe') vm.setWeapon('snipe'); }); }
  pick(k) { this.cur = k; this.gun = this.guns[k]; this.heat = 0; this.auto = 0; this.tap = 0; this.rack = 0; if (this.g.player) this.g.player.gear = this.s.move || 1; }
  reset(s = CARBINE) { this.arm(s); this.next = null; this.douse(); this.fires.clear(); if (this.g.vm?.node) this.g.vm.setWeapon(this.model); this.grenades = s.nades; this.cool = 0; this.heat = 0; this.shots = 0; this.hits = 0; this.heads = 0; this.kills = 0; this.dryT = 0; for (const n of this.nades) this.dropNade(n); this.nades.length = 0; this.meteor.reset(); this.hydra.reset(); this.g.rpg?.reset(); }
  snapshot() { const m = this.main, side = {}; for (const k in this.guns) if (k !== 'm4') { const q = this.guns[k]; side[k] = [Math.max(q.ammo, q.s.mag), Math.max(q.reserve, Math.round(q.s.reserve / 2))]; } return { rpg: this.g.rpg?.snapshot(), ammo: Math.max(m.ammo, m.s.mag), reserve: Math.max(m.reserve, 90), grenades: Math.max(this.grenades, 1), s: { ...m.s }, side, cur: this.cur }; }
  /** 舊存檔沒有 side、cur：手槍和火焰槍給滿，手上是步槍 */
  restore(o) { this.arm(o.s); this.main.ammo = o.ammo; this.main.reserve = o.reserve; if (o.side?.snipe) this.carry(); for (const k in o.side) if (this.guns[k]) [this.guns[k].ammo, this.guns[k].reserve] = o.side[k]; if (this.guns[o.cur]) this.pick(o.cur); this.next = null; this.douse(); this.fires.clear(); if (this.g.vm?.node) this.g.vm.setWeapon(this.model); this.grenades = o.grenades; this.cool = 0; for (const n of this.nades) this.dropNade(n); this.nades.length = 0; this.meteor.reset(); this.hydra.reset(); this.g.vm.stop(); this.g.rpg?.reset(o.rpg); }
  get reloading() { return /^(p_)?reload/.test(this.g.vm.act?.name || ''); }
  get busy() { const n = this.g.vm.act?.name; return !!n && n !== 'draw' && n !== 'bolt'; }
  /** 每格：扳機、換彈、投擲、近戰。io 是動作狀態。 */
  update(dt, io) {
    const { g, s } = this, { vm, player: p, audio } = g; this.cool -= dt; this.heat = Math.max(0, this.heat - dt * 5.5); this.dryT -= dt;
    if (!p.dead) {
      const R = g.rpg?.on ? g.rpg : null; this.auto -= dt; this.tap = io.fireHit ? .14 : this.tap - dt; if (io.swap) this.turn(); for (const [k, id] of [['w1', 'm4'], ['pistol', 'pistol'], ['flame', 'flame'], ['w2', 'rpg'], ['snipe', 'snipe']]) if (io[k]) this.want(id); if (R) R.trigger(dt, io);
      if (!R && io.reload && !this.busy && this.ammo < s.mag + 1 && this.reserve > 0) this.reload();
      if (s.bolt && this.rack > 0 && (this.rack -= dt) <= 0 && !this.busy) vm.play('bolt', 1);
      if (s.plain) io.nade = io.meteor = io.hydra = false; if (io.nade && !this.busy) { if (this.grenades > 0) { vm.play('throw', 1.1); } else g.hud.toast('手榴彈用完了'); }
      if (io.meteor && !this.busy) { if (this.meteor.cd > 0) { audio.play('ui_deny', { gain: .6 }); g.hud.toast(`隕石法陣還要 ${Math.ceil(this.meteor.cd)} 秒`, 1); } else { this.spell = this.meteor; vm.play('cast', 1.1); } }
      if (io.hydra && !this.busy) { if (this.hydra.cd > 0) { audio.play('ui_deny', { gain: .6 }); g.hud.toast(`多頭蛇還要 ${Math.ceil(this.hydra.cd)} 秒`, 1); } else { this.spell = this.hydra; vm.play('cast', 1.1); } }
      if (io.melee && vm.act?.name !== 'melee' && (!this.busy || this.reloading)) { vm.play('melee', 1.12); }
      if (!R && s.jet) this.jet(dt, io); else if (!R && (io.fire || (s.semi && this.tap > 0)) && !this.busy && !p.running) { if (this.ammo > 0) { let n = 0; if (s.semi) { if (this.cool <= 0 && (this.tap > 0 || this.auto <= 0)) { this.tap = 0; this.auto = 60 / s.semi; this.fire(); this.cool = 60 / s.rpm; } } else while (this.cool <= 0 && this.ammo > 0 && n++ < 3) { this.fire(); this.cool += 60 / s.rpm; } } else if (io.fireHit || this.dryT <= 0) { this.dryT = .45; audio.play(s.bolt ? 'sniper_dry' : s.semi ? 'pistol_dry' : 'carbine_dry'); if (this.reserve > 0) this.reload(); else this.spent(); } }
      if (this.cool < 0) this.cool = 0; if (!R && this.ammo === 0 && !this.busy && this.reserve > 0 && !io.fire && this.heat < 2) this.reload();
    }
    if (p.dead || g.rpg?.on || !s.jet) this.douse(); this.scorch(dt); for (let i = this.nades.length - 1; i >= 0; i--) this.stepNade(this.nades[i], dt, i); this.meteor.update(dt); this.hydra.update(dt);
  }
  // ------------------------------------------------------------ 換武器
  /** 換成 id。收槍到一半再按，就改成收完拿後來按的那一把 */
  want(id) {
    const { g } = this, a = g.vm.act; if (!this.kit.includes(id)) return; if (a?.name === 'holster') { this.next = id; return; } if (id === this.hand || (a && !CANCEL.test(a.name))) return;
    if (id === 'rpg' && !g.rpg.total) { g.hud.toast('沒有火箭彈'); g.audio.play('ui_deny'); return; } this.next = id; g.vm.stop(); g.vm.play('holster', 1.25); g.audio.play('cloth', { gain: .7 });
  }
  /** 輪到下一把；沒有火箭彈就跳過火箭筒 */
  turn() { const L = this.kit.filter(k => k !== 'rpg' || this.g.rpg.total || this.g.rpg.on); if (L.length < 2) return; const at = this.g.vm.act?.name === 'holster' && this.next ? this.next : this.hand; this.want(L[(L.indexOf(at) + 1) % L.length]); }
  /** 這把整個打完了：換一把還有子彈的 */
  spent() { const k = ARMS.find(k => this.guns[k] && this.guns[k].ammo + this.guns[k].reserve > 0); this.g.hud.toast(`${NAMES[this.cur]}${this.s.jet ? '沒燃料了' : '沒子彈了'}`); if (k) this.want(k); }
  swapped() { const { g } = this, k = this.next ?? this.cur; this.next = null; if (k === 'rpg') { g.rpg.equip(true); g.rpg.chamber(); if (g.player) g.player.gear = 1; } else { this.pick(k); if (g.rpg) g.rpg.equip(false); else g.vm.setWeapon(this.model); } this.cool = 0; g.vm.play('draw', k === 'rpg' ? 1 : this.s.draw || 1); g.audio.play('weapon_draw', { gain: .8, rate: k === 'pistol' ? 1.2 : 1 }); }
  /** 撿到彈藥：每把都補，步槍補 n 發，其他照一箱的比例。回傳補了多少（全滿是 0） */
  supply(n) { let got = 0; for (const k in this.guns) { const q = this.guns[k], m = Math.min(Math.ceil(n * (q.s.pack || 1)), q.s.max - q.reserve); if (m > 0) { q.reserve += m; got = Math.max(got, m); if (k === this.cur) this.lastGain = m; } else if (k === this.cur) this.lastGain = 0; } return got; }
  // ------------------------------------------------------------ 火焰槍
  /** 每格：按住就噴。火是一直噴的，燃料和傷害一下一下算 */
  jet(dt, io) {
    const { g, s } = this, { player: p, audio, vm } = g, on = io.fire && !this.busy && !p.running; if (on && this.ammo <= 0) { this.douse(); if (io.fireHit || this.dryT <= 0) { this.dryT = .5; audio.play('pistol_dry'); if (this.reserve > 0) this.reload(); else this.spent(); } return; } if (!on) return this.douse();
    if (!this.hiss) { this.hiss = audio.loop('fire_loop', { gain: 1.15, rate: 1.35 }); audio.play('steam_burst', { gain: .55, rate: 1.25 }); this.gust = 0; } this.gust = Math.min(1, this.gust + dt * 6);
    const o = p.cam, d = p.fwd, w = g.world.cast(o, d, s.reach, false), L = w ? w.dist : s.reach; this.spray(vm.muzzleWorld(g.e.cam), V().copy(o).addScaledVector(d, L), dt, this.gust, p.vel); vm.kick(3 * dt); if (Math.random() < dt * 14) p.kick(rnd(-.02, .05), rnd(-.05, .05));
    while (this.cool <= 0 && this.ammo > 0) { this.cool += 60 / s.rpm; this.ammo--; this.shots++; this.lick(o, d); }
  }
  douse() { if (!this.hiss) return; this.hiss.stop(.18); this.hiss = null; if (this.g.state === 'play') this.g.audio.play('steam_burst', { gain: .22, rate: 1.7 }); }
  /** 一條火：from 是噴嘴，to 是火燒到的地方。別人的火焰槍也用這個畫 */
  spray(from, to, dt, k = 1, vel) {
    const { g } = this, { fx } = g, I = g.e.S.uInvEv.value, few = fx.max < 400, d = V().subVectors(to, from), L = Math.max(.3, d.length()); d.multiplyScalar(1 / L); this.acc = (this.acc || 0) + dt * (few ? 34 : 62) * k; const sp = 15.5, j = a => rnd(-a, a);
    for (; this.acc > 0; this.acc--) { const h = rnd(), life = Math.min(.62, L / sp * 1.5 + .10) * rnd(.72, 1.05), v = sp * rnd(.82, 1.08), a = .085 * v; fx.add({ x: from.x + d.x * v * dt * h, y: from.y + d.y * v * dt * h, z: from.z + d.z * v * dt * h, vx: d.x * v + j(a) + (vel?.x || 0) * .5, vy: d.y * v + j(a) + .25, vz: d.z * v + j(a) + (vel?.z || 0) * .5, drag: 1.5, g: -1.4, life, s0: .035, s1: rnd(.34, .62) * Math.min(1, .35 + L / 7), ease: true, c: h < .35 ? [13 * I, 6.2 * I, 1.7 * I] : [8 * I, 2.5 * I, .42 * I], a: .52, add: .9, cool: .7, f: 15, w: j(4), soft: .2, fin: .05 }); }
    if (Math.random() < dt * (few ? 6 : 14)) { const u = rnd(.5, 1) * L; fx.add({ x: from.x + d.x * u, y: from.y + d.y * u + .2, z: from.z + d.z * u, vx: d.x * 2 + j(.4), vy: rnd(.7, 1.5), vz: d.z * 2 + j(.4), drag: 1, life: rnd(.8, 1.5), s0: .18, s1: rnd(.6, 1), c: [.05, .046, .042], a: .16, f: Math.random() * 6 | 0, lit: 1, w: j(.8), soft: .4, fin: .2 }); }
    if (Math.random() < dt * 22) fx.add({ x: from.x, y: from.y, z: from.z, vx: d.x * 11 + j(1.6), vy: d.y * 11 + j(1.6), vz: d.z * 11 + j(1.6), g: 5, drag: .6, life: rnd(.3, .8), s0: .010, s1: .004, c: [34 * I, 13 * I, 2.6 * I], add: 1, f: 14, str: .02, soft: .02 });
    fx.add({ x: from.x + d.x * .06, y: from.y + d.y * .06, z: from.z + d.z * .06, life: .03, s0: .05, s1: .06, c: [9 * I, 7 * I, 7 * I], a: .7, add: 1, f: 14, soft: .02 }); const q = V().copy(from).addScaledVector(d, Math.min(L * .55, 3.2)); fx.light(q, [1, .47, .15], rnd(7, 11) * I * k, 9, .05);
  }
  /** 燒一下：錐形範圍裡、中間沒有東西擋著的都燒到 */
  lick(o, d) {
    const { g, s } = this, h = g.world.bullet(o, d, s.reach).hit, L = h ? h.dist : s.reach; g.dir.noise(o, 18);
    for (const f of [...g.dir.list]) {
      if (f.dead || f.dormant) continue; const c = V(f.pos.x, f.pos.y + (f.crouch > .5 ? .7 : 1.15), f.pos.z).sub(o), a = c.dot(d); if (a < .2 || a > s.reach) continue; const off = Math.sqrt(Math.max(0, c.lengthSq() - a * a)); if (off > .42 + a * s.wide) continue; const at = V(f.pos.x, f.pos.y + (f.crouch > .5 ? .7 : 1.15), f.pos.z); if (a > L + .4 && !g.world.sees(o, at, .2)) continue;
      this.wound(f, 'torso', s.dmg * (1 - .45 * Math.max(0, a / s.reach - .5) * 2), c.setY(Math.max(c.y, .1)).normalize(), at, true, TORCH); if (!f.dead && !f.name) this.fires.set(f, { left: s.burn[1], t: this.fires.get(f)?.t ?? .4 });
    }
    const tk = g.boss?.on ? g.boss.m.raycast(o, d, L) : null; if (tk) return g.boss.bullet(tk, s.dmg * .5, d); if (!h) return; const gt = h.mesh?.userData.gate; if (gt) g.hitGate?.(gt, s.dmg, h.point, d);
    if (this.shots % 4 === 0 && !gt) { g.fx.decal(h.point, h.normal, rnd(.3, .55), 7, .8); if (h.normal.y > .6) g.fx.emit('fire', h.point, { r: .16, k: .7, sec: rnd(1.6, 2.8) }); }
  }
  /** 身上著火的敵兵：冒火，每半秒扣一次 */
  scorch(dt) {
    const { g } = this, { fx } = g, I = g.e.S?.uInvEv.value; for (const [f, q] of this.fires) { if (f.dead ? (q.gone = (q.gone ?? 0) + dt) > 1.6 : (q.left -= dt) <= 0) { this.fires.delete(f); continue; }
      if (Math.random() < dt * (fx.max < 400 ? 14 : 30)) { const p = f.dead ? f.t.joint('chest', V()) : V(f.pos.x + rnd(-.18, .18), f.pos.y + rnd(.5, 1.6) * (f.crouch > .5 ? .6 : 1), f.pos.z + rnd(-.18, .18)); fx.add({ x: p.x, y: p.y, z: p.z, vx: rnd(-.2, .2), vy: rnd(.6, 1.5), vz: rnd(-.2, .2), drag: .8, life: rnd(.25, .5), s0: rnd(.12, .22), s1: .05, c: [7 * I, 2.2 * I, .34 * I], a: .6, add: .9, cool: .6, f: 15, w: rnd(-3, 3), soft: .1 }); }
      if (!f.dead && (q.t -= dt) <= 0) { q.t += .5; this.wound(f, 'torso', FLAMER.burn[0] / 2, V(rnd(-.3, .3), .8, rnd(-.3, .3)).normalize(), V(f.pos.x, f.pos.y + 1.1, f.pos.z), true, TORCH); } }
  }
  reload() { if (this.s.semi || this.s.jet) return void this.g.vm.play(this.s.semi ? 'p_reload' : 'reload', this.s.reload); const e = this.ammo === 0, b = this.s.bolt; if (b) { this.rack = 0; this.empty = e; } this.g.vm.play(e && !b ? 'reload_empty' : 'reload', this.s.reload); }
  /** 視圖模型的動作事件 */
  onAct(ev, name) {
    const { g } = this, a = g.audio; if (ev === 'swap') return this.swapped(); const snd = this.s.semi ? 'pistol' : this.s.jet ? 'lmg' : this.s.bolt ? 'sniper' : 'carbine'; if (ev === 'rocket_in' || ev === 'rocket_full') { g.rpg?.onAct(ev); return; } if (ev === 'cloth') a.play('cloth', { gain: .7 }); else if (ev === 'mag_out') a.play(snd + '_mag_out'); else if (ev === 'mag_in') { a.play(snd + '_mag_in'); if (this.s.jet) a.play('steam_burst', { gain: .3, rate: 1.5, delay: .12 }); } else if (ev === 'slide') { a.play('pistol_slide'); g.vm.rackK = 1; } else if (ev === 'bolt_open') a.play('sniper_bolt_open'); else if (ev === 'bolt_close') a.play('sniper_bolt_close'); else if (ev === 'bolt_shell') this.eject(); else if (ev === 'bolt') { a.play('carbine_bolt'); g.vm.kick(.25); }
    else if (ev === 'full') { const keep = this.ammo > 0 && !this.s.jet ? 1 : 0, need = this.s.mag + keep - this.ammo, n = Math.min(need, this.reserve); this.ammo += n; this.reserve -= n; if (this.s.bolt && this.empty) { this.empty = false; this.rack = .55; this.cool = 1.5; } }
    else if (ev === 'swing') a.play('melee'); else if (ev === 'strike') this.melee(); else if (ev === 'pin') a.play('grenade_pin'); else if (ev === 'release') this.throwNade(); else if (ev === 'chant') a.play('eye_on', { gain: .8 }); else if (ev === 'cast') this.spell.cast();
  }
  /** 彈殼從右側跳出來 */
  eject() { const { g } = this, { vm, player: p, fx } = g, q = g.e.cam.quaternion; fx.shell(vm.port.getWorldPosition(V()).add(V(.03, -.01, .02).applyQuaternion(q)), V(rnd(1.7, 2.6), rnd(1.2, 2.0), rnd(-.2, .7)).applyQuaternion(q).add(V(p.vel.x, 0, p.vel.z))); }
  fire() {
    const { g, s } = this, { vm, player: p, e, fx, audio } = g, c = e.cam; this.ammo--; this.shots++; this.heat = Math.min(6, this.heat + 1); g.stats.shots++;
    const move = Math.min(1, p.speed / 3.4), a = p.ads, sp = ((s.hip * (1 + .75 * move + (p.ground ? 0 : 1.6)) * (p.crouch > .5 ? .75 : 1) + this.heat * .16) * (1 - a) + (s.sight + this.heat * .014) * a) * D, r = sp * Math.sqrt(Math.random()), t = rnd(6.283), d = V(Math.cos(t) * r, Math.sin(t) * r, -1).normalize().applyQuaternion(c.quaternion), o = p.cam.clone();
    const mz = vm.muzzleWorld(c), raw = vm.muzzle.getWorldPosition(V()); fx.muzzle(raw, p.fwd, { self: true, big: (s.bolt ? 1.7 : s.semi ? .8 : 1) - .35 * a, ads: a }); audio.gun(s.snd || 'carbine'); if (s.bolt) this.rack = .24; else if (!s.semi && this.ammo <= 4) audio.play('gun_pistol_mech', { gain: .5, delay: .02 });
    const res = this.shoot(o, d, { dmg: s.dmg, from: mz, tracer: s.bolt || this.shots % 2 === 0, mine: true, pierce: s.pierce }); vm.kick(s.bolt ? 2.2 : s.semi ? 1.25 : 1); vm.rackK = 1; const k = s.recoil * (1 - .30 * a) * (p.crouch > .5 ? .8 : 1), climb = Math.min(1, .55 + this.heat * .12); p.kick((.62 + rnd(-.08, .10)) * k * climb, rnd(-.34, .30) * k * climb);
    if (!s.bolt) this.eject(); g.dir.noise(p.pos, 30); if (Math.random() < .25) g.pad?.(.1, .5); return res;
  }
  /** 一發子彈：先找敵兵命中點，再跟場景比誰近。 */
  shoot(o, d, { dmg, from, tracer, mine, pierce = 0 }) {
    const { g } = this, { hit, glass } = g.world.bullet(o, d, 90); let best = hit?.dist ?? 90, foe = null, fh = null; for (const f of g.dir.list) { if (f.dead || f.pos.distanceToSquared(o) > 9e3) continue; const h = f.t.raycast(o, d, best); if (h && h.dist < best) { best = h.dist; foe = f; fh = h; } } const tk = g.boss?.on ? g.boss.m.raycast(o, d, best) : null; if (tk) best = tk.dist;
    for (const q of glass) if (q.dist < best) { g.fx.impact(q.point, q.normal, 'glass'); g.audio.impact('glass', { pos: q.point, gain: .6 }); } const end = V().copy(o).addScaledVector(d, best); if (tracer && from) g.fx.tracer(from, end);
    if (tk) { g.boss.bullet(tk, dmg, d); return null; }
    if (foe) { if (mine) { g.stats.hits++; } this.wound(foe, fh.part, dmg * (fh.part === 'head' ? this.s.head : fh.part === 'arm' ? this.s.arm : fh.part === 'leg' ? this.s.leg : 1), d, end, mine); if (hit && hit.dist - best < 1.8) { g.fx.splat(hit.point, hit.normal); } return foe; }
    if (hit) { const gt = hit.mesh?.userData.gate; if (gt) g.hitGate?.(gt, dmg, hit.point, d); g.fx.impact(hit.point, hit.normal, hit.surf, { decal: hit.decal && !gt }); if (Math.random() < .8) g.audio.impact(hit.surf === 'brick' ? 'concrete' : hit.surf, { pos: hit.point }); if (pierce && /wood|plaster|glass|cloth/.test(hit.surf)) { const o2 = end.clone().addScaledVector(d, .24); return this.shoot(o2, d, { dmg: dmg * .6, mine, pierce: 0 }); } }
    for (const f of g.dir.list) if (!f.dead) f.nearMiss(o, d, best); return null;
  }
  wound(f, part, dmg, dir, at, mine, blast = 0) {
    const { g } = this, head = part === 'head', burn = magic(blast); if (!burn) { g.fx.hitBody(at, dir, part); g.audio.play(head ? 'impact_helmet' : 'impact_flesh', { pos: at }); } const dead = f.damage(dmg, part, dir, blast || (head ? 95 : 78), mine, blast);
    if (mine) { if (blast === TORCH && !dead) { if ((this.mk = (this.mk || 0) + 1) % 3) return dead; } if (dead) { this.kills++; g.stats.kills++; if (head) { this.heads++; g.stats.heads++; } g.onKill(f, part, blast); } g.hud.hit(dead, head); g.audio.play(dead ? 'hit_kill' : head ? 'hit_head' : 'hit_marker', { gain: dead ? .9 : burn ? .35 : .75 }); } return dead;
  }
  melee() {
    const { g } = this, p = g.player, o = p.cam; let best = null, bd = 2.25; for (const f of g.dir.list) { if (f.dead) continue; const c = V(f.pos.x, f.pos.y + 1.25, f.pos.z).sub(o), l = c.length(); if (l < bd && c.normalize().dot(p.fwd) > .55) { best = f; bd = l; } }
    if (best) { const at = V(best.pos.x, best.pos.y + 1.35, best.pos.z).addScaledVector(p.fwd, -.2); g.audio.play('melee_hit'); this.wound(best, 'torso', 130, p.fwd, at, true, 170); p.shake(.3); g.freeze?.(.05); } else { const h = g.world.bullet(o, p.fwd, 1.6).hit; if (h) { g.audio.impact(h.surf, { pos: h.point }); g.fx.impact(h.point, h.normal, h.surf, { decal: false, size: .6 }); } }
  }
  // ------------------------------------------------------------ 手榴彈
  throwNade() { const { g } = this, p = g.player, q = g.e.cam.quaternion; this.grenades--; g.stats.nades++; g.audio.play('throw'); g.audio.play('grenade_lever', { delay: .06 }); const o = p.cam.clone().add(V(-.12, -.05, -.35).applyQuaternion(q)), v = V(0, .20, -1).normalize().applyQuaternion(q).multiplyScalar(13.5).add(V(p.vel.x * .6, 0, p.vel.z * .6)); const n = this.spawnNade(o, v, 3.0, true); g.match?.thrown(n, o, v); }
  spawnNade(o, v, fuse, mine) {
    const { g } = this, K = g.phys.RAPIER; this.nadeGeo ??= (() => { const a = new THREE.SphereGeometry(.033, 14, 10); a.scale(1, 1.2, 1); return a; })(); this.nadeMat ??= dynMaterial(g.e, { tint: [.060, .072, .040], rough: .6, metal: .1 }); const m = new THREE.Mesh(this.nadeGeo, this.nadeMat); m.frustumCulled = false; g.e.scene.add(m);
    const b = g.phys.world.createRigidBody(K.RigidBodyDesc.dynamic().setTranslation(o.x, o.y, o.z).setLinvel(v.x, v.y, v.z).setAngvel({ x: rnd(-14, 14), y: rnd(-6, 6), z: rnd(-14, 14) }).setCcdEnabled(true).setLinearDamping(.12).setAngularDamping(1.6)); g.phys.world.createCollider(K.ColliderDesc.ball(.038).setRestitution(.38).setFriction(1).setDensity(1200).setCollisionGroups(g.phys.GROUP.DEBRIS), b); const n = { b, m, t: fuse, mine, v: V(v.x, v.y, v.z), p: o.clone() }; this.nades.push(n); return n;
  }
  dropNade(n) { this.g.phys.world.removeRigidBody(n.b); n.m.removeFromParent(); }
  stepNade(n, dt, i) { const c = n.b.translation(), q = n.b.rotation(), v = n.b.linvel(); n.p.set(c.x, c.y, c.z); n.m.position.copy(n.p); n.m.quaternion.set(q.x, q.y, q.z, q.w); n.m.updateMatrixWorld(true); const dv = Math.hypot(v.x - n.v.x, v.y - n.v.y, v.z - n.v.z); if (dv > 1.4 && (n.snd ?? 0) <= 0) { this.g.audio.play('grenade_bounce', { pos: n.p, gain: Math.min(1, dv / 7) }); n.snd = .09; } n.snd = (n.snd ?? 0) - dt; n.v.set(v.x, v.y, v.z); n.t -= dt; if (n.t <= 0) this.burst(i); }
  burst(i) { const [n] = this.nades.splice(i, 1); this.dropNade(n); this.g.match?.boomed(n); this.explode(n.p, { mine: n.mine, by: n.by }); }
  /** by：多人連線時是誰炸的（自己丟的不填）；lift：爆炸中心離地多高，高一點才不會被矮家具擋掉；size：聲音大小；small：只算傷害和聲音，火光由呼叫的人自己畫，也不重複算魔王的傷害 */
  explode(p, { r = 6.2, dmg = 190, mine = true, hurt = 1, direct = false, by, lift = .18, size = 1, small = false } = {}) {
    const { g } = this, fl = g.nav.height(p.x, p.z), o = V(p.x, Math.max(p.y, fl + .1) + lift, p.z), at = V(p.x, Math.max(fl, p.y - .04), p.z); if (!small) g.fx.explosion(at); g.audio.explosion({ pos: at, size }); const pl = g.player, pc = V(pl.pos.x, pl.pos.y + pl.h * .6, pl.pos.z), pd = pc.distanceTo(o); pl.shake(Math.max(0, 1 - pd / 16) * (small ? .3 : .95)); g.dir.noise(at, 40);
    for (const f of [...g.dir.list]) { if (f.dead || (by && g.match?.lead && by !== g.match.me)) continue; const c = V(f.pos.x, f.pos.y + (f.crouch > .5 ? .75 : 1.15), f.pos.z), d = c.distanceTo(o); if (d > r) continue; const see = g.world.sees(o, c, .1) || g.world.sees(o, V(c.x, c.y + .45, c.z), .1); if (!see && d > 1.1) continue; const k = 1 - Math.max(0, d - 1) / (r - 1), dir = c.sub(o).normalize(); dir.y = Math.max(dir.y, .35); this.wound(f, 'torso', dmg * k * (mine ? 1 : .6), dir.normalize(), V(f.pos.x, f.pos.y + 1.1, f.pos.z), mine, 150 + 190 * k); }
    if (hurt && pd < r * .9 && (g.world.sees(o, pc, .1) || g.world.sees(o, pl.cam, .1))) g.hurt((mine ? 70 : 85) * hurt * (g.match?.harm(by) ?? 1) * (1 - pd / (r * .9)) ** .8, o, 'blast', by); g.dir.blast(o, r); if (!small) g.boss?.blast(o, r, mine && !direct); g.chain?.(o, r, by);
  }
}
