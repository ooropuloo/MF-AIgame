/** 圖集配置，單位是 2048 圖集的像素。uv 是來源貼圖取用的範圍 [u0,v0,u1,v1]。
 *  bump：法線強度；來源布料的摺痕是烤死的，照原值打光會像緞面。
 *  spec：高光倍率，寫進頂點色 alpha。黑布的底色只有 0.03，介電質預設的 4% 高光會比漫射還亮，看起來像皮衣。
 *  blank：來源貼圖上有真實品牌標誌的範圍（磚內 0..1），用外緣顏色抹平。
 *  yup：來源法線是「影像往上為 +y」。敵兵的 V 向下，著色器要的是往下為 +y，所以這幾格要翻綠色通道（用可積性檢定逐格量過）。
 *  gain：來源是黑色裝備，先提亮再存 8 位元，材質顏色再乘回去，暗部才不會斷階。 */
export const SIZE = 2048, PAD = 6, GAIN = 2.2;
export const TILES = {
  uniform: { src: 'body', yup: 1, mat: 'uniform', at: [0, 0, 1024, 1024], uv: [0, 0, 1, 1], rough: [0.94, 1], tint: 0.85, bump: 0.7, spec: 0.22 },
  helmet: { src: 'body', mat: 'helmet', at: [1024, 0, 640, 640], uv: [0, 0, 1, 1], rough: [0.58, 0.88], tint: 0.66, spec: 0.7 },
  mask: { src: 'body', mat: 'mask', at: [1664, 0, 384, 640], uv: [0, 0, 0.6, 1], rough: [0.75, 1], tint: 0.42, spec: 0.3 },
  nvg: { src: 'body', mat: 'night_vis_goggles', at: [1024, 640, 384, 384], uv: [0, 0, 1, 1], rough: [0.35, 0.7], tint: 0.9 },
  gloves: { src: 'body', yup: 1, mat: 'gloves', at: [1408, 640, 512, 320], uv: [0, 0, 1, 0.64], rough: [0.76, 1], tint: 0.8, bump: 0.75, spec: 0.45 },
  face: { src: 'body', yup: 1, mat: 'face', at: [1920, 640, 128, 64], uv: [0, 0.37, 0.9, 0.64], rough: [0.7, 0.9], tint: 0.03, spec: 0.3 },
  eyes: { src: 'body', mat: 'eyes', at: [1920, 704, 128, 128], uv: [0, 0, 1, 1], rough: [0.3, 0.4], tint: 0.02 },
  boots: { src: 'body', yup: 1, mat: 'boots', at: [0, 1024, 512, 512], uv: [0, 0, 1, 1], rough: [0.62, 0.95], tint: 1.5, spec: 0.7 },
  pouch: { src: 'body', mat: 'pouch', at: [512, 1024, 512, 512], uv: [0, 0, 1, 1], rough: [0.9, 1], tint: 0.85, bump: 0.8, spec: 0.3 },
  mags: { src: 'body', yup: 1, mat: 'lambert1.003', at: [1024, 1024, 384, 384], uv: [0, 0, 1, 1], rough: [0.35, 0.75], tint: 0.3 },
  m4: { src: 'm4', mat: 'M_M4A1', at: [0, 1536, 512, 512], uv: [0, 0, 1, 1], rough: [0.34, 0.78], tint: 0.32 },
  akBody: { src: 'ak', mat: 'AK47PhosphateSteel', at: [512, 1536, 384, 384], uv: [0, 0, 1, 1], rough: [0.38, 0.8], tint: 1.4 },
  akRecv: { src: 'ak', mat: 'AK47BluedReceiverSteel', at: [896, 1536, 256, 256], uv: [0, 0, 1, 1], rough: [0.34, 0.75], tint: 1.4 },
  akBolt: { src: 'ak', mat: 'AK47WornBoltSteel', at: [1152, 1536, 256, 256], uv: [0, 0, 1, 1], rough: [0.3, 0.7], tint: 2 },
  akWood: { src: 'ak', mat: 'AK47LaminatedWoodPBR', at: [896, 1792, 256, 256], uv: [0, 0, 1, 1], rough: [0.4, 0.8], tint: 1.1 },
  akMag: { src: 'ak', mat: 'AK47BakeliteMagazine', at: [1152, 1792, 256, 256], uv: [0, 0, 1, 1], rough: [0.4, 0.8], tint: 1.1 },
  scope: { src: 'optics', mat: 'NFO_Body', at: [1408, 1536, 384, 384], uv: [0, 0, 1, 1], rough: [0.3, 0.7], tint: 0.4, blank: [0.5, 0.27, 0.65, 0.42] },
  micro: { src: 'optics', mat: 'Material.001', at: [1792, 1536, 256, 256], uv: [0, 0, 1, 1], rough: [0.3, 0.7], tint: 0.7 },
  armor: { ph: 'green_metal_rust', yup: 1, at: [1408, 1024, 512, 512], uv: [0, 0, 1, 1], rough: [0.5, 0.8], tint: 0.15, bump: 1.6, mono: 1, spec: 0.7 },
  plain: { flat: [0.013, 0.0134, 0.014], roughFlat: 0.66, metalFlat: 0, at: [1792, 1792, 128, 128], uv: [0, 0, 1, 1] },
};
/** 來源 uv → 圖集 uv（0..1，V 向下，與 glTF 相同）。 */
export function mapUV(tile, u, v) {
  const [x, y, w, h] = tile.at, [u0, v0, u1, v1] = tile.uv;
  const s = Math.min(Math.max((u - u0) / (u1 - u0), 0), 1), t = Math.min(Math.max((v - v0) / (v1 - v0), 0), 1);
  return [(x + PAD + s * (w - 2 * PAD)) / SIZE, (y + PAD + t * (h - 2 * PAD)) / SIZE];
}
