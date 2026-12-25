import sharp from 'sharp';
import fs from 'node:fs';
import { readGLB, SRC, OUT, ROOT } from './rig.mjs';
import { SIZE, PAD, GAIN, TILES } from './atlas.mjs';
const size = +(process.argv.find(a => a.startsWith('--size='))?.split('=')[1] || 2048), K = size / SIZE, tag = size / 1024 + 'k';
const docs = Object.fromEntries(await Promise.all(['body', 'm4', 'ak', 'optics'].map(async k => [k, await readGLB(SRC[k])])));
const PH = f => sharp(f).metadata().then(m => ({ getSize: () => [m.width, m.height], getImage: () => fs.readFileSync(f) }));
const mat = t => docs[t.src].getRoot().listMaterials().find(m => m.getName() === t.mat);
const s2l = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), l2s = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const LUT = Float32Array.from({ length: 256 }, (_, i) => s2l(i / 255));
async function crop(tex, t, w, h) {
  if (!tex) return null;
  const [W, H] = tex.getSize(), [u0, v0, u1, v1] = t.uv, x = Math.round(u0 * W), y = Math.round(v0 * H);
  return sharp(Buffer.from(tex.getImage())).removeAlpha().toColourspace('srgb').extract({ left: x, top: y, width: Math.round(u1 * W) - x, height: Math.round(v1 * H) - y }).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
}
const layers = { color: [], normal: [], orm: [] };
await Promise.all(Object.entries(TILES).map(async ([name, t]) => {
  const [X, Y, W, H] = t.at.map(v => v * K), p = PAD * K, w = W - 2 * p, h = H - 2 * p, n = w * h;
  let c, nm, orm;
  if (t.flat) {
    c = Buffer.alloc(n * 3); nm = Buffer.alloc(n * 3); orm = Buffer.alloc(n * 3);
    for (let i = 0; i < n; i++) { t.flat.forEach((v, k) => { c[i * 3 + k] = l2s(Math.min(1, v * GAIN)) * 255; }); nm[i * 3] = nm[i * 3 + 1] = 128; nm[i * 3 + 2] = 255; orm[i * 3] = 255; orm[i * 3 + 1] = t.roughFlat * 255; orm[i * 3 + 2] = t.metalFlat * 255; }
  } else {
    const m = t.ph ? null : mat(t), files = t.ph && await Promise.all(['diff', 'nor', 'arm'].map(k => PH(`${ROOT}/assets_src/ph/tex/${t.ph}/${k}.jpg`))), [tc, tn, tr, to] = files ? [...files, files[2]] : [m.getBaseColorTexture(), m.getNormalTexture(), m.getMetallicRoughnessTexture(), m.getOcclusionTexture()];
    const f = m?.getBaseColorFactor() ?? [1, 1, 1], [base, nrm, mr, occ] = await Promise.all([tc, tn, tr, to].map(x => crop(x, t, w, h)));
    const [r0, r1] = t.rough, rf = m?.getRoughnessFactor() ?? 1, mf = m?.getMetallicFactor() ?? 1;
    c = Buffer.alloc(n * 3); nm = nrm ?? Buffer.alloc(n * 3); orm = Buffer.alloc(n * 3);
    for (let i = 0; i < n; i++) {
      const l = [0, 1, 2].map(k => LUT[base[i * 3 + k]] * f[k] * t.tint), g = (l[0] + l[1] + l[2]) / 3;
      // 壓低來源的雜色，只留一點暖黑，貼近標竿的黑色裝備
      for (let k = 0; k < 3; k++) c[i * 3 + k] = Math.round(l2s(Math.min(1, (g + (l[k] - g) * (t.mono ? 0.06 : 0.28)) * [1.12, 1, 0.88][k] * GAIN)) * 255);
      if (nrm && t.bump) for (let k = 0; k < 2; k++) nm[i * 3 + k] = Math.round(127.5 + (nm[i * 3 + k] - 127.5) * t.bump);
      if (nrm && t.yup) nm[i * 3 + 1] = 255 - nm[i * 3 + 1];
      if (!nrm) { nm[i * 3] = nm[i * 3 + 1] = 128; nm[i * 3 + 2] = 255; }
      const rr = mr ? (mr[i * 3 + 1] / 255) * rf : rf;
      orm[i * 3] = occ ? occ[i * 3] : 255; orm[i * 3 + 1] = Math.round((r0 + (r1 - r0) * Math.min(1, rr)) * 255); orm[i * 3 + 2] = Math.round((mr ? mr[i * 3 + 2] / 255 : 1) * mf * 255);
    }
  }
  if (t.blank) {
    const [u0, v0, u1, v1] = t.blank, x0 = Math.round(u0 * w), x1 = Math.round(u1 * w), y0 = Math.round(v0 * h), y1 = Math.round(v1 * h);
    for (const [b, flat] of [[c], [nm, [128, 128, 255]], [orm]]) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let k = 0; k < 3; k++) { const f = (x - x0) / (x1 - x0), L = b[(y * w + x0 - 1) * 3 + k], R = b[(y * w + x1) * 3 + k]; b[(y * w + x) * 3 + k] = flat ? flat[k] : L + (R - L) * f; }
  }
  const put = async (k, b) => layers[k].push({ input: await sharp(b, { raw: { width: w, height: h, channels: 3 } }).extend({ top: p, bottom: p, left: p, right: p, extendWith: 'copy' }).png({ compressionLevel: 1 }).toBuffer(), left: X, top: Y });
  await Promise.all([put('color', c), put('normal', nm), put('orm', orm)]);
}));
fs.mkdirSync(OUT, { recursive: true });
const Q = { color: { quality: 88 }, normal: { quality: 90, smartSubsample: true }, orm: { quality: 84, smartSubsample: true } }, BG = { color: '#1a1b1c', normal: '#8080ff', orm: '#ffb000' };
await Promise.all(Object.entries(layers).map(async ([k, l]) => { const f = `${OUT}/atlas_${k}_${tag}.webp`; await sharp({ create: { width: size, height: size, channels: 3, background: BG[k] } }).composite(l).webp({ ...Q[k], effort: 4 }).toFile(f); console.log(f.split('/').pop(), (fs.statSync(f).size / 1024 | 0) + 'KB'); }));
