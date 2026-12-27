import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs'; import path from 'node:path'; import { split } from './tools/tex/split.mjs';
const v = JSON.parse(readFileSync(new URL('./package.json', import.meta.url))).version, d = new Date(), z = n => String(n).padStart(2, '0');
const build = `v${v}　${d.getFullYear()}.${z(d.getMonth() + 1)}.${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;
let out; const splitTex = { name: 'split-tex', apply: 'build', configResolved(c) { out = c.build.copyPublicDir && path.resolve(c.root, c.build.outDir); }, async closeBundle() { if (out) console.log(await split(out)); } };   // 單人版自己複製素材，拆檔在 tools/pages.mjs 做
export default defineConfig({
  plugins: [splitTex],
  base: './', define: { __BUILD__: JSON.stringify(build), __SOLO__: process.env.COLD_SOLO === '1' /* 單人版（tools/pages.mjs --solo）：放只能放檔案的主機，沒有伺服器可接多人連線和回報 */, __CLOUD__: process.env.COLD_CLOUD === '1' /* 雲端版（tools/pages.mjs）：房間、人數統計由 cloud/ 收 */ },
  server: { host: '127.0.0.1' /* 開發伺服器讀得到整個專案，只給本機用；要給別人玩請用 start.ps1 */, port: 6100, strictPort: true, proxy: { '/net': { target: 'ws://127.0.0.1:6103', ws: true } }, watch: { ignored: ['**/bake/**', '**/assets_src/**', '**/compare/**', '**/tools/**', '**/dist-pages/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
});
