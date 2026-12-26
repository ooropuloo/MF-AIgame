// 隕石法陣：真的點按鈕放，驗炸死、燒死、自己不會痛、冷卻、多人看得到、換檢查點會清掉。
// node tools/test/meteor.mjs <截圖前綴> [--base=http://127.0.0.1:6100/] [--modes=solo0,solo1,solo2,solo3,team,coop,duel]
import { chromium } from '../pw.mjs'; import { wait, until } from './fake.mjs';
const A = process.argv.slice(2), opt = (k, d) => A.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, pre = A[0], base = opt('base', 'http://127.0.0.1:6100/'); let bad = 0; const errs = [], ok = (v, s) => { if (!v) bad++; console.log(`${v ? '通過' : '失敗'}　${s}`); return v; };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-features=OptimizationGuideModelDownloading'] });
{ const c = await b.newBrowserCDPSession(); c.on('Target.targetCrashed', e => console.log('分頁當掉', new Date().toTimeString().slice(0, 8), e.status, e.errorCode)); await c.send('Target.setDiscoverTargets', { discover: true }); }   // 當掉的原因：oom、crashed…
const open = async () => { const c = await b.newContext({ viewport: { width: 744, height: 340 }, hasTouch: true, isMobile: true }), p = await c.newPage(); p.on('console', m => { if (/CONTEXT_LOST/.test(m.text())) errs.push('顯示資源被收走 ' + new Date().toLocaleTimeString()); }); p.on('pageerror', e => errs.push(e.stack || e.message)); await p.goto(base + '?q=low', { timeout: 60000 }); await p.waitForFunction(() => window.G && G.state === 'menu' && !document.querySelector('.scr.load.on'), null, { timeout: 90000 }); await wait(1);
  await p.evaluate(() => {
    window.V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    /** 站到離目標 5～7 公尺、看得到它的地方，準星對著腳邊 */
    window.face = t => { const P = G.player, W = G.world; for (let d = 7; d >= 4.5; d -= .5) for (let a = 0; a < 6.28; a += .15) { const x = t.x + Math.sin(a) * d, z = t.z + Math.cos(a) * d; if (!G.nav.walkable(x, z)) continue; const y = G.nav.height(x, z); if (!Number.isFinite(y) || Math.abs(y - t.y) > .5) continue; const o = V3(x, y + 1.62, z); if (!W.sees(o, V3(t.x, t.y + .25, t.z), .1) || !W.sees(o, V3(t.x, t.y + 1.1, t.z), .1)) continue; P.pos.set(x, y + .02, z); P.vel?.set(0, 0, 0); P.yaw = a; P.pitch = -Math.atan2(1.55, d); return d; } return 0; };
    /** 紀錄：誰被什麼打到、自己被燒幾次 */
    window.W0 = []; const c = G.combat, w = c.wound, h = G.hurt; c.wound = function (f, part, d, dir, at, blast, by) { W0.push([f.nid ?? 0, Math.round(d), by === 172 ? 'burn' : 'blast']); return w.call(this, f, part, d, dir, at, blast, by); }; window.H0 = []; G.hurt = function (n, from, kind, by) { if (kind === 'burn' || n > 20) H0.push([+n.toFixed(1), kind]); return h.call(this, n, from, kind, by); };
    /** 把一個敵兵釘在某處 */
    window.pin = (f, q) => { clearInterval(window.PN); window.F0 = f; window.PN = setInterval(() => { if (!f.dead) f.pos.copy(q); }, 8); };
  }); return p; };
const press = async p => { await p.evaluate(() => { G.combat.meteor.cd = 0; W0.length = 0; H0.length = 0; }); await wait(.1); await p.tap('.b.meteor'); return until(() => p.evaluate(() => G.combat.meteor.live.length > 0), 3); };
const foe = (p, s = 25) => until(() => p.evaluate(() => { const f = G.dir.list.find(f => !f.dead && G.nav.walkable(f.pos.x, f.pos.z) && face(f.pos)); if (!f) { if (!G.match && !G.dir.list.some(f => !f.dead)) { const P = G.player.pos; for (let i = 0; i < 200; i++) { const a = Math.random() * 6.28, d = 2 + Math.random() * 6, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (G.nav.walkable(x, z)) { G.dir.spawn({ kind: 'rifle', x, z, yaw: 0 }).deaf = true; break; } } } return false; } pin(f, f.pos.clone()); return true; }), s);
/** 這一頁的人放一次：炸死站在中間的 */
const blast = async (p, tag, other, n = 0) => {
  if (!await foe(p)) { ok(false, tag + '　找不到能打的敵兵'); return; } const k = await p.evaluate(() => G.stats.kills); if (!ok(await press(p), tag + '　按鈕放得出來')) return; await wait(.5); await p.screenshot({ path: `${pre}_${tag}_lay.png` });
  if (other) ok(await until(() => other.evaluate(() => G.combat.meteor.live.length > 0), 2), tag + '　隊友看得到'); const dead = await until(() => p.evaluate(() => F0.dead), 4); if (!dead && n < 2 && await p.evaluate(() => !!G.match && !G.match.lead)) { console.log(`　　　${tag}　敵兵走開了，再放一次`); await wait(9); return blast(p, tag, other, n + 1); } ok(dead, `${tag}　炸死（擊殺 ${k}→${await p.evaluate(() => G.stats.kills)}）`); await p.screenshot({ path: `${pre}_${tag}_boom.png` });
  const cd = await p.evaluate(() => [G.combat.meteor.cd, G.combat.meteor.live.length]); await p.tap('.b.meteor'); await wait(.4); ok(cd[0] > 11 && await p.evaluate(n => G.combat.meteor.live.length <= n, cd[1]), `${tag}　冷卻中（還 ${cd[0].toFixed(1)} 秒）按了不會再放`);
};
/** 落地以後才把敵兵推進火裡：只能被燒死 */
const burn = async (p, tag) => {
  if (!await foe(p)) { console.log(`略過　${tag}　燒傷：沒有敵兵`); return; } const at = await p.evaluate(() => { const q = F0.pos.clone(); let far = null; for (let a = 0; a < 6.28 && !far; a += .2) for (const d of [16, 12, 9]) { const x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d; if (G.nav.walkable(x, z)) { far = V3(x, G.nav.height(x, z), z); break; } } pin(F0, far || q.clone().setY(q.y - 50)); return q.toArray(); });
  await wait(.2); if (!ok(await press(p), tag + '　第二次放得出來')) return; await p.evaluate(() => { if (G.match && !G.match.lead) for (const s of G.combat.meteor.live) if (s.hit < 0) s.p.x += 60; });   // 分身釘不住，先讓它落在遠處，才不會把人先炸死
  await until(() => p.evaluate(() => G.combat.meteor.live[0]?.rain.every(b => b.done)), 6); await until(() => p.evaluate(() => G.dir.list.some(f => !f.dead)), 3); const hp = await p.evaluate(a => { const s = G.combat.meteor.live[0], r = 1; W0.length = 0; if (G.match && !G.match.lead) { clearInterval(PN); window.F0 = G.dir.list.find(f => !f.dead) || F0; PN = setInterval(() => { s.p.copy(F0.pos); s.reach.fill(9); }, 8); } else pin(F0, V3(s.p.x, s.p.y, s.p.z)); return F0.hp; }, at);
  const dead = await until(() => p.evaluate(() => F0.dead), 6.5), r = await p.evaluate(() => W0.filter(w => w[2] === 'burn')); await p.screenshot({ path: `${pre}_${tag}_burn.png` }); ok(dead && r.length, `${tag}　火燒死（血 ${Math.round(hp)}，燒 ${r.length} 次，每次 ${r[0]?.[1]}）`);
};
/** 自己從頭站在正中央：大顆、小顆、火都不能傷到自己；小顆要全部落完 */
const self = async (p, tag) => {
  const r = await p.evaluate(async () => {
    const P = G.player, M = G.combat.meteor, q = P.pos.clone(), c = G.combat, x = c.explode, h = G.hurt, other = []; let booms = 0; M.clear(); G.god = false; P.hp = 100; H0.length = 0; c.explode = function (...a) { booms++; return x.apply(this, a); }; G.hurt = function (n, from, kind, by) { if (n > 0) other.push([+n.toFixed(1), kind]); return h.call(this, n, from, kind, by); };
    M.drop(q.clone().setY(G.nav.height(q.x, q.z)), { mine: true, by: G.match?.me }); const s = M.live[0], N = s.rain.filter(b => !b.done).length, t0 = performance.now(); while (performance.now() - t0 < 5500 && !P.dead) { P.pos.copy(q); await new Promise(r => setTimeout(r, 20)); }
    c.explode = x; G.hurt = h; G.god = true; return { N, booms, left: s.rain.filter(b => !b.done).length, mine: other.filter(o => o[1] === 'burn' || o[1] === 'blast'), hp: Math.round(P.hp) };
  }); await p.screenshot({ path: `${pre}_${tag}_self.png` }); ok(!r.mine.length, `${tag}　自己站在正中央不會被自己的隕石傷到 ${JSON.stringify(r.mine.slice(0, 3))}（血 ${r.hp}，掉的是敵兵打的）`); ok(r.N >= 10 && !r.left && r.booms >= r.N + 1, `${tag}　一次落下 ${r.N + 1} 顆，全部落地`);
};
try {
  for (const M of opt('modes', 'solo0,solo1,solo2,solo3,team,coop,duel').split(',')) {
    const m = M.replace(/\d$/, ''), ch = +(M.match(/\d$/)?.[0] ?? 0), p = await open(); let p2;
    if (m === 'solo') await p.evaluate(i => { G.save.unlocked = 3; G.startLevel(i); }, ch);
    else { p2 = await open(); await p.tap('[data-a="n:open"]'); await wait(.6); await p.tap(`[data-a="n:make"][data-v=${m}]`); await until(() => p.evaluate(() => G.net.room), 8); const c = await p.evaluate(() => G.net.room.code); await p2.tap('[data-a="n:open"]'); await wait(.6); await p2.evaluate(c => { G.net.code = c; G.net.join(); }, c); await until(() => p.evaluate(() => G.net.room.list.length === 2), 8); await wait(.4); await p.tap('[data-a="n:go"]'); await p2.waitForFunction(() => G.match && G.state === 'play', null, { timeout: 40000 }); }
    await p.waitForFunction(() => G.state === 'play', null, { timeout: 60000 }); for (const q of [p, p2]) await q?.evaluate(() => { G.god = true; }); await wait(3);
    if (m === 'duel') {
      await wait(3); for (const q of [p, p2]) await q.evaluate(() => { G.god = false; G.player.hp = 100; }); const t = await p2.evaluate(() => { const q = G.player.pos.clone(); window.HOLD = setInterval(() => { if (!G.player.dead) G.player.pos.copy(q); }, 8); return q.toArray(); }); await wait(.5);
      ok(await p.evaluate(t => face(V3(...t)), t), M + '　找得到打對手的位置'); await wait(.4); ok(await press(p), M + '　按鈕放得出來'); ok(await until(() => p2.evaluate(() => G.combat.meteor.live.length > 0), 2), M + '　對手看得到'); const d = await until(() => p2.evaluate(() => G.player.dead || H0.length ? { hp: Math.round(G.player.hp), dead: G.player.dead, h: H0 } : null), 4); await p2.screenshot({ path: `${pre}_${M}_hit.png` }); ok(d, `${M}　對手受傷 ${JSON.stringify(d)}`); await p2.evaluate(() => clearInterval(HOLD));
    } else {
      await blast(p, M, p2); if (p2) await wait(9); await burn(p, M);
      if (p2) { await p2.evaluate(() => { G.god = false; G.player.hp = 100; H0.length = 0; }); await wait(9); await p2.evaluate(() => { G.god = true; }); await blast(p2, M + '_mate', p); await wait(9); await burn(p2, M + '_mate'); const r = await p.evaluate(async () => { H0.length = 0; G.combat.meteor.clear(); G.combat.meteor.drop(G.player.pos.clone(), { by: 99 }); const q = G.player.pos.clone(), t0 = performance.now(); while (performance.now() - t0 < 3000) { G.player.pos.copy(q); await new Promise(r => setTimeout(r, 20)); } return H0.filter(h => h[0] > 0); }); ok(!r.length, `${M}　隊友的隕石不會傷到自己 ${JSON.stringify(r.slice(0, 3))}`); }
      await self(p, M);
    }
    if (m === 'solo') { await p.evaluate(() => { G.combat.meteor.cd = 0; G.combat.meteor.cast(); G.begin(G.cp?.stage || 0, G.cp); }); await wait(.5); const r = await p.evaluate(() => [G.combat.meteor.live.length, G.combat.meteor.cd]); ok(!r[0] && !r[1], M + '　回檢查點後場上的隕石和冷卻都清掉'); }
    await p2?.context().close(); await p.context().close();
  }
} catch (e) { bad++; console.log('中斷 ' + e.stack.slice(0, 700)); } finally { await b.close(); }
if (errs.length) { bad++; console.log('頁面錯誤\n' + [...new Set(errs)].slice(0, 5).join('\n').slice(0, 1500)); } console.log(bad ? `有 ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
