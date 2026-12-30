import * as THREE from 'three';
import { SHOW } from './levels/common.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
class Cancelled extends Error {}
/**
 * 任務腳本：每一關是一串階段（async 函式），一個階段＝一個檢查點。
 * 死亡重來時從目前階段重跑，舊腳本裡還在等的 until／sleep 全部作廢。
 */
export class Mission {
  constructor(g, def) { this.g = g; this.def = def; this.waits = []; this.stage = 0; this.gen = 0; this.time = 0; this.items = []; this.done = false; this.flags = {}; this.hits = new Map(); }
  async run(stage = 0) {
    const gen = ++this.gen; this.cancel(); this.stage = stage; const alive = () => { if (gen !== this.gen) throw new Cancelled(); }; const m = this.ctx = this.make(alive);
    try { for (let i = stage; i < this.def.stages.length; i++) { this.stage = i; if (i > stage || stage === 0) this.g.saveCheckpoint(i); this.g.setCheckpointLabel?.(this.def.stages[i].name); await this.def.stages[i].run(m, { fresh: i > stage || stage === 0, resumed: i === stage && stage > 0 }); alive(); } this.done = true; this.g.complete(); } catch (e) { if (!(e instanceof Cancelled)) throw e; }
  }
  cancel() { this.hits.clear(); this.g.hud.boss?.(null); this.waits.length = 0; for (const i of this.items) i.off?.(); this.items.length = 0; }
  tick(dt) { this.time += dt; for (const w of [...this.waits]) { w.t += dt; let r; if ((w.max && w.t >= w.max) || (r = w.fn(w.t))) { const i = this.waits.indexOf(w); if (i >= 0) this.waits.splice(i, 1); w.ok(r ?? true); } } }
  /** 演畫面用的一套：不再往隊友那邊送。late：補演已經發生過的事，直接跳到最後的樣子，不出聲也不等 */
  local(late = false) { const gen = this.gen, c = this.quiet ??= {}; if (c.gen !== gen) { const alive = () => { if (gen !== this.gen) throw new Cancelled(); }; c.gen = gen; c.now = this.make(alive, { quiet: true }); c.now.now = c.now; c.late = { ...this.make(alive, { quiet: true }), late: true, now: c.now, sleep: () => c.now.until(() => true), sound() {}, say() {}, toast() {} }; } return late ? c.late : c.now; }
  /** 沒有人在等的畫面：重來時會丟出 Cancelled，不用處理 */
  play(name, a, late) { const f = Object.hasOwn(this.def.show ?? {}, name) ? this.def.show[name] : Object.hasOwn(SHOW, name) ? SHOW[name] : null; if (!f) throw new Error('沒有這個畫面：' + name); const r = f(this.local(late), ...a); r?.catch?.(() => {}); return r; }
  make(alive, { quiet = false } = {}) {
    const g = this.g, M = this, N = () => quiet ? null : g.match, crew = () => { const L = g.dir.party; return L?.length ? L : [g.player]; }, any = f => (g.dir.party ?? [g.player]).some(f), put = o => { const it = g.addUse({ near: .95, ...o }); M.items.push(it); N()?.point(it); return it; }, wait = (fn, max) => new Promise(ok => M.waits.push({ fn, ok, t: 0, max })).then(r => { alive(); return r; }), show = keep => (name, ...a) => { alive(); N()?.show(name, a, keep); return M.play(name, a); };
    return {
      g, flags: M.flags, until: wait, sleep: s => wait(t => t >= s),
      /** 規則由這一邊決定（單人，或任務合作的房主）；隊友那邊只演畫面 */
      own: !g.match || !!g.match.lead, get pair() { return !!g.dir.pair; },
      /** 有沒有人符合。兩個人玩的時候，任何一個走到就算 */
      any, zone: (x0, z0, x1, z1) => any(({ pos: p }) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1),
      /** 還站著的人（全倒時給自己）；離某一點最近的那個 */
      get party() { return crew(); }, near: (x, z) => crew().reduce((a, b) => Math.hypot(b.pos.x - x, b.pos.z - z) < Math.hypot(a.pos.x - x, a.pos.z - z) ? b : a),
      /** 畫面上的事，兩邊各演一次，內容在關卡的 show 或 common.js 的 SHOW。show 留到重來為止，scene 留到下一個檢查點，flash 演完就算（中途接回來的人不補） */
      show: show('all'), scene: show('stage'), flash: show(''), gate: (n, o) => show('all')('gate', n, o),
      spawn: o => { const f = g.dir.spawn(o); g.dir.bolster?.([o]); return f; }, group: (group, list) => { const L = list.map(o => ({ group, ...o })), R = L.map(o => g.dir.spawn(o)); g.dir.bolster?.(L); return R; }, dead: (group, left = 0) => wait(() => g.dir.alive(group) <= left), alive: group => g.dir.alive(group),
      /** now：插隊，還沒講完的字幕清掉 */
      say: (who, text, s, now) => { alive(); N()?.share('say', [who, text, s, now]); const h = g.hud; if (now) { h.q.length = 0; if (h.cur) h.cur.s = Math.min(h.cur.s, .05); } return h.say(who, text, s); },
      objective: (text, at, o) => { alive(); N()?.share('objective', [text, at], 'goal'); g.setObjective(text, at, o); }, music: (n, f) => { N()?.share('music', [n, f], 'music'); g.wantMusic(n, f); }, sound: (n, o) => { N()?.share('sound', [n, o]); return g.audio.play(n, o); }, toast: (t, s) => { N()?.share('toast', [t, s]); g.hud.toast(t, s); },
      /** 只移動目標標記（[x, y, z]，null 是拿掉），不重播提示音 */
      mark: at => { N()?.pin(at); g.goal = at ? V(...at) : null; if (g.match) g.match.mark = g.goal; },
      /** 可動件被子彈或爆炸打到時呼叫 fn(傷害, 命中點, 方向)；給 null 就不再管，換檢查點也會自動清掉 */
      onHit: (name, fn) => { if (fn) M.hits.set(name, fn); else M.hits.delete(name); }, boss: (name, k) => { N()?.bar(name, k); g.hud.boss(name, k); },
      /** 可互動物件：按住 hold 秒觸發。任務用的走近就會出現提示，不必剛好看著它。 */
      use: put, used: o => { const it = put(o); return wait(() => it.done).then(() => { it.off(); }); }, pickup: show('stage').bind(null, 'pickup'),
      /** 掛著的東西掉下來砸人；檢查點存的進度 */
      drop: show('all').bind(null, 'drop'), get cp() { return g.match ? g.match.cp : g.cp; }, done: async p => { await p; alive(); },
    };
  }
}
