import * as THREE from 'three';

const SRGB = new Set(['brick', 'floor_tile', 'floor_conc', 'floor_l5_asph', 'floor_l5_pave', 'floor_l6_path', 'floor_l6_tatami', 'floor_l6_earth', 'floor_l6_board', 'debris', 'rust', 'rubble']);
// 低頻的髒污與灰泥斜看不會糊，各向異性過濾省下來給磚縫與地磚
const ANISO = { grunge: 1, plaster: 1, paint_a: 2, paint_n: 2, break: 2, wood_a: 2, wood_n: 2, metal_a: 1, metal_n: 1, rust: 1 };
export class Textures {
  constructor(engine, base = 'assets/tex/') {
    this.e = engine; this.base = base; this.map = new Map(); this.pending = new Set(); this.more = []; this.up = []; this.busy = this.n = 0; this.maxSize = engine.q.texSize; const gl = engine.gl;
    // 新 iPhone 兩種都支援：手機一律先用 ASTC（1K，下載量是 BC7 的五分之一）
    const bc = gl.getExtension('EXT_texture_compression_bptc') && ['bc7', THREE.RGBA_BPTC_Format], as = gl.getExtension('WEBGL_compressed_texture_astc') && ['astc', null], phone = matchMedia('(pointer: coarse)').matches; this.fmt = (phone ? as || bc : bc || as) || null; this.packed = new Set();
  }
  /** 顯卡壓縮版的清單：佔用是原圖的四分之一，讀取也快；沒有清單或不支援就用 WebP。 */
  async init() { if (!this.fmt || new URLSearchParams(location.search).has('webp')) return this; const l = await fetch(`${this.base}${this.fmt[0]}/list.json`).then(r => r.json()).catch(() => []); this.packed = new Set(l); return this; }
  get(name, { srgb = SRGB.has(name), flip = true, wrap = THREE.RepeatWrapping, aniso, mips = true, url } = {}) {
    if (this.map.has(name)) return this.map.get(name);
    const pk = !url && this.packed.has(name), t = pk ? new THREE.CompressedTexture([], 4, 4) : new THREE.Texture(); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = wrap; t.anisotropy = Math.min(this.e.q.aniso, aniso ?? ANISO[name] ?? 4); t.flipY = false; t.generateMipmaps = mips && !pk;
    t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.premultiplyAlpha = false; this.map.set(name, t);
    const file = pk && `${this.base}${this.fmt[0]}/${name}`, p = (pk ? fetchBin(`${file}.${this.fmt[0]}`).then(b => { this.unpack(b, t, file); this.e.r.initTexture(t); t.mipmaps = []; })
      : loadBitmap(url || `${this.base}${name}.webp`, flip, mips ? this.maxSize : 0).then(b => { t.image = b; t.needsUpdate = true; this.e.r.initTexture(t); b.close?.(); })).finally(() => this.pending.delete(p)); this.pending.add(p); p.catch(() => {});
    return t;
  }
  unpack(buf, t, file) {
    const v = new DataView(buf), w = v.getUint16(4, true), h = v.getUint16(6, true), n = v.getUint16(8, true), blk = v.getUint16(10, true); let o = 12 + n * 4, top; const m = [];
    for (let i = 0; i < n; i++) { const l = v.getUint32(12 + i * 4, true), W = Math.max(1, w >> i), H = Math.max(1, h >> i); if (!l) top = { t, url: `${file}.0.bc7`, w: W, h: H, rest: m, miss: 0 }; else if (W <= this.maxSize) m.push({ data: new Uint8Array(buf, o, l), width: W, height: H }); o += l; }
    if (top) this.more.push(top); t.mipmaps = m; t.image = { width: m[0].width, height: m[0].height }; t.format = blk ? THREE[`RGBA_ASTC_${blk}x${blk}_Format`] : THREE.RGBA_BPTC_Format; t.needsUpdate = true;
  }
  /** 正式版把最大的一層拆成另一個檔（tools/tex/split.mjs）：先用小的開場，之後每畫一格來這裡一次，背景下載、隔幾格補上一張。載關卡時讓路；低畫質用不到最大的一層，就一直放著。 */
  step() {
    if (this.up.length && !(++this.n % 4)) { const [j, b] = this.up.shift(), t = j.t; t.mipmaps = [{ data: new Uint8Array(b), width: j.w, height: j.h }, ...j.rest]; t.image = { width: j.w, height: j.h }; t.dispose(); t.needsUpdate = true; this.e.r.initTexture(t); t.mipmaps = []; }
    if (this.busy > 2 || this.pending.size || this.up.length > 3) return; const i = this.more.findIndex(j => j.w <= this.maxSize); if (i < 0) return;
    const [j] = this.more.splice(i, 1); this.busy++; fetchBin(j.url).then(b => this.up.push([j, b]), () => { if (++j.miss < 3) this.more.push(j); }).finally(() => this.busy--);
  }
  /** 全部補完才回來（截圖、錄影用）。 */
  async full() { while (this.up.length || this.busy || this.more.some(j => j.w <= this.maxSize)) { this.step(); await new Promise(r => setTimeout(r, 4)); } }
  /** 等到目前下載中的貼圖全部就緒。角色、槍、關卡、戰車是同時載入的，每一條線都要等到全部，不能互相搶清單。 */
  async done(cb) { let n = 0; const a = [...this.pending]; await Promise.all(a.map(p => p.then(() => cb?.(++n / a.length)))); }
}
export async function loadBitmap(url, flip, max = 0) {
  const r = await fetch(url); if (!r.ok) throw new Error(`讀不到 ${url}（${r.status}）`);
  const blob = await r.blob(), o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: flip ? 'flipY' : 'none' };
  let b = await createImageBitmap(blob, o);
  if (max && b.width > max) { const k = max / b.width, w = max, h = Math.round(b.height * k); b.close(); b = await createImageBitmap(blob, { ...o, resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' }); }
  return b;
}
export async function fetchBin(url, onProgress) {
  const r = await fetch(url); if (!r.ok) throw new Error(`讀不到 ${url}（${r.status}）`);
  const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2);
  // 有些伺服器會自動解 .gz（加 Content-Encoding），有些不會：看檔頭決定
  if (h[0] === 0x1f && h[1] === 0x8b) return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return b;
}
