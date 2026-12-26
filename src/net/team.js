// 任務合作：兩個人打單人的章節。房主的裝置跑任務腳本和敵兵（lead.js），隊友照著演；倒地、救援、回檢查點由伺服器（server/team.mjs）管。
import { applyUpgrades } from '../game/upgrades.js';
import { CARBINE } from '../game/combat.js';
import { Match } from './match.js';
import { LeadDir } from './lead.js';
const FAR = 18;   // 換檢查點時，離新的檢查點超過這麼遠（要走的公尺數）就直接帶過去

export class Team extends Match {
  /** 房主斷線又接回來時不會重建，走 resume */
  begin(m) { this.lead = m.lead === this.me; this.ep = m.ep; this.stage = m.stage; this.nid = 0; this.uid = 0; this.out = []; this.book = new Map(); this.points = new Map(); this.held = false; this.mark = null; }
  director() { return this.lead ? new LeadDir(this.g, this) : super.director(); }
  place() { return this.beside(this.g.def.stages[this.stage].spawn); }
  refit(first) { const g = this.g, c = g.combat; if (first) c.reset(applyUpgrades(CARBINE, g.save.ups, g.player)); else c.restore(c.snapshot()); }
  start() { this.keep(); if (this.lead) this.g.script(this.stage); }
  /** 兩個人不要站在同一點 */
  beside([x, z, yaw]) { const N = this.g.nav, a = yaw * Math.PI / 180; if (!this.lead) for (const [s, b] of [[.8, 0], [-.8, 0], [0, .9], [.6, .7], [-.6, .7]]) { const X = x + Math.cos(a) * s + Math.sin(a) * b, Z = z - Math.sin(a) * s + Math.cos(a) * b; if (N.walkable(X, Z) && N.clear(x, z, X, Z)) return [X, Z, yaw]; } return [x, z, yaw]; }
  keep() { const g = this.g; this.cp = { c: g.combat.snapshot(), taken: [...g.taken], intel: g.stats.intel }; }
  // ------------------------------------------------------------ 房主 → 隊友
  emit(e) { this.out.push(e); }
  /** 跟著自己的位置一起送：這一局的編號、敵兵、發生的事。一封裝不下的留到下一封 */
  tail() { if (!this.lead) return []; const rows = this.dir.rows(), ev = []; let n = rows.length * 78; while (this.out.length && ((n += JSON.stringify(this.out[0]).length) < 3400 || !ev.length)) ev.push(this.out.shift()); return [this.ep, rows, ev]; }
  /** 腳本做的事，隊友那邊也做一次。會留在畫面上的（目標、音樂、互動點）另外記著，給中途接回來的人補 */
  share(f, a, key) { const x = [f, JSON.parse(JSON.stringify(a))]; if (key) this.book.set(key, x); this.emit({ k: 'do', a: [x] }); }
  /** 互動點兩邊都放，誰按都算 */
  point(it) { const id = ++this.uid, off = it.off; this.points.set(id, it); it.off = () => { off(); if (this.points.delete(id)) { this.book.delete('use' + id); this.share('unuse', [id]); } }; this.share('use', [id, { at: it.at, r: it.r, label: it.label, hold: it.hold, near: it.near, keep: it.keep }], 'use' + id); }
  used(id) { const it = this.points.get(id); if (!it || it.done) return; it.done = true; it.on?.(); if (!it.keep) it.off(); }
  sync() { this.emit({ k: 'sync', i: this.stage, a: [...this.book.values()] }); }
  burst(n) { super.burst(n); if (this.lead) this.book.set('burnt' + n, ['burnt', [n]]); }
  /** 任務腳本走到新的檢查點 */
  checkpoint(i) { this.emit({ k: 'cp', i }); this.reach(i); }
  won() { this.emit({ k: 'win' }); }
  resume(m) { if (m.ep !== this.ep) this.wipe({ ep: m.ep, i: m.stage }); else { this.emit({ k: 'cp', i: this.stage }); this.sync(); } }
  // ------------------------------------------------------------ 兩邊都一樣
  /** 記下現在的彈藥；落後太遠的帶過來。倒地的人由伺服器叫回來 */
  reach(i) {
    if (i === this.stage) return; const g = this.g, p = g.player, at = g.def.stages[i].spawn; this.stage = i; this.keep(); g.audio.play('st_checkpoint'); g.hud.toast('到達檢查點', 1.8); if (p.dead) return;
    const q = g.nav.path(p.pos.x, p.pos.z, at[0], at[1]); if ((q ? q.length_ : 99) > FAR) { p.spawn(...this.beside(at)); g.fade = 0; g.e.first = true; g.hud.toast('跟上隊友', 2.2); }
  }
  spawn() { super.spawn(this.beside(this.g.def.stages[this.stage].spawn)); }
  /** 兩個人都倒了：清場，回到檢查點 */
  wipe(e) {
    const g = this.g; this.ep = e.ep; this.stage = e.i; if (this.lead && g.mission) { g.mission.gen++; g.mission.cancel(); } this.out.length = 0; this.book.clear(); this.points.clear(); this.helps.clear(); this.mark = null; this.fell = null; this.free(); g.enter(this.place(), this.cp); this.hud.fallen(false); this.hud.banner('回到檢查點', g.def.stages[e.i].name); if (this.lead) g.script(e.i);
  }
  close() { const M = this.g.mission; if (M) { M.gen++; M.cancel(); this.g.mission = null; } super.close(); }
}
