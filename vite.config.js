import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
const v = JSON.parse(readFileSync(new URL('./package.json', import.meta.url))).version, d = new Date(), z = n => String(n).padStart(2, '0');
const build = `v${v}　${d.getFullYear()}.${z(d.getMonth() + 1)}.${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;
export default defineConfig({
  base: './', define: { __BUILD__: JSON.stringify(build) },
  server: { host: '127.0.0.1' /* 開發伺服器讀得到整個專案，只給本機用；要給別人玩請用 start.ps1 */, port: 6100, strictPort: true, proxy: { '/net': { target: 'ws://127.0.0.1:6103', ws: true } }, watch: { ignored: ['**/bake/**', '**/assets_src/**', '**/compare/**', '**/tools/**'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
});
