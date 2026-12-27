// 雲端不准在執行中編譯 WebAssembly，物理引擎的 compat 版卻是把檔案塞在 JS 裡當場編譯。
// 這裡把編譯那一步換成部署時就編好的同一個檔。gen/ 由 tools/cloud.mjs 產生：JS 裡那 4 MB 的字串已經拿掉。
import wasm from './gen/rapier.wasm';
const real = WebAssembly.instantiate; let mem = null;
WebAssembly.instantiate = async (src, imports) => { const i = await real.call(WebAssembly, src instanceof WebAssembly.Module ? src : wasm, imports); mem = i.exports.memory; return i; };
/** 物理引擎用了多少記憶體（位元組），本機試跑時看 */
export const memory = () => mem?.buffer.byteLength ?? 0;
