import * as THREE from 'three';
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
  make(alive) {
    const g = this.g, M = this, N = () => g.match, any = f => (g.dir.party ?? [g.player]).some(f), put = o => { const it = g.addUse({ near: .95, ...o }); M.items.push(it); N()?.point(it); return it; }, wait = (fn, max) => new Promise(ok => M.waits.push({ fn, ok, t: 0, max })).then(r => { alive(); return r; });
    return {
      g, flags: M.flags, until: wait, sleep: s => wait(t => t >= s), 
      /** 有沒有人符合。兩個人玩的時候，任何一個走到就算 */
      any, zone: (x0, z0, x1, z1) => any(({ pos: p }) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1),
      spawn: o => { const f = g.dir.spawn(o); g.dir.bolster?.([o]); return f; }, group: (group, list) => { const L = list.map(o => ({ group, ...o })), R = L.map(o => g.dir.spawn(o)); g.dir.bolster?.(L); return R; }, dead: (group, left = 0) => wait(() => g.dir.alive(group) <= left), alive: group => g.dir.alive(group),
      say: (who, text, s) => { alive(); N()?.share('say', [who, text, s]); return g.hud.say(who, text, s); }, objective: (text, at, o) => { alive(); N()?.share('objective', [text, at], 'goal'); g.setObjective(text, at, o); }, music: (n, f) => { N()?.share('music', [n, f], 'music'); g.wantMusic(n, f); }, sound: (n, o) => { N()?.share('sound', [n, o]); return g.audio.play(n, o); }, toast: (t, s) => { N()?.share('toast', [t, s]); g.hud.toast(t, s); },
      /** 可動件被子彈或爆炸打到時呼叫 fn(傷害, 命中點, 方向)；換檢查點自動清掉 */
      onHit: (name, fn) => { M.hits.set(name, fn); }, drop: (name, o) => g.dropGate(name, o), boss: (name, k) => g.hud.boss(name, k),
      /** 可互動物件：按住 hold 秒觸發。任務用的走近就會出現提示，不必剛好看著它。 */
      use: put, used: o => { const it = put(o); return wait(() => it.done).then(() => { it.off(); }); }, pickup: o => g.addPickup(o), done: async p => { await p; alive(); },
    };
  }
}
