// 電腦版貼圖（BC7）最大的一層佔四分之三的下載量：建置時拆成另一個檔 <名稱>.0.bc7，遊戲先用小的開場，進選單後再背景補上（src/core/textures.js 的 step）。
// 只處理建置結果，專案裡的原檔不動。主檔檔頭的第一層長度寫 0，代表那一層在另一個檔。
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { promisify } from 'node:util';
const gzip = promisify(zlib.gzip), { readFile, writeFile } = fs.promises;
export async function split(dir) {
  const root = path.join(dir, 'assets/tex/bc7'); if (!fs.existsSync(root)) return '沒有 BC7 貼圖，不用拆';
  const list = fs.readdirSync(root, { recursive: true }).map(f => path.join(root, f)).filter(f => /(?<!\.0)\.bc7$/.test(f)); let i = 0, n = 0, a = 0, b = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (i < list.length) {
      const f = list[i++], raw = zlib.gunzipSync(await readFile(f)), w = raw.readUInt16LE(4), lv = raw.readUInt16LE(8), len = raw.readUInt32LE(12), o = 12 + lv * 4; if (w < 1024 || lv < 2 || !len) continue;
      const head = Buffer.from(raw.subarray(0, o)); head.writeUInt32LE(0, 12); const [s, t] = await Promise.all([gzip(Buffer.concat([head, raw.subarray(o + len)]), { level: 7 }), gzip(raw.subarray(o, o + len), { level: 7 })]);
      await Promise.all([writeFile(f, s), writeFile(f.replace(/\.bc7$/, '.0.bc7'), t)]); n++; a += s.length; b += t.length;
    }
  }));
  return `拆 ${n} 張貼圖：先載 ${(a / 1048576).toFixed(1)} MB，之後再補 ${(b / 1048576).toFixed(1)} MB`;
}
