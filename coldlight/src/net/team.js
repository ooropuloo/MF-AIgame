// 任務合作：最多四個人打單人的章節。房主的裝置跑任務腳本和敵兵（lead.js），隊友照著演；倒地、救援、回檢查點由伺服器（server/team.mjs）管。
import { applyUpgrades } from '../game/upgrades.js';
import { CARBINE } from '../game/combat.js';
import { Mission } from '../game/mission.js';
import { Match } from './match.js';
import { LeadDir } from './lead.js';
import { ROCKET } from './proto.js';
import { Aide } from './aide.js';
const FAR = 18;   // 換檢查點時，離新的檢查點超過這麼遠（要走的公尺數）就直接帶過去

/** 送出去佔多少位元組（中文一個字三個）；伺服器一封只收 4096 */
const r3 = v => Math.round(v * 1000) / 1000, bytes = o => JSON.stringify(o).replace(/[^\0-\x7f]/g, '000').length;

export class Team extends Match {
  /** 房主斷線又接回來時不會重建，走 resume */
  begin(m) { this.lead = m.lead === this.me; this.ep = m.ep; this.stage = m.stage; this.aides = new Map(); this.nid = 0; this.uid = 0; this.out = []; this.book = new Map(); this.temp = new Set(); this.played = new Set(); this.replay = false; this.bar0 = null; this.pin0 = null; this.points = new Map(); this.held = false; this.mark = null; this.fin = false; this.lamps = new Set(); }
  director() { return this.lead ? new LeadDir(this.g, this) : super.director(); }
  place() { return this.beside(this.g.def.stages[this.stage].spawn); }
  refit(first) { const g = this.g, c = g.combat; if (first) c.reset(applyUpgrades(CARBINE, g.save.ups, g.player)); else c.restore(c.snapshot()); }
  start() { this.keep(); this.play0(this.stage); }
  /** 房主跑任務腳本；隊友只要一個空的任務，演畫面時等時間、收尾用得到 */
  play0(i) { const g = this.g; if (this.lead) { this.dir.settle(); return g.script(i); } g.mission = new Mission(g, g.def); g.mission.stage = i; }
  /** 大家不要站在同一點：每個人從不同的位置開始找 */
  beside([x, z, yaw], apart = !this.lead) { const N = this.g.nav, a = yaw * Math.PI / 180; if (apart) { const L = [[.8, 0], [-.8, 0], [0, .9], [.6, .7], [-.6, .7]], k = Math.max(0, this.me - 2); for (const [s, b] of [...L.slice(k), ...L.slice(0, k)]) { const X = x + Math.cos(a) * s + Math.sin(a) * b, Z = z - Math.sin(a) * s + Math.cos(a) * b; if (N.walkable(X, Z) && N.clear(x, z, X, Z)) return [X, Z, yaw]; } } return [x, z, yaw]; }
  keep() { const g = this.g; this.cp = { c: g.combat.snapshot(), taken: [...g.taken], intel: g.stats.intel }; }
  // ------------------------------------------------------------ 房主 → 隊友
  emit(e) { if (e.d && e.to) this.aides.get(e.to)?.hurt(e.d); this.out.push(e); }
  /** 電腦隊友跟著名單來去：座位坐滿時真人加入，就有一位讓位 */
  tick(dt, real) { if (this.live && this.lead) { const L = (this.net.room?.list ?? []).filter(q => q.bot).map(q => q.id); for (const id of this.aides.keys()) if (!L.includes(id)) this.aides.delete(id); for (const id of L) { if (!this.aides.has(id)) this.aides.set(id, new Aide(this, id)); this.aides.get(id).step(Math.min(dt, .05)); } } super.tick(dt, real); }
  /** 跟著自己的位置一起送：這一局的編號、敵兵、發生的事。一封裝不下的留到下一封 */
  tail() { if (!this.lead) return []; const rows = this.dir.rows(), ev = []; let n = rows.length * 78; while (this.out.length && ((n += bytes(this.out[0])) < 3400 || !ev.length)) ev.push(this.out.shift()); return [this.ep, rows, ev, ...(this.aides.size ? [[...this.aides.values()].map(a => a.row())] : [])]; }
  /** 腳本做的事，隊友那邊也做一次。會留在畫面上的（目標、音樂、互動點）另外記著，給中途接回來的人補；temp：只記到下一個檢查點 */
  share(f, a, key, temp) { if (!this.lead) return; const x = [f, JSON.parse(JSON.stringify(a))]; if (key) { this.book.delete(key); this.book.set(key, x); if (temp) this.temp.add(key); else this.temp.delete(key); if (key === 'goal') this.forget('mark'); } this.emit({ k: 'do', a: [x] }); }
  forget(key) { this.book.delete(key); this.temp.delete(key); if (key === 'mark') this.pin0 = null; }
  /** 畫面上的一段演出（mission.js 的 show／scene／flash）。同一道門只記最後的樣子 */
  show(name, a, keep) { const id = ++this.uid; this.share('show', [id, name, a], keep && (name === 'gate' ? 'gate' + a[0] : 'show' + id), keep === 'stage'); }
  /** 照房主的演一段；接回來時會再收到一次，演過的不重演 */
  play(id, name, a) { if (this.played.has(id)) return; this.played.add(id); this.g.mission.play(name, a, this.replay); }
  /** 目標標記跟著東西走時，差超過半公尺才送 */
  pin(at) { const o = this.pin0; if (o && at ? Math.hypot(at[0] - o[0], at[1] - o[1], at[2] - o[2]) < .5 : o === at) return; this.share('mark', [at], 'mark'); this.pin0 = at; }
  /** 王的血條：差百分之一以上才送 */
  bar(name, k = 0) { const o = this.bar0, n = name ?? null; if (o ? o[0] === n && Math.abs(o[1] - k) < .01 && (k > 0 || o[1] === 0) : n === null) return; this.bar0 = n === null ? null : [n, k]; this.share('boss', [n, Math.round(k * 1000) / 1000], 'boss', true); if (n === null) this.forget('boss'); }
  /** 還在 box 外面就帶到 at */
  join(at, [x0, z0, x1, z1]) { const g = this.g, p = g.player; if (p.dead || (p.pos.x > x0 && p.pos.x < x1 && p.pos.z > z0 && p.pos.z < z1)) return; p.spawn(...this.beside(at)); g.fade = 0; g.e.first = true; g.hud.toast('跟上隊友', 2.2); }
  /** 互動點兩邊都放，誰按都算 */
  point(it) { const id = ++this.uid, off = it.off; this.points.set(id, it); it.off = () => { off(); if (this.points.delete(id)) { this.book.delete('use' + id); this.share('unuse', [id]); } }; this.share('use', [id, { at: it.at, r: it.r, label: it.label, hold: it.hold, near: it.near, keep: it.keep }], 'use' + id); }
  used(id) { const it = this.points.get(id); if (!it || it.done) return; it.done = true; it.on?.(); if (!it.keep) it.off(); }
  /** 補給接回來的人。分成幾封送，n 是第幾封，end 是最後一封 */
  sync() { let a = [], n = 0, size = 0; const put = end => { this.emit({ k: 'sync', i: this.stage, n: n++, end, a }); a = []; size = 0; }; const down = (this.g.level.trees?.t ?? []).flatMap((t, i) => t.down ? [[i, ...t.dir.map(v => Math.round(v * 100) / 100)]] : []), L = [...this.book.values()]; if (down.length) L.unshift(['trees', [down]]); for (const x of L) { const s = bytes(x); if (a.length && size + s > 1500) put(false); a.push(x); size += s; } put(true); }
  on(e, late) {
    this.aides.get(e.id)?.hear(e); if (e.k !== 'sync') return super.on(e, late); if (this.lead) return; if (!e.n) { for (const it of [...this.points.values()]) it.off(); this.points.clear(); this.reach(e.i); }
    this.replay = true; super.on({ k: 'do', a: e.a }); this.replay = false; if (e.end && !this.met) { this.met = true; const g = this.g, p = g.player, at = g.def.stages[this.stage].spawn; if (!p.dead && this.away(at)) p.spawn(...this.beside(at)); }   // 出生點可能被腳本改過
  }
  burst(n) { super.burst(n); if (this.lead) this.book.set('burnt' + n, ['burnt', [n]]); }
  /** 任務腳本走到新的檢查點 */
  checkpoint(i) { this.emit({ k: 'cp', i }); this.reach(i); }
  won() { this.emit({ k: 'win' }); }
  /** 自己打了一發火箭彈、炸在哪裡 */
  rocket(q) { q.no = ROCKET + ++this.nades; this.send({ k: 'nade', n: q.no, o: q.p.toArray().map(r3), v: q.d.toArray().map(r3) }); }
  landed(q) { this.send({ k: 'boom', n: q.no, p: q.p.toArray().map(r3) }); }
  /** 結尾的過場：鏡頭不還給玩家，倒著的人也看完；隊友的身體先不畫 */
  finale() { const g = this.g, p = g.player; this.fin = this.dir.solo = true; if (p.dead) { p.dead = false; this.fell = null; this.hud.fallen(false); g.audio.setMuffle(0); } p.hp = 100; for (const q of this.dir.mates) q.t.root.visible = false; }
  watch() { if (!this.fin) super.watch(); }
  free() { if (!this.fin) super.free(); }
  resume(m) { if (m.ep !== this.ep) this.wipe({ ep: m.ep, i: m.stage }); else { this.emit({ k: 'cp', i: this.stage }); this.sync(); } }
  // ------------------------------------------------------------ 兩邊都一樣
  /** 記下現在的彈藥；落後太遠的帶過來。倒地的人由伺服器叫回來 */
  reach(i) {
    if (i === this.stage) return; const g = this.g, p = g.player, at = g.def.stages[i].spawn; this.stage = i; for (const k of this.temp) this.book.delete(k); this.temp.clear(); if (!this.lead && g.mission) g.mission.stage = i; this.keep(); g.audio.play('st_checkpoint'); g.hud.toast('到達檢查點', 1.8); if (p.dead) return;
    if (this.away(at)) { p.spawn(...this.beside(at)); g.fade = 0; g.e.first = true; g.hud.toast('跟上隊友', 2.2); }
  }
  away(at) { const p = this.g.player.pos, q = this.g.nav.path(p.x, p.z, at[0], at[1]); return (q ? q.length_ : 99) > FAR; }
  spawn() { super.spawn(this.beside(this.g.def.stages[this.stage].spawn)); }
  /** 全部的人都倒了，或房主重新整理：清場，回到檢查點。房主重新整理後演出的編號從頭算，演過的紀錄也要清掉 */
  wipe(e) {
    const g = this.g; this.fin = this.dir.solo = false; this.ep = e.ep; this.stage = e.i; if (g.mission) { g.mission.gen++; g.mission.cancel(); } this.aides.clear(); this.out.length = 0; this.book.clear(); this.temp.clear(); this.played.clear(); this.bar0 = this.pin0 = null; this.points.clear(); this.lamps.clear(); this.helps.clear(); this.mark = null; this.fell = null; this.free(); g.enter(this.place(), this.cp); this.hud.fallen(false); this.hud.banner('回到檢查點', g.def.stages[e.i].name); this.play0(e.i);
  }
  close() { this.fin = this.dir.solo = false; const M = this.g.mission; if (M) { M.gen++; M.cancel(); this.g.mission = null; } super.close(); }
}
