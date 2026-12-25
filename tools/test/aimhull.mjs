// 遊戲中的瞄準姿勢（站、蹲）看得到的身體跟打得到的範圍差多少；hull.mjs 量的是綁定姿勢，改姿勢後要跑這支。
// 用法：node tools/test/aimhull.mjs [--base=http://127.0.0.1:6100/]　　漏掉（看得到卻打不到）平均超過 8%、多算超過 16%、或看得到的頭有一成以上不算爆頭就 exit 1。
import { chromium } from '../pw.mjs';
const base = process.argv.find(a => a.startsWith('--base='))?.slice(7) || 'http://127.0.0.1:6100/';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage(); let bad = 1;
try {
  await p.routeWebSocket(/\?token=/, () => { }); await p.goto(`${base}?q=low&level=l1&noscale`); await p.waitForFunction('window.G && G.ready', null, { timeout: 90000 });
  const rows = await p.evaluate(async () => {
    G.manual = true; G.action('play'); await new Promise(r => setTimeout(r, 1200)); G.god = true; G.mission.cancel(); G.dir.clear(); G.dir.blind = true; const V = G.player.cam.clone().constructor, st = n => { for (let i = 0; i < n; i++) { G.tick(1 / 60, 1 / 60); G.input.end(); } }, X = -14.2, Z = 4.6, out = []; st(60);
    for (const kind of ['rifle', 'heavy', 'sniper', 'rusher']) for (const crouch of [0, 1]) {
      G.dir.clear(); const aim = new V(X, 1.45, Z + 5), q = G.dir.spawn({ kind, x: X, z: Z, yaw: 0, hold: true, group: 'zz' }), zero = new V(); q.update = dt => q.t.update(dt, { vel: zero, aim, aiming: 1, crouch, alert: 1 }); st(90); G.draw(1 / 60);
      const t = q.t, m = t.rig.body, geo = m.geometry, ix = geo.index, n = geo.attributes.position.count, P = new Float32Array(n * 3), v = new V(), S = geo.attributes.skinIndex, W = geo.attributes.skinWeight, dom = new Uint8Array(n); m.updateWorldMatrix(true, false);
      const M = t.rig.skeleton.boneMatrices, O = geo.attributes.position;   // 骨架是自己算的（PoseSkeleton），three 內建的 getVertexPosition 會拿到綁定姿勢
      for (let i = 0; i < n; i++) { const x = O.getX(i), y = O.getY(i), z = O.getZ(i); let X0 = 0, Y0 = 0, Z0 = 0, w = -1; for (let k = 0; k < 4; k++) { const g = W.getComponent(i, k), j = S.getComponent(i, k), o = j * 16; if (g > w) { w = g; dom[i] = j; } if (!g) continue; X0 += g * (M[o] * x + M[o + 4] * y + M[o + 8] * z + M[o + 12]); Y0 += g * (M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13]); Z0 += g * (M[o + 2] * x + M[o + 6] * y + M[o + 10] * z + M[o + 14]); } v.set(X0, Y0, Z0).applyMatrix4(m.matrixWorld); P.set([v.x, v.y, v.z], i * 3); }
      const head = 5, C = .015, N = 150, dr = geo.drawRange, i1 = Math.min(ix.count, dr.start + dr.count);
      for (const deg of [0, 45, 90, 180, 270]) {
        const a = deg * Math.PI / 180, d = new V(-Math.sin(a), 0, -Math.cos(a)), r = new V(-d.z, 0, d.x), z = new Float32Array(N * N).fill(1e9), id = new Uint8Array(N * N), U = i => ((P[i * 3] - X) * r.x + (P[i * 3 + 2] - Z) * r.z) / C + N / 2, Y = i => (P[i * 3 + 1] - t.root.position.y) / C + 6, D = i => (P[i * 3] - X) * d.x + (P[i * 3 + 2] - Z) * d.z;
        for (let i = dr.start; i < i1; i += 3) {
          const A = ix.getX(i), B = ix.getX(i + 1), E = ix.getX(i + 2), x0 = U(A), y0 = Y(A), x1 = U(B), y1 = Y(B), x2 = U(E), y2 = Y(E), k = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(k) < 1e-7) continue; const h = (dom[A] === head) + (dom[B] === head) + (dom[E] === head) > 1 ? 2 : 1;
          for (let y = Math.max(0, Math.floor(Math.min(y0, y1, y2))); y <= Math.min(N - 1, Math.max(y0, y1, y2)); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1, x2))); x <= Math.min(N - 1, Math.max(x0, x1, x2)); x++) { const u = ((x + .5 - x0) * (y2 - y0) - (x2 - x0) * (y + .5 - y0)) / k, w = ((x1 - x0) * (y + .5 - y0) - (x + .5 - x0) * (y1 - y0)) / k; if (u < 0 || w < 0 || u + w > 1) continue; const e = D(A) * (1 - u - w) + D(B) * u + D(E) * w, o = y * N + x; if (e < z[o]) { z[o] = e; id[o] = h; } }
        }
        let body = 0, miss = 0, over = 0, hd = 0, hdOk = 0, fake = 0; const o = new V();
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x + .5 - N / 2) * C, h = (y + .5 - 6) * C; o.set(X + r.x * u - d.x * 6, t.root.position.y + h, Z + r.z * u - d.z * 6); const hit = t.raycast(o, d, 20), i = id[y * N + x]; if (i) { body++; if (!hit) miss++; if (i === 2) { hd++; if (hit?.part === 'head') hdOk++; } else if (hit?.part === 'head') fake++; } else if (hit) over++; }
        out.push({ kind, crouch, deg, miss: miss / body, over: over / body, head: hd, headOk: hd ? hdOk / hd : 1, fake: fake / body });
      }
    } return out;
  });
  const P = x => (x * 100).toFixed(0).padStart(3) + '%', M = k => rows.reduce((a, r) => a + r[k], 0) / rows.length;
  for (const kind of ['rifle', 'heavy', 'sniper', 'rusher']) for (const c of [0, 1]) { const q = rows.filter(r => r.kind === kind && r.crouch === c); console.log(kind.padEnd(7), c ? '蹲' : '站', '看得到卻打不到', q.map(r => P(r.miss)).join(''), '　沒碰到卻算打到', q.map(r => P(r.over)).join(''), '　看得到的頭算爆頭', q.map(r => P(r.headOk)).join('')); }
  bad = M('miss') > .08 || M('over') > .16 || M('headOk') < .9 ? 1 : 0; console.log(`平均：漏掉 ${P(M('miss'))}，多算 ${P(M('over'))}，看得到的頭算爆頭 ${P(M('headOk'))}，身體誤算爆頭 ${P(M('fake'))}（方向依序：正面、45、90、180、270 度）`);
} finally { await b.close(); }
process.exit(bad);
