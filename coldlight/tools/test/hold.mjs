// 守點地圖：敵兵從每個入口進來，能不能真的走到玩家看得到的地方（只跑伺服器的規則，不開瀏覽器）。
// 用法：COLD_DEV=1 node tools/test/hold.mjs [地圖代號 …]　不給就全部檢查
import { Sim, Seat } from '../../server/sim.mjs'; import { HOLD } from '../../src/net/proto.js';
let bad = 0; const a = process.argv.slice(2);
for (const id of a.length ? a : HOLD) {
  const def = (await import(`../../src/game/levels/${id}.js`)).default;
  for (const e of def.entries) for (const [x, z, yaw] of e.at) {
    const s = await Sim.open(id, def.open), p = new Seat(1), [X, Z] = def.coop[0]; p.put([X, s.nav.height(X, Z), Z, 0, 0, 0, 1, 0, 100], 0); s.up = [p]; s.difficulty('normal', 1); const f = s.dir.spawn({ kind: 'rifle', x, z, yaw, awake: true, group: 'w' }); let t = 0, seen = 0;
    for (; t < 30 && !seen; t += 1 / 30) { s.dir.update(1 / 30); s.phys.world.step(); if (s.out.some(q => q.k === 'fire')) seen = t; } if (!seen) bad++;
    console.log(`${seen ? '通過' : '失敗'}　${def.title}　${e.name}（${x}, ${z}）${seen ? ` ${seen.toFixed(1)} 秒後開始開火，在 (${f.pos.x.toFixed(1)}, ${f.pos.z.toFixed(1)})` : ` 30 秒還沒開火，停在 (${f.pos.x.toFixed(1)}, ${f.pos.z.toFixed(1)})`}`); s.close();
  }
}
console.log(bad ? `有 ${bad} 項沒過` : '全部通過'); process.exit(bad ? 1 : 0);
