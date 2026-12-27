import L1 from './l1.js'; import L2 from './l2.js'; import L3 from './l3.js'; import L4 from './l4.js'; import M1 from './m1.js'; import T1 from './t1.js';
const want = new URLSearchParams(location.search).get('level');
/** 還沒完成的關卡（ready: false）只有網址指名時才列入，例如 ?level=l2。 */
export const LEVELS = [L1, L2, L3, L4, M1, T1].filter(l => (l.ready && !l.mp) || l.id === want);
/** 多人連線用的地圖，不進章節清單 */
export const ARENAS = { m1: M1 };
export const START = Math.max(0, LEVELS.findIndex(l => l.id === want));
/** 網址指名關卡時固定從頭開始，不讀存檔 */
export const PINNED = LEVELS.some(l => l.id === want);
