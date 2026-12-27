// 一鍵重建角色素材：node tools/char/build.mjs [--size=4096]
// 貼圖、網格、動作互不相依，同時跑；4096 版另存成 *_4k.webp，載入時用 loadTrooperKit({ size: '4k' })
import { spawn } from 'node:child_process';
import { ROOT } from './rig.mjs';
const run = (cmd, ...args) => new Promise((ok, no) => spawn(cmd, args, { stdio: 'inherit', cwd: ROOT }).on('error', no).on('exit', c => (c ? no(new Error(`${args[0]} 失敗，代碼 ${c}`)) : ok())));
const node = (f, ...a) => run(process.execPath, `tools/char/${f}`, ...a), t0 = performance.now();
await Promise.all([node('build_tex.mjs', ...process.argv.slice(2)), node('build_mesh.mjs'), node('build_anim.mjs')]);
await run('python', 'tools/char/credits.py');
console.log(`完成，${((performance.now() - t0) / 1000).toFixed(1)} 秒`);
