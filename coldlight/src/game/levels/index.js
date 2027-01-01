import L1 from './l1.js'; import L2 from './l2.js'; import L3 from './l3.js'; import L4 from './l4.js'; import L5 from './l5.js'; import L6 from './l6.js'; import M1 from './m1.js'; import E1 from './e1.js'; import S1 from './s1.js'; import T1 from './t1.js';
const want = new URLSearchParams(location.search).get('level');
/** 還沒完成的關卡（ready: false）只有網址指名時才列入，例如 ?level=l2。 */
export const LEVELS = [L1, L2, L3, L4, L5, L6, E1, M1, S1, T1].filter(l => (l.ready && !l.mp) || l.id === want);
/** 主線最後一章的位置。後面接的是彩蛋小地圖（bonus），不算章節 */
export const LAST = LEVELS.findLastIndex(l => l.ready && !l.bonus);
/** 合作守點可以選的地圖與對戰（proto.js 的 HOLD、DUELS）可以選的地圖 */
export const ARENAS = { m1: M1, e1: E1, s1: S1 };
export const START = Math.max(0, LEVELS.findIndex(l => l.id === want));
/** 網址指名關卡時固定從頭開始，不讀存檔 */
export const PINNED = LEVELS.some(l => l.id === want);
