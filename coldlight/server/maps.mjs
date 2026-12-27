// 關卡資料（碰撞盒、導航）：113 直接讀硬碟。雲端用的是 cloud/maps.js，由 package.json 的 imports 選。
import { readFileSync, existsSync } from 'node:fs'; import { resolve } from 'node:path';
const ROOT = resolve(import.meta.dirname, '..'), metas = new Map(), DIRS = process.env.COLD_DEV ? ['public', 'dist'] : ['dist', 'public'];   // 開發時讀還沒打包的關卡
export function meta(id) { let m = metas.get(id); const p = DIRS.map(d => resolve(ROOT, d, 'assets/levels', id, 'level.json')).find(existsSync); if (!m || m.p !== p) metas.set(id, m = { p, j: JSON.parse(readFileSync(p, 'utf8')) }); return m.j; }
