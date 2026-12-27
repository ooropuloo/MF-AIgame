// 敵兵的命中範圍跟看得見的身體差多少：八個方向各把輪廓投影成 1 公分的格子，跟命中膠囊的投影比。
// 用法：node tools/test/hull.mjs [trooper.js 的路徑] [--png=差異圖.png]（紅＝漏掉，藍＝多算）　　漏掉（看得到卻打不到）平均超過 6%、或多算超過 14% 就 exit 1。
import fs from 'node:fs'; import * as THREE from 'three'; import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '../..'), buf = fs.readFileSync(root + '/public/assets/char/trooper.bin'), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), n = new DataView(ab).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, n))), T = { Float32Array, Uint16Array, Uint32Array, Uint8Array, Int8Array }, a = {};
for (const [k, [t, o, l]] of Object.entries(meta.arrays)) a[k] = new T[t](ab, 4 + n + o, l);
const png = process.argv.find(x => x.startsWith('--png='))?.slice(6), file = process.argv.slice(2).find(x => !x.startsWith('--')), pic = png && Buffer.alloc(160 * 4 * 210 * 4 * 3, 18);
const src = fs.readFileSync(file || root + '/src/game/trooper.js', 'utf8'), names = [...src.match(/const J = [^;]+;/)[0].matchAll(/(\w+): \d+/g)].map(m => m[1]), J = Object.fromEntries(names.map((k, i) => [k, i])), V = (...x) => new THREE.Vector3(...x), rest = meta.rest.map(p => V(...p));
const HULL = eval(src.slice(src.indexOf('const HULL = [') + 13, src.indexOf('].map(h =>')) + ']').map(q => ({ ...q, A: q.off ? rest[q.a].clone().add(V(...q.off)) : rest[q.a], B: q.off ? rest[q.a].clone().add(V(...q.off2)) : rest[q.b] })), girth = { rifle: 1, rusher: .95, heavy: 1.1, sniper: .97 };
const C = .01, W = 160, H = 210, P = a.pos; let miss = 0, over = 0, m = 0;
for (const v of ['rifle', 'heavy', 'sniper', 'rusher']) {
  const [s, c] = meta.ranges[v][0], row = [];
  for (let k = 0; k < 8; k++) {
    const t = k * Math.PI / 4, cx = Math.cos(t), sx = Math.sin(t), body = new Uint8Array(W * H), hull = new Uint8Array(W * H), px = i => (P[i * 3] * cx - P[i * 3 + 2] * sx) / C + W / 2, py = i => P[i * 3 + 1] / C;
    for (let i = s; i < s + c; i += 3) {
      const [i0, i1, i2] = [a.idx[i], a.idx[i + 1], a.idx[i + 2]], x0 = px(i0), y0 = py(i0), x1 = px(i1), y1 = py(i1), x2 = px(i2), y2 = py(i2), d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(d) < 1e-6) continue;
      for (let y = Math.max(0, Math.floor(Math.min(y0, y1, y2))); y <= Math.min(H - 1, Math.max(y0, y1, y2)); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1, x2))); x <= Math.min(W - 1, Math.max(x0, x1, x2)); x++) { const u = ((x + .5 - x0) * (y2 - y0) - (x2 - x0) * (y + .5 - y0)) / d, w = ((x1 - x0) * (y + .5 - y0) - (x + .5 - x0) * (y1 - y0)) / d; if (u >= 0 && w >= 0 && u + w <= 1) body[y * W + x] = 1; }
    }
    for (const h of HULL) {
      if (h.pack && !/rifle|heavy/.test(v)) continue; const g = h.a === J.head ? 1 : girth[v], r = h.r * g / C, ax = (h.A.x * cx - h.A.z * sx) / C + W / 2, ay = h.A.y / C, bx = (h.B.x * cx - h.B.z * sx) / C + W / 2, by = h.B.y / C, ll = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-9;
      for (let y = Math.max(0, Math.floor(Math.min(ay, by) - r)); y <= Math.min(H - 1, Math.max(ay, by) + r); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - r)); x <= Math.min(W - 1, Math.max(ax, bx) + r); x++) { const u = Math.min(1, Math.max(0, ((x + .5 - ax) * (bx - ax) + (y + .5 - ay) * (by - ay)) / ll)), dx = x + .5 - ax - u * (bx - ax), dy = y + .5 - ay - u * (by - ay); if (dx * dx + dy * dy < r * r) hull[y * W + x] = 1; }
    }
    let B = 0, out = 0, ex = 0; for (let i = 0; i < W * H; i++) { if (pic && k < 4) { const c = body[i] ? hull[i] ? [120, 126, 130] : [255, 50, 40] : hull[i] ? [40, 90, 190] : null, q = (((['rifle', 'heavy', 'sniper', 'rusher'].indexOf(v) * H + H - 1 - Math.floor(i / W)) * W * 4) + k * W + i % W) * 3; if (c) for (let z = 0; z < 3; z++) pic[q + z] = c[z]; } B += body[i]; if (body[i] && !hull[i]) out++; if (hull[i] && !body[i]) ex++; } row.push([out / B, ex / B]); miss += out / B; over += ex / B; m++;
  }
  console.log(v.padEnd(7), '看得到卻打不到', row.map(r => (r[0] * 100).toFixed(0).padStart(3) + '%').join(''), '　沒碰到卻算打到', row.map(r => (r[1] * 100).toFixed(0).padStart(3) + '%').join(''));
}
if (png) { const { default: sharp } = await import('sharp'); await sharp(pic, { raw: { width: W * 4, height: H * 4, channels: 3 } }).png().toFile(png); }
miss /= m; over /= m; console.log(`平均：漏掉 ${(miss * 100).toFixed(1)}%，多算 ${(over * 100).toFixed(1)}%（八個方向依序是正面、每 45 度一格）`); process.exit(miss > .06 || over > .14 ? 1 : 0);
