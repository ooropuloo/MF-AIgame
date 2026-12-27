// 對戰的重生點會不會抽到別人旁邊：四人開場、混戰中輪流重生各跑幾百次，量離最近的人多遠、看不看得到。
// 用法：node tools/test/place.mjs [地圖] [--n=400]
import { Sim, Seat } from '../../server/sim.mjs'; import { Duel } from '../../server/duel.mjs';
const a = process.argv.slice(2), id = a.find(x => !x.startsWith('--')) || 'm1', N = +(a.find(x => x.startsWith('--n='))?.slice(4) || 400), S = await Sim.open(id), def = (await import(`../../src/game/levels/${id}.js`)).default; let bad = 0;
const look = (P, me) => { const c = S.none.cam.clone(); let d = 99, see = 0; for (const p of P) { if (p === me || p.dead) continue; d = Math.min(d, Math.hypot(p.seat.pos.x - me.seat.pos.x, p.seat.pos.z - me.seat.pos.z)); c.copy(me.seat.pos); c.y += 1.5; if (S.world.sees(p.seat.cam, c, .1)) see++; } return [d, see]; };
const run = (name, f) => { const D = []; let see = 0; f((d, s) => { D.push(d); see += s; }); D.sort((x, y) => x - y); const ok = D[0] > 6 && see <= D.length * .02; if (!ok) bad++; console.log(`${ok ? '通過' : '失敗'}　${name}：${D.length} 次，離最近的人 最少 ${D[0].toFixed(1)}、中位 ${D[D.length >> 1].toFixed(1)} 公尺，一出生就被看到 ${see} 次`); };
const four = () => { const P = [1, 2, 3, 4].map(i => ({ id: i, dead: false, seat: new Seat(i) })), room = { players: new Map(P.map(p => [p.id, p])), active: () => P, put() {} }; return [P, new Duel(room, S, def)]; };
const stand = (p, at) => p.seat.put([at[0], S.nav.height(at[0], at[1]), at[1], 0, 0, 0, 0], performance.now());
run('四人同時進場', put => { for (let i = 0; i < N; i++) { const [P, g] = four(), at = P.map(p => [p, g.join(p).at]); for (const [p, q] of at) stand(p, q); for (const p of P) put(...look(P, p)); } });
run('兩人同時重生', put => { const spot = () => { for (;;) { const x = S.nav.x0 + Math.random() * S.nav.w * .25, z = S.nav.z0 + Math.random() * S.nav.h * .25; if (S.nav.walkable(x, z)) return [x, z]; } }; for (let i = 0; i < N; i++) { const [P, g] = four(); for (const p of P) { g.join(p); stand(p, spot()); } const A = P[0], B = P[1]; A.dead = B.dead = true; A.dead = false; const qa = g.place(A); B.dead = false; const qb = g.place(B); stand(A, qa); stand(B, qb); put(Math.hypot(qa[0] - qb[0], qa[1] - qb[1]), 0); } });
S.close(); process.exit(bad ? 1 : 0);
