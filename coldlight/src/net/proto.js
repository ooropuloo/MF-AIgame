// 連線協定：伺服器（server/）和瀏覽器（src/net/）共用同一份。改了訊息格式就把 PROTO 加一，舊頁面會被請去重新載入。
export const PROTO = 10, SEATS = 4, HZ = 20;
export const MODES = { team: '任務合作', coop: '合作守點', duel: '對戰' };
/** 任務合作可以玩的章節、守點和對戰可以選的地圖、每種玩法最多幾個人、最少幾個人才能開始 */
export const TEAM = ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'e1'], HOLD = ['m1', 'e1'], DUELS = ['m1', 's1'], ROOM = { team: 4, coop: 4, duel: 4 }, NEED = { team: 2, coop: 1, duel: 2 };
export const CALL = ['一號', '二號', '三號', '四號'];
/** 座位顏色：介面用 CSS，眼睛用線性 HDR。綠色留給敵人。 */
export const CSS = ['#ffb52e', '#58b8ff', '#ff6aa5', '#f3f7f6'];
export const EYE = [[1.15, .56, .05], [.06, .42, 1.25], [1.2, .12, .42], [.86, .9, .95]];
/** 對戰分兩隊時的隊名；顏色借用第一、二個座位的（橘、藍） */
export const SIDES = ['橘隊', '藍隊'];
export const KINDS = ['rifle', 'rusher', 'heavy', 'sniper'];
/** 第四章的戰車借用敵兵的欄位（tank.js 的 row）：種類是這個數字，編號固定 0。火箭彈借用手榴彈的訊息：編號從 ROCKET 起算，v 是飛的方向 */
export const TANK = KINDS.length, ROCKET = 5e5;
/** 玩家狀態旗標 */
export const F = { GROUND: 1, RUN: 2, ADS: 4, RELOAD: 8, DOWN: 16, OUT: 32, TALK: 64, AWAY: 128 };
/** 旗標第 8～10 位元：手上是哪一把（combat.js 的 ARMS：0 步槍、1 手槍、2 火焰槍、3 火箭筒、4 撿來的狙擊槍） */
export const armOf = f => (f >> 8) & 7;
/** 玩家狀態陣列的欄位順序；敵兵的也是 */
export const P = { x: 0, y: 1, z: 2, yaw: 3, pitch: 4, crouch: 5, flags: 6, shots: 7, hp: 8 };
export const E = { id: 0, kind: 1, x: 2, y: 3, z: 4, yaw: 5, lx: 6, ly: 7, lz: 8, aim: 9, crouch: 10, hp: 11, k: 12, st: 13 };   // st：1 醒著、2 潛伏
/** 對戰：同一把槍，傷害另外算，手機上才來得及反應。score 是各自為戰要拿的分數，team 是分兩隊時整隊要拿的 */
export const DUEL = { score: 15, team: 25, sec: 360, back: 4, guard: 1.6, dmg: { head: 48, torso: 19, arm: 14, leg: 14 }, blast: 1.5, melee: 60 };
/** 對戰裡手槍、火焰槍的傷害（步槍看上面那張表）。火焰槍是每一下，一秒八下 */
export const SIDEARM = { 1: { head: 44, torso: 23, arm: 17, leg: 17 }, 2: { torso: 12 } };
/** 狙擊對戰（關卡檔寫 rule: 'snipe'）：爆頭一槍、身體兩槍；只有狙擊槍和近戰 */
export const SNIPE = { ...DUEL, score: 10, team: 15, far: 44, dmg: { head: 150, torso: 55, arm: 50, leg: 50 } };
export const ruleOf = def => def?.rule === 'snipe' ? SNIPE : DUEL;
export const COOP = { bleed: 40, revive: 2.6, reach: 2.4, rest: 14, back: 50 };
