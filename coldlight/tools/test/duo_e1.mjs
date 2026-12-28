// 任務合作的彩蛋小地圖。由 duo.mjs --ch=e1 呼叫。
export default async ({ p1, p2, both, shot, ok, wait, until, kill, go, god, st, live, same, at }) => {
  await god(true); await wait(1.2); await shot('start'); ok(await same(() => G.hud.el.obt.textContent), '任務目標一樣'); ok(await until(async () => await live(p1) && await live(p2), 6), '兩邊都看到大廳的敵兵');
  ok((await both(() => ['west', 'flood', 'shut'].map(n => G.level.gates.get(n).open))).flat().every(v => !v), '三道門都關著'); await go(p2, 0, 7); ok(await at(p1, 1), '隊友先下樓梯：兩邊一起進下一個檢查點'); await wait(.4); await go(p1, .5, 3.6); await shot('way');
  await go(p2, 9.6, 1.6); ok(await until(() => p2.evaluate(() => G.items.uses.some(u => u.label === '打開鐵門')), 6), '隊友看得到開關'); await wait(.3); await shot('switch'); await p2.evaluate(() => { const u = G.items.uses.find(u => u.label === '打開鐵門'); u.on(); u.off(); });
  ok(await until(async () => (await both(() => G.level.gates.get('shut').open)).every(Boolean), 5), '隊友按開關，兩邊的鐵門都升起'); await wait(3.6); await go(p1, 8.7, -1.6); ok(await at(p1, 2), '月台'); await wait(.4); await shot('platform');
  ok(await until(async () => { await kill(p1); return p1.evaluate(() => G.items.uses.some(u => u.label === '接通求救電話')); }, 40), '月台打完，電話可以用'); await go(p2, -12.6, -3.2); await wait(.4); await shot('phone'); await p2.evaluate(() => { const u = G.items.uses.find(u => u.label === '接通求救電話'); u.on(); u.off(); });
  ok(await until(async () => (await both(() => G.hud.on === 'score')).every(Boolean), 16), '任務完成，兩邊都到結算'); await wait(.5); await shot('score'); ok((await both(() => G.save.unlocked)).every(v => v === 0), '主線的進度沒有變：第二章還鎖著'); ok((await both(() => { const s = JSON.parse(localStorage.getItem('cold.save') || '{}'); return !s.cp && !s.next; })).every(Boolean), '單人的存檔沒有被動到');
};
