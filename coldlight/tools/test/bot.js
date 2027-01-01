// 自動玩家：會找路、看到敵人才開槍、轉視角有速度上限與誤差、殘血會躲。用來驗證關卡走得完、難度合不合理。
const D = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function makeBot(G, { turn = 300, react = .24, err = 1.1, seed = 1, watch = 0 } = {}) {   // watch：火箭發射後盯著戰車看幾秒（錄影用，爆炸才拍得到）
  let path = null, pi = 0, rp = 0, gx = 0, gz = 0, seen = new Map(), burst = 0, rest = 0, ax = 0, ay = 0, at = 0, hide = 0, stuck = 0, lp = [0, 0], lt = 0, wig = 0, strafe = 1, st = 0; let r = seed * 9973 % 2147483647; const rnd = () => (r = r * 48271 % 2147483647) / 2147483647;
  /** 打戰車：拿火箭筒、抓提前量打側面與車尾；綠眼變亮就橫著跑；殘血躲回坑道；沒彈就去補 */
  const COVER = [[25.6, 0], [-3, 1.6], [22, 1.2]]; let sw = 0, dodge = 1, dt0 = 0, look = 0;
  const war = (dt, foe) => {
    const I = G.input, p = G.player, B = G.boss, R = G.rpg, c = G.combat; if (B && look > 0) { look -= dt; const q = p.cam, y = Math.atan2(-(B.pos.x - q.x), -(B.pos.z - q.z)), t = Math.atan2(B.pos.y + 1.6 - q.y, Math.hypot(B.pos.x - q.x, B.pos.z - q.z)), m = 90 * dt; I.dx = -Math.max(-m, Math.min(m, wrap(y - p.yaw) / D * dt * 5)); I.dy = -Math.max(-m, Math.min(m, (t - p.pitch) / D * dt * 5)); return { mx: 0, mz: 0 }; } if (!(B?.fight && !B.dead && !B.armor && R?.own)) return null; sw -= dt; const near = foe && Math.hypot(foe.pos.x - p.pos.x, foe.pos.z - p.pos.z) < 13, swap = on => { if (R.on !== on && sw <= 0 && !c.busy) { I.tap('swap'); sw = 1.1; } };
    if (near || (foe && !R.total)) { swap(false); return null; } const d = Math.hypot(B.pos.x - p.pos.x, B.pos.z - p.pos.z), aim = p.cam.clone().set(B.pos.x, B.pos.y + 1.45, B.pos.z), see = d < 36 && G.world.sees(p.cam, aim, 1.8);
    if (p.hp < 48) bot.low = true; else if (p.hp > 88) bot.low = false; if (bot.low) { const q = COVER.map(a => [Math.hypot(a[0] - p.pos.x, a[1] - p.pos.z), a]).sort((a, b) => a[0] - b[0])[0]; return q[0] < .6 ? { stay: 1 } : { to: q[1], run: 1 }; }
    if (!R.total) { const it = G.items.list.filter(i => i.type === 'rocket').sort((a, b) => Math.hypot(a.x - p.pos.x, a.z - p.pos.z) - Math.hypot(b.x - p.pos.x, b.z - p.pos.z))[0]; return it ? { to: [it.x, it.z], run: 1 } : { to: COVER[0], run: 1 }; } swap(true);
    dt0 -= dt; if (dt0 <= 0) { dt0 = 1.2; dodge = rnd() < .5 ? -1 : 1; } if (!see) return { to: [B.pos.x + (p.pos.x > B.pos.x ? 9 : -9), Math.min(-5, B.pos.z + 7)], run: 1 };
    const T = d / 58, vx = Math.sin(B.yaw) * B.v, vz = Math.cos(B.yaw) * B.v; aim.x += vx * T; aim.z += vz * T; aim.y -= .25; const yaw = Math.atan2(-(aim.x - p.cam.x), -(aim.z - p.cam.z)), pit = Math.atan2(aim.y - p.cam.y, d), ey = wrap(yaw - p.yaw) / D, ep = (pit - p.pitch) / D, m = turn * dt, k = 1 - p.ads * (1 - G.settings.adsSens); I.dx = -Math.max(-m, Math.min(m, ey * Math.min(1, dt * 12))) / k; I.dy = -Math.max(-m, Math.min(m, ep * Math.min(1, dt * 12))) / k;
    if (R.on && R.loaded && !c.busy && Math.hypot(ey, ep) < 1.4 && d > 7) { I.hit.add('fire'); look = watch; } const side = B.charge > .3 ? 1 : .35; return { mx: Math.cos(p.yaw) * dodge * side, mz: -Math.sin(p.yaw) * dodge * side, run: B.charge > .3 };
  };
  const bot = dt => {
    const I = G.input, p = G.player, W = G.world, c = G.combat; I.stick.x = I.stick.y = 0; for (const k of ['fire', 'ads', 'sprint', 'use']) I.down.delete(k); let foe = null, bd = 1e9;
    for (const f of G.dir.list) { if (f.dead || !f.t.root.visible) { seen.delete(f); continue; } const y = f.pos.y + (f.crouch > .5 ? .95 : 1.38), a = p.cam.clone().set(f.pos.x, y, f.pos.z), d = a.distanceTo(p.cam); if (f.dormant && d > 6) continue; const dy = Math.abs(wrap(Math.atan2(-(a.x - p.cam.x), -(a.z - p.cam.z)) - p.yaw)); if (!W.sees(p.cam, a, .3)) { seen.delete(f); continue; } if (dy > 1.0 && !(f.awake && d < 5)) continue; seen.set(f, (seen.get(f) || 0) + dt); if (seen.get(f) < react) continue; const s = d + (f.awake ? 0 : 5); if (s < bd) { bd = s; foe = f; } }
    // 第五章的饋線箱：看得到、又沒有敵人時就打
    let box = null; if (!foe) for (const n of G.mission?.hits?.keys() ?? []) { if (!/^(feed|bell)/.test(n)) continue; const q = G.gateAt(G.level.gates.get(n)), d = q.distanceTo(p.cam); if (d < 14 && G.goal && Math.hypot(G.goal.x - q.x, G.goal.z - q.z) < 1.5 && W.sees(p.cam, q, 1)) box = { pos: { x: q.x, y: q.y - 1.42, z: q.z }, crouch: 0, kind: 'box' }; } if (box) foe = box;
    // 注意手榴彈
    let nade = null; for (const n of c.nades) if (!n.mine && n.p.distanceTo(p.pos) < 5.5) nade = n; let mx = 0, mz = 0, run = false;
    const w = war(dt, foe); if (w) foe = null; if (w && w.mx !== undefined) { mx = w.mx; mz = w.mz; run = w.run; }
    if (p.hp < 45) hide = 2.5; hide = Math.max(0, p.hp > 85 ? 0 : hide - dt * 0);
    if (w && (w.stay || w.mx !== undefined)) { /* 打戰車：移動與瞄準已經決定 */ }
    else if (foe) {
      const d = Math.hypot(foe.pos.x - p.cam.x, foe.pos.z - p.cam.z); at -= dt; if (at <= 0) { at = .35 + rnd() * .3; ax = (rnd() - .5) * 2 * err; ay = (rnd() - .5) * 1.4 * err; } const ty = foe.pos.y + (foe.crouch > .5 ? 1.0 : foe.kind === 'heavy' ? 1.62 : 1.42), yaw = Math.atan2(-(foe.pos.x - p.cam.x), -(foe.pos.z - p.cam.z)) + ax * D * Math.min(1, 6 / d), pit = Math.atan2(ty - p.cam.y, d) + ay * D * Math.min(1, 6 / d), ey = wrap(yaw - p.yaw) / D, ep = (pit - p.pitch) / D, k = 1 - p.ads * (1 - G.settings.adsSens), m = turn * dt, sx = Math.max(-m, Math.min(m, ey * Math.min(1, dt * 14))), sy = Math.max(-m, Math.min(m, ep * Math.min(1, dt * 14))); I.dx = -sx / k; I.dy = -sy / k;
      if (d > 5) I.down.add('ads'); const ok = Math.hypot(ey, ep) < Math.max(1.6, 22 / d); if (rest > 0) rest -= dt; else if (ok) { if (!burst) I.hit.add('fire'); I.down.add('fire'); burst += dt; if (burst > .55) { burst = 0; rest = .16 + rnd() * .15; } }
      st -= dt; if (st <= 0) { st = .7 + rnd(); strafe = rnd() < .5 ? -1 : 1; } mx = Math.cos(p.yaw) * strafe * .5; mz = -Math.sin(p.yaw) * strafe * .5; if (hide > 0 && d > 2.5) { mx += Math.sin(p.yaw); mz += Math.cos(p.yaw); }
      if (d < 1.9 && !c.busy) I.tap('melee');
    } else {
      burst = 0; rp -= dt; if (c.ammo < c.s.mag * .5 && !c.busy && c.reserve > 0) I.tap('reload');
      if (!w && hide > 0 && p.hp < 85) { /* 沒有敵人看得到就原地回血 */ }
      else {
        let t = null; const near = G.items.uses.find(u => u.label && !u.done && Math.hypot(u.p.x - p.pos.x, u.p.z - p.pos.z) < 30 && u.label !== '讀取文件'); const it = G.items.list.filter(i => i.type !== 'intel' && (i.type === 'nade' ? c.grenades < c.s.nadeMax : c.reserve < c.s.max * .7)).map(i => [Math.hypot(i.p.x - p.pos.x, i.p.z - p.pos.z), i]).sort((a, b) => a[0] - b[0])[0];
        const alive = G.dir.list.filter(f => !f.dead && f.awake).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
        if (w?.to) t = w.to; else if (near) t = [near.p.x, near.p.z, 'use']; else if (it && it[0] < (c.reserve < 60 ? 14 : 5)) t = [it[1].p.x, it[1].p.z]; else if (G.goal) t = [G.goal.x, G.goal.z]; else if (alive) t = [alive.pos.x, alive.pos.z];
        if (t) {
          const d = Math.hypot(t[0] - p.pos.x, t[1] - p.pos.z); if (t[2] === 'use' && d < 1.45) { const u = near.p, yaw = Math.atan2(-(u.x - p.cam.x), -(u.z - p.cam.z)), pit = Math.atan2(u.y - p.cam.y, Math.hypot(u.x - p.cam.x, u.z - p.cam.z)); I.dx = -wrap(yaw - p.yaw) / D * .3; I.dy = -(pit - p.pitch) / D * .3; I.down.add('use'); path = null; }
          else { if (rp <= 0 || !path || Math.hypot(t[0] - gx, t[1] - gz) > .6) { rp = .8; gx = t[0]; gz = t[1]; path = G.nav.path(p.pos.x, p.pos.z, gx, gz); pi = 1; } if (path) { while (pi < path.length - 1 && Math.hypot(path[pi][0] - p.pos.x, path[pi][1] - p.pos.z) < .3) pi++; const q = path[Math.min(pi, path.length - 1)], dx = q[0] - p.pos.x, dz = q[1] - p.pos.z, L = Math.hypot(dx, dz); if (L > .12) { mx = dx / L; mz = dz / L; } const yaw = Math.atan2(-dx, -dz), e = wrap(yaw - p.yaw) / D; if (L > .3) I.dx = -Math.max(-turn * dt, Math.min(turn * dt, e * dt * 7)); I.dy = p.pitch / D * dt * 5; run = Math.abs(e) < 25 && (!!w?.run || path.length_ > 6 && !G.dir.fighting); } }
        }
      }
    }
    if (nade) { const dx = p.pos.x - nade.p.x, dz = p.pos.z - nade.p.z, L = Math.hypot(dx, dz) || 1; mx = dx / L; mz = dz / L; run = true; }
    lt += dt; if (lt > 1) { const mv = Math.hypot(p.pos.x - lp[0], p.pos.z - lp[1]); stuck = (Math.hypot(mx, mz) > .5 && mv < .15 && !foe) ? stuck + 1 : 0; lp = [p.pos.x, p.pos.z]; lt = 0; if (stuck >= 2) { wig = .7; bot.stucks++; bot.log.push(`卡住 ${p.pos.x.toFixed(1)},${p.pos.z.toFixed(1)}`); } } if (wig > 0) { wig -= dt; const a = rnd() * 6.28; mx = Math.cos(a); mz = Math.sin(a); I.hit.add('jump'); }
    const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw); I.stick.x = mx * cy - mz * sy; I.stick.y = -mx * sy - mz * cy; if (run) I.down.add('sprint');
  };
  bot.log = []; bot.stucks = 0; return bot;
}
/** 快轉：不算繪，只跑邏輯。 */
export async function sim(G, seconds, { bot, until, dt = 1 / 60, retry = true, onTick } = {}) {
  G.manual = true; G.bot = bot || (() => {}); const draw = G.draw, log = []; G.draw = function () { const e = this.e, c = e.cam; c.updateMatrixWorld(); this.fr ??= new THREE.Frustum(); this.fr.setFromProjectionMatrix((this.fm ??= new THREE.Matrix4()).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); this.level.cull(this.fr, c); this.dir.render(); };
  const t0 = performance.now(); let stage = -1, n = 0, kills = 0, minHp = 100, deaths = 0, tick = 0, slow = 0;
  for (let t = 0; t < seconds; t += dt) {
    if (G.lastError) { log.push('錯誤 ' + G.lastError); break; } if (G.state === 'dead') { deaths++; log.push(`${G.time.toFixed(0)}s 陣亡 ${G.player.pos.x.toFixed(1)},${G.player.pos.z.toFixed(1)} 階段${G.mission.stage} 彈${G.combat.ammo}/${G.combat.reserve}`); if (!retry || deaths > 8) break; G.retry(); }
    if (G.state !== 'play') break; const a = performance.now(); G.tick(dt, dt); G.input.end(); const b = performance.now() - a; tick += b; slow = Math.max(slow, b); n++; for (let i = 0; i < 6; i++) await null; if (n % 240 === 0) await new Promise(r => setTimeout(r, 0));
    minHp = Math.min(minHp, G.player.hp); if (G.mission.stage !== stage) { stage = G.mission.stage; log.push(`${G.time.toFixed(0)}s 階段${stage}「${G.def.stages[stage]?.name}」血${G.player.hp.toFixed(0)} 彈${G.combat.ammo}/${G.combat.reserve} 雷${G.combat.grenades} 殺${G.stats.kills}`); } onTick?.(G); if (until?.(G)) break;
  }
  G.draw = draw; return { state: G.state, time: +G.time.toFixed(1), real: Math.round(performance.now() - t0), tickMs: +(tick / n).toFixed(2), maxMs: +slow.toFixed(1), deaths, minHp: +minHp.toFixed(0), stats: G.stats, pos: [G.player.pos.x, G.player.pos.z].map(v => +v.toFixed(1)), goal: G.goal && [G.goal.x, G.goal.z], alive: G.dir.list.filter(f => !f.dead).map(f => `${f.kind}:${f.mode}@${f.pos.x.toFixed(1)},${f.pos.z.toFixed(1)}${f.awake ? '' : '(未醒)'}`), log: [...log, ...(bot?.log || []).slice(0, 12)], stucks: bot?.stucks };
}
