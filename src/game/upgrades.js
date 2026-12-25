/** 關間三選一。每項只改一件玩家感覺得到的事，不做純數字的小加成。 */
export const UPGRADES = [
  { id: 'mag', name: '四十發彈匣', text: '每個彈匣多十發，換彈稍慢。', max: 1, on: s => { s.mag = 40; s.reload *= .92; } },
  { id: 'grip', name: '垂直握把', text: '後座力少三成，連發時準星更穩。', max: 1, on: s => { s.recoil *= .7; } },
  { id: 'trigger', name: '雙段扳機', text: '開鏡速度加快，腰射散布縮小。', max: 1, on: s => { s.adsTime *= .68; s.hip *= .72; } },
  { id: 'ap', name: '穿甲彈', text: '子彈能打穿木板、灰牆與玻璃。', max: 1, on: s => { s.pierce = 1; s.dmg *= 1.06; } },
  { id: 'hands', name: '快速換彈', text: '換彈時間縮短四分之一。', max: 1, on: s => { s.reload *= 1.33; } },
  { id: 'bandolier', name: '彈藥背帶', text: '備彈與手榴彈上限都提高。', max: 1, on: s => { s.reserve += 60; s.max += 90; s.nades += 1; s.nadeMax += 2; } },
  { id: 'plate', name: '陶瓷插板', text: '受到的傷害減少兩成。', max: 1, on: (s, p) => { p.dmg *= .8; } },
  { id: 'stim', name: '腎上腺素', text: '脫離火線後回復更快，跑得也更快。', max: 1, on: (s, p) => { p.regen *= 1.7; p.speed *= 1.08; } },
];
export function applyUpgrades(base, ids, player) { const s = { ...base }, p = { speed: 1, regen: 1, dmg: 1 }; for (const id of ids) UPGRADES.find(u => u.id === id)?.on(s, p); if (player) player.mod = p; return s; }
export function offer(have) { const pool = UPGRADES.filter(u => have.filter(h => h === u.id).length < u.max); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; } return pool.slice(0, 3); }
