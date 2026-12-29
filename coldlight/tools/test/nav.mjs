// 導航檢查：node tools/test/nav.mjs <level> [--map] [--from=x,z]　印出地圖、連通區，並確認關鍵點互相走得到
import fs from 'node:fs'; import { Nav } from '../../src/game/nav.js';
const lv = process.argv[2] || 'l1', M = JSON.parse(fs.readFileSync(new URL(`../../public/assets/levels/${lv}/level.json`, import.meta.url), 'utf8')), n = new Nav(M); let s = '';
for (let j = 0; j < n.h; j += 1) { let r = ''; for (let i = 0; i < n.w; i++) { const k = j * n.w + i; r += n.free[k] ? (n.mains.has(n.area[k]) ? '.' : 'o') : ' '; } s += r.replace(/\s+$/, '') + '\n'; } if (process.argv.includes('--map')) console.log(s);
console.log('格數', n.free.reduce((a, b) => a + b, 0), '區塊', n.areaSize.filter(x => x > 12).length, '主區', n.areaSize[n.main]);
const P = Object.fromEntries(Object.entries(M.rooms).map(([k, r]) => [k, [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]])), t0 = performance.now(), S = process.argv.find(x => x.startsWith('--from='))?.slice(7).split(',').map(Number) || Object.values(P)[0]; let bad = 0;
for (const [k, p] of Object.entries(P)) { const q = n.path(S[0], S[1], p[0], p[1]), c = n.nearest(p[0], p[1]); console.log(k, q ? `${q.length_.toFixed(1)} m ${q.length} 點` : p === P[Object.keys(P)[0]] ? '起點' : '走不到', c < 0 ? '' : n.mains.has(n.area[c]) ? '' : '（小區塊）'); if (!q && k !== Object.keys(P)[0]) bad++; }
console.log('平均', ((performance.now() - t0) / Object.keys(P).length).toFixed(2), 'ms'); process.exit(bad ? 1 : 0);
