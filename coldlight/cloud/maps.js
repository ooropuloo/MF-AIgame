// 關卡資料（碰撞盒、導航）：雲端沒有硬碟，打包時直接放進程式。113 用的是 server/maps.mjs。
import m1 from '../public/assets/levels/m1/level.json'; import e1 from '../public/assets/levels/e1/level.json'; import s1 from '../public/assets/levels/s1/level.json';
const M = { m1, e1, s1 }; export const meta = id => M[id];
