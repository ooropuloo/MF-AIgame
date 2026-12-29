// 多人地圖的點位與平衡檢查：node tools/test/mpmap.mjs m1 [--as=m0] [--spots] [--clip]
// 視線用實際看得到的三角形算（玻璃、紙張不算），走路用遊戲的導航格，站不站得直用碰撞盒對膠囊。
// --clip 多跑約一分鐘：每個站得到的位置，看眼睛會不會插進沒有碰撞盒的東西裡。手工拼的家具最容易漏，角落截圖不一定拍得到。
import fs from 'node:fs'; import zlib from 'node:zlib'; import * as THREE from 'three'; import { MeshBVH } from 'three-mesh-bvh'; import { Nav } from '../../src/game/nav.js';
const id = process.argv[2] || 'm1', as = process.argv.find(a => a.startsWith('--as='))?.slice(5) || id, dir = new URL(`../../public/assets/levels/${as}/`, import.meta.url);
const M = JSON.parse(fs.readFileSync(new URL('level.json', dir), 'utf8')), L = (await import(`../../src/game/levels/${id}.js`)).default, N = new Nav(M), pvp = !!L.spawns; L.spawns ??= []; let bad = 0;   // 沒有 spawns 就是只給守點用的地圖，對戰才要的幾項不查
const X = Object.values(M.rooms), lo = k => Math.floor(Math.min(...X.map(r => r[k + 0]))), hi = k => Math.ceil(Math.max(...X.map(r => r[k + 1])));
const say = (ok, ...a) => { if (!ok) bad++; console.log(ok ? '  ✓' : '  ✗', ...a); }, f1 = v => v.toFixed(1), pct = v => (v * 100).toFixed(0) + '%';
// ---- 可見三角形
const raw = zlib.gunzipSync(fs.readFileSync(new URL('geo.bin.gz', dir))), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), pos = [], idx = []; let nv = 0;
for (const g of M.geo) {
  if (['glass', 'paper', 'tube', 'tube_on', 'plasterloose'].includes(g.mat)) continue; const q = new Uint16Array(buf, g.p, g.nv * 4), I = g.i32 ? new Uint32Array(buf, g.i, g.ni) : new Uint16Array(buf, g.i, g.ni), b = g.box;
  for (let k = 0; k < g.nv; k++) for (let a = 0; a < 3; a++) pos.push(b[a] + q[k * 4 + a] / 65535 * (b[a + 3] - b[a])); for (const i of I) idx.push(i + nv); nv += g.nv;
}
const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); G.setIndex(idx); const bvh = new MeshBVH(G), ray = new THREE.Ray();
const sees = (a, b) => { ray.origin.set(...a); ray.direction.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const d = ray.direction.length(); ray.direction.divideScalar(d); const h = bvh.raycastFirst(ray, THREE.DoubleSide); return !h || h.distance > d - .02; };
const Y = (x, z) => N.height(x, z), eye = ([x, z], h = 1.62) => [x, Y(x, z) + h, z], room = (x, z) => Object.entries(M.rooms).find(([, r]) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)?.[0] || '門口', pit = n => /^A\d/.test(n);
// ---- 站得直：膠囊半徑 .29、高 1.74，腳下 .36 公尺以內的階面不算
const boxes = M.colliders.map(c => { const [x, y, z, w] = c.q || [0, 0, 0, 1]; return { ...c, inv: new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(x, y, z, w)).invert() }; });
const stands = ([x, z], glass = true) => { const y = Y(x, z); for (const c of boxes) { if (!glass && c.s === 'glass') continue; if (c.t === 'floor' || c.t === 'ceil') continue; for (let h = .40; h <= 1.45; h += .15) { const p = new THREE.Vector3(x - c.c[0], y + h - c.c[1], z - c.c[2]).applyMatrix4(c.inv), d = Math.hypot(...[p.x, p.y, p.z].map((v, i) => Math.max(0, Math.abs(v) - c.h[i]))); if (d < .29) return `碰到 ${c.t || '牆'}（${c.c.map(f1)}）`; } } return ''; };
const spots = [...L.coop.map((p, i) => ['合作站位 ' + (i + 1), p]), ...L.spawns.map((p, i) => ['重生點 ' + (i + 1), p]), ...L.entries.flatMap(e => e.at.map((p, i) => [`${e.name} ${i + 1}`, p, 1])), ...L.supply.map((p, i) => [`補給 ${i + 1} ${p[0]}`, [p[1], p[2]]]), ['守點中心', L.core]];
console.log(`【${as}】${L.title}　三角面 ${(M.geo.reduce((a, g) => a + g.ni, 0) / 3).toLocaleString()}　網格組 ${M.geo.length}　碰撞盒 ${M.colliders.length}　光照 ${M.lm.size}²、每公尺 ${M.lm.dens.toFixed(1)} 像素　geo ${(fs.statSync(new URL('geo.bin.gz', dir)).size / 1e6).toFixed(2)} MB`);
console.log('一、每個點都站得直、走得到守點中心');
for (const [n, p, foe] of spots) { const k = N.id(p[0], p[1]), w = N.free[k] && N.mains.has(N.area[k]), s = stands(p, !foe), q = N.path(p[0], p[1], ...L.core); if (!w || s || !q || process.argv.includes('--spots')) say(w && !s && q, n, room(p[0], p[1]), `(${p[0]}, ${p[1]})`, w ? '' : '不在可走的主區', s, q ? f1(q.length_) + ' m' : '走不到'); }
say(true, `共 ${spots.length} 點檢查完`);
console.log('二、入口'); const ent = L.entries.map(e => [e.name, e.at.reduce((a, p) => a + N.path(p[0], p[1], ...L.core).length_, 0) / e.at.length]); for (const [n, d] of ent) console.log(`    ${n} → 守點中心 ${f1(d)} m（跑步 ${f1(d / 5.5)} 秒）`); { const d = ent.map(e => e[1]), k = Math.max(...d) / Math.min(...d); say(k <= 1.6, `最遠／最近 ${k.toFixed(2)} 倍（上限 1.6）`); }
for (const e of L.entries) { let m = 9; e.at.forEach((a, i) => e.at.forEach((b, j) => { if (i < j) m = Math.min(m, Math.hypot(a[0] - b[0], a[1] - b[1])); })); if (m < .9) say(false, e.name, '站位太近', m.toFixed(2)); }
// ---- 地板取樣：場內可走的格子（前室除外），每 .5 公尺一點
const F = []; for (let x = lo('x'); x <= hi('x'); x += .5) for (let z = lo('z'); z <= hi('z'); z += .5) { const k = N.id(x, z); if (N.free[k] && N.mains.has(N.area[k]) && !pit(room(x, z))) F.push([x, z]); }
console.log(`三、對戰重生點（場內地板取樣 ${F.length} 點）`);
for (const [i, s] of L.spawns.entries()) { const a = eye(s), v = F.filter(p => sees(a, eye(p, 1.2))).length / F.length; let far = 0; for (const p of F) if (sees(a, eye(p, 1.4))) far = Math.max(far, Math.hypot(p[0] - s[0], p[1] - s[1])); const b = s[2] * Math.PI / 180, wall = [0, .6, -.6].every(o => { ray.origin.set(...a); ray.direction.set(Math.sin(b + o), 0, Math.cos(b + o)); const h = bvh.raycastFirst(ray, THREE.DoubleSide); return h && h.distance < 2.6; }), front = (() => { ray.origin.set(...a); ray.direction.set(-Math.sin(b), 0, -Math.cos(b)); return bvh.raycastFirst(ray, THREE.DoubleSide)?.distance ?? 99; })(); say(v <= .35, `${i + 1} ${room(s[0], s[1])} (${s[0]}, ${s[1]}) 看得到 ${pct(v)} 地板，最遠 ${f1(far)} m，正前方 ${f1(front)} m${wall ? '' : '，背後不是牆'}`); }
if (pvp) { let n = 0; L.spawns.forEach((a, i) => L.spawns.forEach((b, j) => { if (i < j && sees(eye(a), eye(b))) { n++; say(false, `重生點 ${i + 1} 和 ${j + 1} 互相看得到`); } })); if (!n) say(true, '任兩個重生點都互相看不到'); let m = 99; L.spawns.forEach((a, i) => { m = Math.min(m, Math.min(...L.spawns.filter((_, j) => j !== i).map(b => N.path(...a.slice(0, 2), ...b.slice(0, 2)).length_))); }); console.log(`    最近的兩個重生點相距（走路）${f1(m)} m`); }
{ let n = 0; L.coop.forEach((a, i) => L.coop.forEach((b, j) => { if (i < j && !sees(eye(a), eye(b))) n++; })); say(!n, `合作站位彼此${n ? '有 ' + n + ' 對看不到' : '都看得到'}`); }
console.log('四、視線'); { let best = [0]; for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) { const d = Math.hypot(F[i][0] - F[j][0], F[i][1] - F[j][1]); if (d > best[0] && sees(eye(F[i], 1.55), eye(F[j], 1.55))) best = [d, F[i], F[j]]; } say(!pvp || best[0] <= 22, `最長直線視野 ${f1(best[0])} m：(${best[1]}) ↔ (${best[2]})`); }
// 主要通道＝手術教室四面的門，加上走廊兩端與破洞；「看得到通道」＝看得到門另一側 1 公尺處的人
if (pvp) { const D = M.doors.filter(d => d.kind !== 'window' && !pit(d.a) && !pit(d.b)), main = D.filter(d => d.a === 'O' || d.b === 'O'), out = d => { const o = d.a === 'O' ? 1 : -1; return d.ax === 'x' ? [d.c[0], d.c[2] + o] : [d.c[0] + o, d.c[2]]; }; const cnt = {}; let worst = [0]; for (const p of F) { const a = eye(p), n = main.filter(d => { const [x, z] = out(d); return sees(a, [x, Y(x, z) + 1.3, z]); }).length; cnt[n] = (cnt[n] || 0) + 1; if (n > worst[0]) worst = [n, p]; } console.log(`    手術教室四面的門，同時看得到幾個：${Object.entries(cnt).map(([k, v]) => `${k} 個 ${pct(v / F.length)}`).join('、')}`); say(worst[0] <= 2, `最多同時看到 ${worst[0]} 條主要通道${worst[1] ? `，在 (${worst[1]})` : ''}`); }
console.log('五、每個房間的出口'); if (pvp) { const n = {}; for (const d of M.doors) { if (d.kind === 'window') continue; for (const [a, b] of [[d.a, d.b], [d.b, d.a]]) if (!pit(b)) (n[a] ||= new Set()).add(b); } for (const k of Object.keys(M.rooms)) if (!pit(k)) say((n[k]?.size || 0) >= 2, k, '通往', [...(n[k] || [])].join('、')); }
{ let m = 0, w; for (const p of F) { const q = N.path(p[0], p[1], ...L.core); if (q && q.length_ > m) { m = q.length_; w = p; } } say(!pvp || m / 5.5 <= 6, `離守點中心最遠的地方 (${w}) 走 ${f1(m)} m，跑步 ${f1(m / 5.5)} 秒（上限 6）`); }
if (process.argv.includes('--clip')) {
  // 近裁面 .05 公尺，畫面角落約 .08，留一點餘裕
  const hits = [], p = new THREE.Vector3(), o = {}; let n = 0; const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]];
  for (let x = -40; x <= 40; x += .1) for (let z = -40; z <= 40; z += .1) {
    if (![[0, 0], [.25, 0], [-.25, 0], [0, .25], [0, -.25]].some(([a, b]) => { const k = N.id(x + a, z + b); return N.free[k] && N.mains.has(N.area[k]); }) || pit(room(x, z)) || stands([x, z])) continue; n++;
    for (const h of [1.62, .98]) { p.set(...eye([x, z], h)); const c = bvh.closestPointToPoint(p, o, 0, .4), back = dirs.filter(([a, b]) => { ray.origin.copy(p); ray.direction.set(a, 0, b); const r = bvh.raycastFirst(ray, THREE.DoubleSide); return r && r.distance < 1.2 && r.face.normal.dot(ray.direction) > 0; }).length; if (c?.distance < .09 || back >= 6) { const q = o.point, e = hits.find(e => Math.hypot(e[0] - q.x, e[1] - q.z) < .8); if (e) e[2]++; else hits.push([q.x, q.z, 1, h]); } }
  }
  console.log(`六、穿模（${n} 個站位，站姿與蹲姿）`); for (const [x, z, k, h] of hits) say(false, room(x, z), `(${f1(x)}, ${f1(z)}) 高 ${h} 有東西會插進眼睛，${k} 個位置`); if (!hits.length) say(true, '眼睛不會插進任何東西');
}
console.log(bad ? `有 ${bad} 項不過` : '全部通過'); process.exit(bad ? 1 : 0);
