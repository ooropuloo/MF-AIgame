// 任務合作：房主的任務腳本做了什麼，隊友這邊照做一次（內容由 team.js 的 share 送來）。
/** 隊友照做的事；只收這張表裡有的 */
export const DO = {
  say: (m, who, text, s, now) => { const h = m.g.hud; if (now) { h.q.length = 0; if (h.cur) h.cur.s = Math.min(h.cur.s, .05); } h.say(String(who), String(text), +s || undefined); },
  objective: (m, text, at) => m.g.setObjective(String(text), at),
  music: (m, n, f) => m.g.wantMusic(n, f ?? undefined),
  sound: (m, n, o) => m.g.audio.play(String(n), o ?? undefined),
  toast: (m, t, s) => m.g.hud.toast(String(t), +s || undefined),
  mark: (m, at) => m.g.mission.local().mark(at),
  boss: (m, t, k) => m.g.hud.boss(t ?? null, +k || 0),
  /** 演一段畫面（mission.js 的 show／scene／flash）；同一段不演兩次 */
  show: (m, id, name, a) => m.play(id, String(name), a),
  use: (m, id, o) => { m.points.get(id)?.off(); const u = m.g.items.addUse({ ...o, near: o.near ?? undefined, on: () => { u.k = 0; m.send({ k: 'use', id }); } }); m.points.set(id, u); },
  unuse: (m, id) => { m.points.get(id)?.off(); m.points.delete(id); },
  burnt: (m, n) => { const g = m.g.level.gates.get(n); if (g && !g.burnt) m.g.topple(n, 1, 0); },
};
