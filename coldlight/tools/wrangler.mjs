// 呼叫全域安裝的 wrangler。它會把帳號代碼寫進快取和記錄檔：都導到暫存資料夾，跑完就刪；畫面上的代碼與信箱也遮掉。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process';
const cli = path.join(path.dirname(process.execPath), 'node_modules/wrangler/bin/wrangler.js'), hide = t => t.replace(/[0-9a-f]{32}/g, '＊').replace(/[\w.+-]+@[\w.-]+/g, '＊');
/** setup(tmp)：開跑前在暫存資料夾放檔案；cwd 不給就在暫存資料夾裡跑 */
export async function wrangler(args, { cwd, setup } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cold_wr_')); setup?.(tmp);
  const p = spawn(process.execPath, [cli, ...args], { cwd: cwd || tmp, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_CACHE_DIR: path.join(tmp, 'cache'), WRANGLER_LOG_PATH: path.join(tmp, 'logs') }, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const k of ['stdout', 'stderr']) p[k].setEncoding('utf8').on('data', t => process[k].write(hide(t))); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => p.kill()); const code = await new Promise(r => p.on('close', r)); fs.rmSync(tmp, { recursive: true, force: true }); return code ?? 1;
}
