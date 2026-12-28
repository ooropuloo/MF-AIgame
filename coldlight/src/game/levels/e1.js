import { HQ } from './common.js';
/** 彩蛋小地圖「地下月台」：大廳 → 樓梯 → 通道 → 月台東端 → 月台西端的求救電話。單人、任務合作、合作守點共用這張圖。
 *  bonus：不算章節，一開始就能玩，也不影響主線的進度。守點時 open 列的門一開場就打開，敵兵從那裡進來（entries 的角度 0 朝南、90 朝東）。 */
export default {
  id: 'e1', ready: true, bonus: true, title: '地下月台', chapter: '彩蛋小地圖', place: '停駛的地下車站', music: 'calm', start: [0, 18.4, 0], par: 60, exposureAt: [0, 5.5, 15],
  menu: { cam: [10.6, 2.6, -1.4, 66, -3, 60], foes: [] },
  pickups: [['ammo', 1.8, 16.4], ['ammo', 10.8, -1.4], ['nade', 9.6, 2.2]],
  emit: [{ kind: 'spark', at: [4.6, 3.8, 1.5], dir: [0, -1, 0] }, { kind: 'drip', at: [-5.0, 5.2, -1.4] }, { kind: 'steam', at: [-3.6, .5, -7.0], dir: [.5, .6, .4] }],
  coop: [[.4, -4.6, 90], [2.0, -4.8, -90], [.9, -5.2, -60], [-.9, -5.0, 90]], core: [.6, -4.6], open: { shut: { dy: 2.42 }, west: { dy: 2.27 }, flood: { dy: 2.48 } },
  entries: [
    { name: '樓梯', at: [[0, 6.6, 180], [-1.2, 7.4, 180], [1.2, 7.4, 180]] },
    { name: '隧道', at: [[14.6, -8.95, -90], [15.8, -9.4, -90], [15.8, -8.5, -90]] },
    { name: '維修室', at: [[-16.0, -1.6, 90], [-17.0, -1.1, 90], [-17.0, -2.2, 90]] },
  ],
  supply: [['ammo', -6.8, -1.6], ['nade', -12.6, -4.8], ['ammo', 6.4, -1.4], ['nade', 5.6, -5.3], ['ammo', 10.9, -4.6], ['ammo', 6.4, 2.2], ['nade', -1.2, 1.6], ['ammo', 1.6, -9.0]],
  stages: [
    { name: '大廳', spawn: [0, 18.4, 0], async run(m, { fresh }) {
      m.objective('穿過閘門，下樓梯', [0, 8]);
      if (fresh) m.say(HQ, '冷光一號，這一站停駛很久了，下面卻還有電。', 3.2);
      m.spawn({ kind: 'rifle', x: -1.2, z: 11.2, yaw: 20, group: 'hall', idle: 'guard' });
      await m.until(() => m.zone(-2.2, 3, 2.2, 9)); } },
    { name: '通道', spawn: [0, 4, 0], async run(m) {
      m.objective('打開通往月台的鐵門', [9.8, 1.5]);
      m.spawn({ kind: 'rusher', x: 9.0, z: 1.8, yaw: -90, group: 'way' });
      await m.used({ at: [10.36, 2.45, 1.5], r: 1.7, label: '打開鐵門', hold: 1.2 }); m.gate('shut', { dy: 2.42, sec: 3.4 }); m.sound('door_metal_open', { pos: [8.7, 2, -.2] });
      m.say(HQ, '門開了，聲音很大。月台上有綠光，靠柱子掩護。', 3); m.objective('等鐵門升起', null);
      await m.sleep(3.2); m.objective('進入月台', [8.7, -1.8]);
      await m.until(() => m.zone(7.3, -6, 12, -.5)); } },
    { name: '月台', spawn: [8.7, -1.4, 90], async run(m) {
      m.gate('shut', { dy: 2.42, sec: .01 });   // 死掉重來時門要是開的
      m.objective('肅清月台', null); m.music('combat', .8);
      m.group('plat', [{ kind: 'rifle', x: 1.4, z: -4.6, yaw: 90, awake: true, post: [1.2, -4.5] }, { kind: 'rifle', x: -5.4, z: -2.2, yaw: 90, awake: true, post: [-3.2, -2.4] }]); m.spawn({ kind: 'rusher', x: -12.0, z: -3.4, yaw: 90, group: 'late', dormant: true });   // 一開始就躲在最西邊的柱子後面
      await m.dead('plat'); await m.sleep(1); m.g.dir.alert('late'); await m.dead('late'); await m.sleep(.8); m.say(HQ, '後面！還有一隻重裝的從樓梯下來了。', 2.4); m.objective('擋住牠', null);
      m.spawn({ kind: 'heavy', x: 0, z: 4.2, yaw: 0, group: 'last', awake: true, post: [7.6, -2.2] }); await m.dead('last'); m.music('calm', 3); m.objective('接通月台盡頭的求救電話', [-13.2, -3.2]);
      await m.used({ at: [-13.75, 2.45, -3.2], r: 1.8, label: '接通求救電話', hold: 1.6 }); m.sound('pickup_item'); m.objective('完成', null);
      m.say(HQ, '收到你的位置了。原地待命，下一班車來接你。', 2.8); await m.sleep(3); } },
  ],
};
