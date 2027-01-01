// 敵兵走路會不會卡住：用真正的走路程式，在每一關挑起點終點走（固定亂數，改程式前後可以走同一批路線來比）。
// 用法：node tools/test/walk.mjs [關卡 …] [--n=500] [--seed=1] [--speed=3.7]
import { Sim } from '../../server/sim.mjs';
const ids = process.argv.slice(2).filter(a => !a.startsWith('--')), T = +(process.argv.find(a => a.startsWith('--n='))?.slice(4) || 500), SEED = +(process.argv.find(a => a.startsWith('--seed='))?.slice(7) || 1), SPD = +(process.argv.find(a => a.startsWith('--speed='))?.slice(8) || 3.7); let fail = 0;
const seeded = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
for (const id of ids.length ? ids : ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'm0', 'm1']) {
  const s = await Sim.open(id), N = s.nav, R = seeded(SEED), spot = () => { for (;;) { const k = R() * N.free.length | 0; if (N.free[k] && N.mains.has(N.area[k])) { const x = N.cx(k % N.w) + (R() - .5) * .23, z = N.cz(Math.floor(k / N.w)) + (R() - .5) * .23; return [x, z]; } } };
  const f = s.dir.spawn({ kind: 'rifle', x: 0, z: 0, yaw: 0, awake: true }); let n = 0, bad = 0, slow = 0; const at = {};
  while (n < T) { const [ax, az] = spot(), [bx, bz] = spot(); f.pos.set(ax, N.height(ax, az), az); f.vel.set(0, 0, 0); f.stun = 0; if (!f.go(bx, bz)) continue; const L = f.path.length_; if (L > 40) continue; n++; let t = 0; const max = L / SPD * 1.8 + 3; while (f.path && t < max) { f.move(1 / 30, SPD); t += 1 / 30; } const left = Math.hypot(f.pos.x - bx, f.pos.z - bz); if (f.path || left > .6) { bad++; const k = `${Math.round(f.pos.x)},${Math.round(f.pos.z)}`; at[k] = (at[k] || 0) + 1; } else if (t > L / SPD * 1.4 + 1.5) slow++; }
  console.log(`${id}　${n} 趟，沒走到 ${bad}，繞路或停頓 ${slow}`, bad ? JSON.stringify(at).slice(0, 200) : ''); if (bad > n * .004) fail++; s.close();
}
process.exit(fail ? 1 : 0);
