// 任務合作：房主的任務腳本做了什麼，隊友這邊照做一次（內容由 team.js 的 share 送來）。
/** 隊友照做的事；只收這張表裡有的 */
export const DO = {
  say: (m, who, text, s) => m.g.hud.say(String(who), String(text), +s || undefined),
  objective: (m, text, at) => m.g.setObjective(String(text), at),
  music: (m, n, f) => m.g.wantMusic(n, f ?? undefined),
  sound: (m, n, o) => m.g.audio.play(String(n), o ?? undefined),
  toast: (m, t, s) => m.g.hud.toast(String(t), +s || undefined),
  use: (m, id, o) => { m.points.get(id)?.off(); const u = m.g.items.addUse({ ...o, near: o.near ?? undefined, on: () => { u.k = 0; m.send({ k: 'use', id }); } }); m.points.set(id, u); },
  unuse: (m, id) => { m.points.get(id)?.off(); m.points.delete(id); },
  burnt: (m, n) => { const g = m.g.level.gates.get(n); if (g && !g.burnt) m.g.topple(n, 1, 0); },
};
