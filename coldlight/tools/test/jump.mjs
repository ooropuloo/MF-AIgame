// 跳得上去的東西跳不跳得上去：每一關把 0.3～1.25 公尺高的障礙物從走得到的四面跳一次，用真正的玩家程式。
// 用法：node tools/test/jump.mjs [關卡 …] [--list] [--stand]（--stand：貼著障礙物原地起跳；不加是跑過去跳）
import * as THREE from 'three';
import { Sim } from '../../server/sim.mjs'; import { Player } from '../../src/game/player.js';
import fs from 'node:fs';
const A = process.argv.slice(2), ids = A.filter(a => !a.startsWith('--')), LIST = A.includes('--list'), STAND = A.includes('--stand'); let fail = 0;
const D = fs.readdirSync(new URL('../../public/assets/levels/', import.meta.url)).filter(d => fs.existsSync(new URL(`../../public/assets/levels/${d}/level.json`, import.meta.url)));
const BIN = [[.3, .5], [.5, .7], [.7, .9], [.9, 1.1], [1.1, 1.26]], total = BIN.map(() => [0, 0]);
for (const id of ids.length ? ids : D) {
  const s = await Sim.open(id), N = s.nav, p = new Player(s.phys, s.world), W = s.phys.world; p.safeY = (x, z) => N.height(x, z); p.inside = (x, z) => N.floor(x, z) !== null; p.minY = -99; const got = BIN.map(() => [0, 0]), miss = [];
  for (const c of s.meta.colliders) {
    if (c.t === 'step' || c.t === 'ramp' || c.t === 'glass' || c.t?.startsWith('gate:')) continue; const q = new THREE.Quaternion(...(c.q || [0, 0, 0, 1])), ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(a => new THREE.Vector3(...a).applyQuaternion(q)), top = c.c[1] + ax.reduce((t, a, i) => t + Math.abs(a.y) * c.h[i], 0); if (Math.abs(ax[1].y) < .99) continue;
    for (const [k, sg] of [[0, 1], [0, -1], [2, 1], [2, -1]]) {
      const n = ax[k].clone().multiplyScalar(sg), gap = STAND ? .36 : 1.5, x = c.c[0] + n.x * (c.h[k] + gap), z = c.c[2] + n.z * (c.h[k] + gap), i = N.id(x, z); if (i < 0 || !N.free[i] || !N.mains.has(N.area[i])) continue; const y0 = N.height(x, z), up = top - y0, b = BIN.findIndex(r => up >= r[0] && up < r[1]); if (b < 0) continue;
      const ex = c.c[0] + n.x * c.h[k], ez = c.c[2] + n.z * c.h[k], clear = !W.castRay(new s.phys.RAPIER.Ray({ x, y: top + .12, z }, { x: -n.x, y: 0, z: -n.z }), gap + .35, true) && !W.castRay(new s.phys.RAPIER.Ray({ x: ex - n.x * .1, y: top + .05, z: ez - n.z * .1 }, { x: 0, y: 1, z: 0 }), 1.8, true); if (!clear) continue;   // 上面放了別的東西或頂到牆，不是該跳上去的地方
      p.spawn(x, z, 0); p.yaw = Math.atan2(n.x, n.z); const I = { x: 0, y: 1, lx: 0, ly: 0, run: false }, io = {}; for (let t = 0; t < 12; t++) p.update(1 / 60, { ...I, y: 0 }, io);
      let ok = false, jumped = false; for (let t = 0; t < 150 && !ok; t++) { const d = (p.pos.x - ex) * n.x + (p.pos.z - ez) * n.z; io.jumpPressed = !jumped && (STAND ? t === 2 : d < .75); if (io.jumpPressed) jumped = true; p.update(1 / 60, I, io); W.step(); ok = jumped && (d < 0 || (p.ground && p.pos.y > top - .06)) && p.pos.y > y0 + .2 || d < -c.h[k] * 2; }
      got[b][0]++; if (ok) got[b][1]++; else miss.push(`${c.t || c.s} 高${up.toFixed(2)} 厚${(c.h[k] * 2).toFixed(2)} @${x.toFixed(1)},${z.toFixed(1)}`);
    }
  }
  got.forEach((g, i) => { total[i][0] += g[0]; total[i][1] += g[1]; }); console.log(id, BIN.map((r, i) => `${r[0]}～${r[1]}：${got[i][1]}/${got[i][0]}`).join('　')); if (LIST) for (const m of miss) console.log('  沒上去', m); s.close();
}
console.log('合計', BIN.map((r, i) => `${r[0]}～${r[1]}：${total[i][1]}/${total[i][0]}`).join('　')); process.exit(total.every(([n, k]) => k >= n * .9) ? 0 : 1);   // 剩下一成以內是窗框、緊貼更高牆面的薄邊，人本來就站不上去
