/** 多人地圖「月下屋頂」：兩棟樓的屋頂隔著中庭對望，只打狙擊對戰（rule: 'snipe'）。這裡只放資料；?level=s1 可以單獨進去走。
 *  北棟是南棟轉 180 度，兩邊的重生點和補給也成對。角度 0 朝北、90 朝西。 */
const both = L => L.flatMap(([x, z, a]) => [[x, z, a], [-x, -z, a > 0 ? a - 180 : a + 180]]);
export default {
  id: 's1', ready: false, mp: true, title: '月下屋頂', chapter: '多人', place: '第七療養院，屋頂', music: 'calm', rule: 'snipe',
  start: [-1.6, 24.6, 0], menu: { cam: [-11.6, 2.6, 27.4, -24, -5, 62], foes: [] },
  exposure: 6.5, exposureAt: [-1.6, 1.5, 24], foe: 1.9, view: 1.6, arms: [1.1, 1.1, 1.1], look: { shaft: 0 }, pickups: [], emit: [],
  spawns: both([[-11.8, 23.6, -20], [-1.6, 24.6, 0], [12.2, 26.2, 20], [3.6, 30.8, 0], [-13.0, 30.2, 0], [9.6, 26.0, 0]]),
  /** 分兩隊時一隊一棟樓：0 南棟、1 北棟 */
  half: ([, z]) => +(z < 0),
  supply: both([[-4.6, 23.6, 0], [11.9, 29.5, 0], [-12.6, 27.2, 0]]).map(([x, z]) => ['ammo', x, z]),
  core: [0, 24],
  stages: [{ name: '自由探索', spawn: [-1.6, 24.6, 0], async run(m) { m.objective('自由探索', null); await m.until(() => false); } }],
};
