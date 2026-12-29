// 對戰的電腦對手：快轉跑整場（不開連線、不開瀏覽器）。看會不會走、會不會打、會不會卡住，三種難度有沒有差，炸藥和法術傷不傷得到。
// node tools/test/rival.mjs [地圖代號] [每種場數]
import * as THREE from 'three'; import { Sim, Seat } from '../../server/sim.mjs'; import { Duel } from '../../server/duel.mjs'; import { ruleOf, F } from '../../src/net/proto.js'; import M1 from '../../src/game/levels/m1.js'; import S1 from '../../src/game/levels/s1.js';
let bad = 0; const ok = (c, t) => { console.log(`${c ? '通過' : '失敗'}　${t}`); if (!c) bad++; }, DEF = { m1: M1, s1: S1 }, avg = L => L.length ? L.reduce((a, b) => a + b, 0) / L.length : 0;
async function make(id, bots, diff, human) {
  const def = DEF[id], sim = await Sim.open(id, def.open), P = new Map(), room = { diff, players: P, active: () => [...P.values()], cast() {}, put(p, at) { p.dead = false; p.ai?.reset(at); p.at = at; p.hp = 100; p.born = G.time; } }, G = new Duel(room, sim, def); const mk = (id, bot) => { const p = { id, bot, seat: new Seat(id), loaded: true, ws: 1, name: String(id), hp: 100 }; P.set(id, p); const o = G.join(p); p.at = o.at; return p; };
  const H = human ? mk(1, false) : null, B = Array.from({ length: bots }, (_, i) => mk(4 - i, true)); return { def, sim, G, H, B, P };
}
/** 真人：站在重生點（crouch 0）不動，挨打照裝置那邊的規則扣血、回血 */
async function run(id, bots, diff, human) {
  const { sim, G, H, B, P } = await make(id, bots, diff, human), st = { 走: 0, 卡: 0, 開槍: 0, 換彈: 0, 站著: 0 }, prev = B.map(b => b.ai.pos.clone()), stuck = B.map(() => 0), T0 = performance.now(), lives = []; let t = 0, calm = 0, slow = 0;
  while (!G.done && t < 400) { if (H && !H.dead) { const [x, z] = H.at; H.s = [x, sim.nav.height(x, z), z, 0, 0, 0, F.GROUND, 0, H.hp]; H.seat.put(H.s, performance.now()); H.seat.speed = 0; if ((calm += 1 / 30) > 4.2) H.hp = Math.min(100, H.hp + .8); }
    const k = performance.now(); G.step(1 / 30); slow = Math.max(slow, performance.now() - k); t += 1 / 30; for (const e of sim.out) { if (e.k === 'ow' && H && e.to === 1 && !H.dead) { H.hp -= e.d; calm = 0; if (H.hp <= 0) { lives.push(G.time - (H.born ?? 0)); G.down(H, { by: e.by, part: e.part }); H.seat.dead = true; } } if (e.k === 'pact' && e.a === 'reload') st.換彈++; } sim.out.length = 0; for (const p of P.values()) p.seat.dead = p.dead;
    for (const [i, b] of B.entries()) { const d = b.ai.pos.distanceTo(prev[i]); if (d < 1) st.走 += d; stuck[i] = b.ai.path && !b.dead && d < .002 ? stuck[i] + 1 / 30 : 0; if (stuck[i] > 3) { st.卡++; stuck[i] = 0; } prev[i].copy(b.ai.pos); if (b.ai.crouch < .4) st.站著++; } if (performance.now() - T0 > 25e3) break; }
  st.站著 = +(st.站著 / B.length / (t * 30)).toFixed(2); st.開槍 = B.reduce((n, b) => n + b.ai.shots, 0); const s = [...P.values()].map(p => [p.id, p.score.k, p.score.h, p.score.d]); sim.close(); return { ...st, 走: Math.round(st.走), 秒: Math.round(t), 分數: B.map(b => b.score.k), 爆頭: B.reduce((n, b) => n + b.score.h, 0), 真人撐: +avg(lives).toFixed(1), 真人倒: H?.score.d, 最慢: +slow.toFixed(1), 真快: Math.round(t * 1000 / (performance.now() - T0)), end: !!G.done, s };
}
const maps = DEF[process.argv[2]] ? [process.argv[2]] : ['m1', 's1'], N = +process.argv[3] || 2;
for (const id of maps) {
  const R = {}; for (const diff of ['easy', 'normal', 'hard']) { const L = R[diff] = []; for (let i = 0; i < N; i++) { const r = await run(id, 1, diff, true); L.push(r); console.log(`── ${id} 站著不動的真人對電腦 1 位 ${diff}`, JSON.stringify(r)); } } const live = d => avg(R[d].map(r => r.真人撐)), hits = d => avg(R[d].map(r => r.真人倒 / r.秒 * 60)); ok(Object.values(R).flat().every(r => r.走 > 15 && !r.卡 && r.真人倒 > 0), `${id} 會走、會打、沒有卡住`); console.log(`── ${id} 打倒站著不動的真人（每分鐘 ${['easy', 'normal', 'hard'].map(d => hits(d).toFixed(1)).join('／')}），真人平均撐：新兵 ${live('easy').toFixed(1)} 秒、老兵 ${live('normal').toFixed(1)} 秒、冷光 ${live('hard').toFixed(1)} 秒`);
  let e = 0, h = 0; for (let i = 0; i < N; i++) { const { sim, G, B } = await make(id, 2, 'easy', false); B[1].ai.level = 'hard'; while (!G.done) { G.step(1 / 30); sim.out.length = 0; for (const b of B) b.seat.dead = b.dead; } e += B[0].score.k; h += B[1].score.k; sim.close(); } ok(h > e * 1.3, `${id} 新兵對冷光 ${N} 場，比分 ${e}：${h}`);
  const r = await run(id, 4, 'normal', false); console.log(`── ${id} 四位電腦互打`, JSON.stringify(r)); ok(r.end && r.分數.every(k => k > 0) && !r.卡, `${id} 電腦會互打，每個都有得分，打得完`); ok(r.最慢 < 60, `${id} 一格最慢 ${r.最慢} 毫秒`);
}
{ // 炸藥與法術
  const { G, B: [b], H, sim } = await make('m1', 1, 'easy', true), quiet = s => { for (let i = 0; i < s * 30; i++) { G.time += 1 / 30; G.cast(1 / 30, [b]); } }, fresh = () => { b.dead = b.seat.dead = false; b.ai.back(100); b.guard = 0; G.spells = []; b.sick = null; }; G.wait = 0; fresh(); const at = b.ai.pos.toArray(), near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => [at[0] + x, at[1], at[2] + z]).find(q => sim.nav.walkable(q[0], q[2]));
  G.blast(H, near); ok(b.ai.hp < 70 || b.dead, `手榴彈炸得到（剩 ${Math.round(b.ai.hp)}）`); fresh(); G.blast(H, [at[0] + 12, at[1], at[2]]); ok(b.ai.hp === 100, '遠的炸不到'); fresh(); const k = H.score.k; G.spell(H, { k: 'met', p: at }); quiet(8); ok(b.dead && H.score.k === k + 1, '隕石打得倒，分數記給放的人'); for (const el of [0, 1, 2, 3]) { fresh(); G.spell(H, { k: 'hyd', p: near, el }); quiet(6); ok(b.ai.hp < 80 || b.dead, `多頭蛇 ${'火毒冰電'[el]} 打得到（6 秒剩 ${Math.round(b.ai.hp)}）`); }
  fresh(); b.guard = 1; G.blast(H, near); ok(b.ai.hp === 100, '重生保護中炸不到'); fresh(); G.hit(H, { to: b.id, part: 'head', b: 0 }); ok(b.ai.hp === 52, `手術教室爆頭扣 48（剩 ${b.ai.hp}）`); sim.close();
}
console.log(bad ? `有 ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
