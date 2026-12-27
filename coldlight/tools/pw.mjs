// 載入 playwright-core（截圖和自動測試用）。玩遊戲、建置都用不到，所以沒有列進 package.json。
// 依序找：這個專案的 node_modules、環境變數 PLAYWRIGHT_FROM 指到的專案（填那個專案 package.json 的完整路徑；也可以寫在 .runtime/local.env）。
import fs from 'node:fs'; import { createRequire } from 'node:module';
let pw, local = ''; try { local = /^PLAYWRIGHT_FROM=(.+?)\s*$/m.exec(fs.readFileSync(new URL('../.runtime/local.env', import.meta.url), 'utf8'))?.[1] || ''; } catch { /* 沒有這個檔 */ }
for (const from of [import.meta.url, process.env.PLAYWRIGHT_FROM || local]) { if (!from || pw) continue; try { pw = createRequire(from)('playwright-core'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; } }
if (!pw) { console.error('這支工具要用 playwright-core 開瀏覽器。請先執行：npm install --no-save playwright-core（電腦上也要有 Google Chrome）'); process.exit(1); }
export const { chromium } = pw;
