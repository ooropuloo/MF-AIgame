import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { dynMaterial, lensMaterial, markView } from '../core/dynamic.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), ZERO = V(0, 0, 0), damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt), DEG = Math.PI / 180;
/** 姿勢都在相機座標（右、上、後），單位公尺與度。 */
export const POSE = {
  hip: { p: V(.066, -.186, -.302), r: V(.6, 1.6, -2) },
  ads: { p: V(0, 0, 0), r: V(0, 0, 0) },
  sprint: { p: V(.05, -.17, -.20), r: V(-14, 42, 16) },
  low: { p: V(.09, -.30, -.18), r: V(-34, 10, -6) },
};
/** 火箭筒扛在右肩：筒軸在畫面右下，尾端從鏡頭旁邊往後伸。 */
export const POSE_RPG = {
  hip: { p: V(.135, -.200, -.420), r: V(1.0, 2.4, -3) },
  sprint: { p: V(.10, -.235, -.36), r: V(10, 34, 14) },
  low: { p: V(.12, -.27, -.33), r: V(26, 10, -6) },
};
/** 手槍：雙手往前伸直，槍在畫面中間偏右 */
export const POSE_PISTOL = { hip: { p: V(.085, -.160, -.58), r: V(1.5, 2.5, -2) }, sprint: { p: V(.06, -.25, -.50), r: V(-22, 26, 8) }, low: { p: V(.10, -.42, -.42), r: V(-36, 8, -4) } };
/** 火焰槍：抱在腰邊，噴嘴朝前 */
export const POSE_FLAME = { hip: { p: V(.092, -.205, -.285), r: V(2.4, 3.2, -4) }, sprint: { p: V(.06, -.19, -.20), r: V(-12, 40, 14) }, low: { p: V(.10, -.31, -.18), r: V(-30, 10, -6) } };
const POSES = { rpg: POSE_RPG, pistol: POSE_PISTOL, flame: POSE_FLAME };
/**
 * 動作時間軸。gun：[秒, x,y,z(公尺), 俯仰,左右,側傾(度)] 疊加在姿勢上；hand：左手離開護木的位移（槍座標，公尺）；
 * mag：彈匣跟著左手的時段 [拔出, 換匣, 插入]；ev：[秒, 事件名]，由武器程式接去放音效與補彈。
 */
const GRIP = [.012, -.088, .172], AWAY = [-.03, -.36, .20], BOLT = [-.022, .040, .196], PUSH = [0, -.012, -.172], PGRIP = [-.012, -.062, .030], PAWAY = [-.06, -.30, .06], PSLIDE = [.012, .098, -.010];
export const ACTS = {
  draw: { dur: .62, gun: [[0, .02, -.24, .06, -38, 12, -8], [.34, -.004, .012, 0, 3, -1, 1], [.62, 0, 0, 0, 0, 0, 0]] },
  reload: { dur: 1.95, gun: [[0, 0, 0, 0, 0, 0, 0], [.26, -.055, .122, -.052, 21, 17, -37], [.44, -.055, .104, -.046, 18, 18, -40], [.58, -.051, .126, -.052, 23, 17, -36], [1.10, -.055, .118, -.050, 21, 18, -38], [1.34, -.050, .144, -.056, 25, 16, -35], [1.48, -.048, .112, -.050, 18, 16, -33], [1.95, 0, 0, 0, 0, 0, 0]],
    hand: [[0, 0, 0, 0], [.28, ...GRIP], [.40, ...GRIP], [.62, ...AWAY], [.92, ...AWAY], [1.20, GRIP[0], GRIP[1] - .055, GRIP[2] + .01], [1.32, ...GRIP], [1.46, ...GRIP], [1.84, 0, 0, 0], [1.95, 0, 0, 0]], mag: [.40, .74, 1.32], ev: [[.02, 'cloth'], [.38, 'mag_out'], [1.27, 'mag_in'], [1.32, 'full']] },
  reload_empty: { dur: 2.45, gun: [[0, 0, 0, 0, 0, 0, 0], [.24, -.055, .122, -.052, 21, 17, -37], [.42, -.055, .102, -.046, 17, 18, -41], [.56, -.051, .126, -.052, 23, 17, -36], [1.04, -.055, .118, -.050, 21, 18, -38], [1.28, -.050, .146, -.056, 26, 16, -35], [1.42, -.050, .110, -.048, 17, 17, -30], [1.76, -.046, .078, -.030, 12, 20, -20], [1.84, -.042, .084, -.012, 15, 19, -23], [2.45, 0, 0, 0, 0, 0, 0]],
    hand: [[0, 0, 0, 0], [.26, ...GRIP], [.38, ...GRIP], [.58, ...AWAY], [.86, ...AWAY], [1.14, GRIP[0], GRIP[1] - .055, GRIP[2] + .01], [1.26, ...GRIP], [1.38, ...GRIP], [1.66, BOLT[0] - .035, BOLT[1], BOLT[2]], [1.78, ...BOLT], [1.90, BOLT[0] - .02, BOLT[1] - .01, BOLT[2]], [2.30, 0, 0, 0], [2.45, 0, 0, 0]], mag: [.38, .70, 1.26], ev: [[.02, 'cloth'], [.36, 'mag_out'], [1.21, 'mag_in'], [1.77, 'bolt'], [1.80, 'full']] },
  // 手槍換彈：槍往內側轉，左手抽掉彈匣、換一個推上去，再拉滑套。左手的位移相對於握槍的位置（hold）
  p_reload: { dur: 1.75, grip: PGRIP, gun: [[0, 0, 0, 0, 0, 0, 0], [.22, -.030, .058, .040, 20, 14, -22], [.40, -.030, .048, .042, 17, 15, -25], [.95, -.030, .056, .040, 19, 14, -22], [1.12, -.028, .076, .038, 23, 13, -20], [1.24, -.026, .056, .034, 16, 12, -14], [1.42, -.020, .050, .030, 12, 8, -8], [1.75, 0, 0, 0, 0, 0, 0]],
    hand: [[0, 0, 0, 0], [.20, ...PGRIP], [.32, ...PGRIP], [.52, ...PAWAY], [.74, ...PAWAY], [.98, PGRIP[0], PGRIP[1] - .05, PGRIP[2] + .01], [1.08, ...PGRIP], [1.16, ...PGRIP], [1.34, ...PSLIDE], [1.44, PSLIDE[0], PSLIDE[1], PSLIDE[2] + .03], [1.62, 0, 0, 0], [1.75, 0, 0, 0]], mag: [.32, .62, 1.08], ev: [[.02, 'cloth'], [.30, 'mag_out'], [1.05, 'mag_in'], [1.42, 'slide'], [1.44, 'full']] },
  // 拉栓：右手離開握把抓住槍機柄，抬起、往後拉、推回、壓下。right：右手相對握把的位移；pull：[秒, 槍機轉的角度, 往後拉幾公尺]
  bolt: { dur: 1.02, gun: [[0, 0, 0, 0, 0, 0, 0], [.22, -.012, .010, .008, 3, 2, -9], [.40, -.016, .012, .030, 5, 3, -12], [.62, -.012, .010, .002, 2, 2, -9], [1.02, 0, 0, 0, 0, 0, 0]],
    right: [[0, 0, 0, 0], [.20, .052, .069, -.049], [.30, .043, .127, -.049], [.44, .043, .127, .031], [.60, .043, .127, -.049], [.70, .052, .069, -.049], [.96, 0, 0, 0], [1.02, 0, 0, 0]], pull: [[0, 0, 0], [.20, 0, 0], [.30, 62, 0], [.44, 62, .080], [.60, 62, 0], [.70, 0, 0], [1.02, 0, 0]], ev: [[.24, 'bolt_open'], [.42, 'bolt_shell'], [.58, 'bolt_close']] },
  melee: { dur: .58, gun: [[0, 0, 0, 0, 0, 0, 0], [.09, .035, -.02, .07, -6, -16, -14], [.19, -.105, .055, -.13, 14, 58, 34], [.27, -.115, .045, -.12, 10, 62, 36], [.58, 0, 0, 0, 0, 0, 0]], ev: [[.05, 'swing'], [.17, 'strike']] },
  holster: { dur: .30, gun: [[0, 0, 0, 0, 0, 0, 0], [.30, .04, -.30, .07, -36, 12, -9]], ev: [[.28, 'swap']] },
  // 左手放下去拿彈頭，從筒口前面推進去。hand 相對於托筒的位置；round：[彈頭出現在手上, 插到底] 之間彈頭跟著左手走
  rpg_reload: { dur: 2.35, gun: [[0, 0, 0, 0, 0, 0, 0], [.36, -.066, .030, .100, 21, 17, -18], [.80, -.068, .022, .095, 19, 18, -19], [1.18, -.066, .032, .100, 22, 16, -17], [1.44, -.066, .038, .134, 24, 16, -18], [1.56, -.066, .028, .106, 21, 16, -17], [2.35, 0, 0, 0, 0, 0, 0]],
    hand: [[0, 0, 0, 0], [.40, -.10, -.34, -.02], [.72, -.12, -.36, -.06], [1.12, PUSH[0] - .004, PUSH[1] - .006, PUSH[2] - .215], [1.22, PUSH[0], PUSH[1], PUSH[2] - .195], [1.46, ...PUSH], [1.60, ...PUSH], [2.05, 0, 0, 0], [2.35, 0, 0, 0]], round: [.72, 1.46], ev: [[.04, 'cloth'], [1.20, 'rocket_in'], [1.46, 'rocket_full']] },
  throw: { dur: .84, gun: [[0, 0, 0, 0, 0, 0, 0], [.20, .045, -.085, .05, -16, -12, 9], [.48, .055, -.095, .06, -18, -14, 11], [.84, 0, 0, 0, 0, 0, 0]], hand: [[0, 0, 0, 0], [.13, -.05, -.26, .20], [.24, -.06, -.02, .24], [.32, -.02, .21, .10], [.40, .07, .15, -.12], [.50, .07, -.10, -.06], [.68, -.02, -.10, .06], [.84, 0, 0, 0]], ev: [[.10, 'pin'], [.39, 'release']] },
  // 左手舉到面前張開，往下一壓
  cast: { dur: .92, gun: [[0, 0, 0, 0, 0, 0, 0], [.22, .05, -.07, .05, -12, -10, 8], [.50, .055, -.085, .06, -15, -12, 10], [.92, 0, 0, 0, 0, 0, 0]], hand: [[0, 0, 0, 0], [.14, -.05, -.16, .12], [.28, .02, .10, -.02], [.40, .06, .19, -.10], [.52, .07, .05, -.17], [.72, -.02, -.08, .02], [.92, 0, 0, 0]], ev: [[.12, 'chant'], [.46, 'cast']] },
};
/** 關鍵影格取樣，段落之間用 smoothstep，節奏由時間間距決定。 */
function key(T, t, out) { let i = 0; while (i < T.length - 1 && T[i + 1][0] <= t) i++; const a = T[i], b = T[Math.min(i + 1, T.length - 1)], s = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 0, k = s * s * (3 - 2 * s); for (let j = 1; j < a.length; j++) out[j - 1] = a[j] + (b[j] - a[j]) * k; return out; }
export const EYE = globalThis.matchMedia?.('(pointer: coarse)').matches ? .096 : .107;   // 開鏡時眼睛到目鏡面的距離：越遠鏡筒越小、兩側看得到越多；手機螢幕小，鏡筒留大一點才好瞄
export const EYE_S = EYE - .036, PIP_1X = 20.7;   // 狙擊鏡：眼睛更近、鏡筒更大；鏡內視角＝這個數字除以倍率（六倍時四十五公尺外看起來像七公尺半）
export const PIP_FOV = 1.012 / EYE;   // 鏡內畫面的視角跟著鏡筒大小走，倍率才會固定

export class ViewModel {
  constructor(e) { this.e = e; this.root = new THREE.Group(); this.root.name = 'viewmodel'; this.gun = new THREE.Group(); this.root.add(this.gun); this.ads = 0; this.pose = { p: POSE.hip.p.clone(), r: POSE.hip.r.clone() }; this.rec = { p: V(0, 0, 0), v: V(0, 0, 0), r: V(0, 0, 0), rv: V(0, 0, 0) }; this.sway = V(0, 0, 0); this.rackK = 0; this.bob = 0; this.t = 0; }
  async load(base = 'assets/weapon/') {
    const e = this.e, l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); const [g, s, ps, fl] = await Promise.all(['m4', 'scope', 'pistol', 'flamer'].map(n => l.loadAsync(`${base}${n}.glb`)));
    const mx = new THREE.AnimationMixer(g.scene); mx.clipAction(g.animations[0]).play(); mx.setTime(0); this.node = {}; g.scene.traverse(o => { this.node[o.name] = o; });
    for (const o of [this.node.RearIronSight]) if (o) o.visible = false;
    g.scene.traverse(o => { if (!o.isMesh) return; const m = o.material, arms = m.name === 'arms'; for (const t of [m.map, m.normalMap, m.metalnessMap]) if (t) t.anisotropy = 4;
      o.material = arms ? dynMaterial(e, { map: m.map, nor: m.normalMap, orm: m.metalnessMap, tint: [.30, .30, .31], rough: 1, metal: 0, roughAdd: .05, view: true, desat: .35 }) : dynMaterial(e, { map: m.map, nor: m.normalMap, orm: m.metalnessMap, tint: [.17, .172, .18], rough: .85, metal: .55, roughAdd: .10, view: true, desat: .3 }); markView(e, o); });
    g.scene.scale.setScalar(.5); this.gun.add(g.scene); this.model = g.scene; this.scope = s.scene; this.gun.add(s.scene);
    e.pip ??= new THREE.WebGLRenderTarget(384, 384, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: 4 });
    s.scene.traverse(o => { if (!o.isMesh) return; if (o.name === 'LensRear') { o.material = this.lens = lensMaterial(e, e.pip.texture); this.lensObj = o; } else if (o.name === 'LensFront') { o.material = lensMaterial(e, null); o.material.uniforms.uAds.value = 0; } else o.material = dynMaterial(e, { scope: true, view: true, side: THREE.DoubleSide }); markView(e, o); });
    // 導軌頂面高度直接從模型量，瞄準鏡底座才會貼住
    g.scene.updateMatrixWorld(true); const ray = new THREE.Raycaster(V(.0, 1, .04), V(0, -1, 0)); ray.layers.enable(1); const body = []; this.node.Body.traverse(o => o.isMesh && body.push(o)); const hits = [.0, .03, .06].map(z => { ray.ray.origin.set(.003, 1, z); return ray.intersectObjects(body)[0]?.point.y ?? -9; }); this.rail = Math.max(...hits);
    this.axisY = this.rail + .041; s.scene.position.set(.0045, this.axisY, .098); this.eyeOff = V(.0045, this.axisY, .098 + EYE);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.copy(this.node.MuzzleSocket.getWorldPosition(V(0, 0, 0))); this.gun.add(this.muzzle); this.port = new THREE.Object3D(); this.port.position.copy(this.node.EjectionPort.getWorldPosition(V(0, 0, 0))); this.gun.add(this.port); this.rigArms();
    this.m4 = [this.scope]; this.model.traverse(o => { if (o.isMesh && o.visible && !this.isArm(o)) this.m4.push(o); }); this.mz4 = this.muzzle.position.clone(); this.eye4 = this.eyeOff.clone(); this.port4 = this.port.position.clone(); this.side = { pistol: this.addPistol(ps.scene), flame: this.addFlamer(fl.scene) }; return this;
  }
  // ------------------------------------------------------------ 手槍、火焰槍
  /** 檔案裡的零件各包一層，動的時候只動外面那層（壓縮過的模型自己帶著縮放）。mat(零件名, 原本的材質) 回傳材質 */
  kitOf(scene, at, mat) { const g = new THREE.Group(), part = {}; g.position.copy(at); for (const o of [...scene.children]) { const h = part[o.name] = new THREE.Group(); h.add(o); g.add(h); o.traverse(m => { if (!m.isMesh) return; m.material = mat(o.name, m.material); markView(this.e, m); }); } g.visible = false; this.gun.add(g); return { g, part }; }
  addPistol(scene) {
    const at = V(.002, .004, .153), e = this.e, k = this.kitOf(scene, at, (n, m) => { for (const t of [m.map, m.normalMap, m.metalnessMap]) if (t) t.anisotropy = 4; return dynMaterial(e, { map: m.map, nor: m.normalMap, orm: m.metalnessMap, tint: [.62, .62, .64], rough: 1, metal: .72, roughAdd: .20, view: true, desat: .4 }); });
    return { ...k, mz: V(at.x, at.y + .062, at.z - .180), eye: V(at.x, at.y + .0885, at.z + .47), port: V(at.x + .016, at.y + .070, at.z - .035), hold: V(.024, -.004, .276), mag: k.part.Mag, reach: true };
  }
  addFlamer(scene) {
    const e = this.e, k = this.kitOf(scene, V(0, 0, 0), n => n === 'Tank' ? dynMaterial(e, { tint: [.082, .092, .042], rough: .55, metal: .15, colorAO: true, view: true }) : n === 'Band' ? dynMaterial(e, { tint: [.42, .25, .03], rough: .6, metal: 0, colorAO: true, view: true }) : dynMaterial(e, { scope: true, view: true, side: THREE.DoubleSide }));
    const mag = new THREE.Group(); for (const n of ['Tank', 'Band', 'Clamp']) mag.add(k.part[n]); mag.position.copy(this.magRest); k.g.add(mag); return { ...k, mz: V(0, .050, -.492), eye: V(0, .150, .300), port: this.port4, hold: null, mag, rest: this.magRest };
  }
  /** 開鏡時有沒有鏡內畫面 */
  get scoped() { return this.wp === 'm4' || this.wp === 'snipe'; }
  // ------------------------------------------------------------ 左手：兩段式 IK，肩膀在畫面外，伸不到時讓肩膀跟上
  rigArms() {
    this.gun.updateMatrixWorld(true); const inv = this.gun.matrixWorld.clone().invert(), M = o => new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), at = m => V(0, 0, 0).setFromMatrixPosition(m), Q = m => { const q = new THREE.Quaternion(); m.decompose(V(0, 0, 0), q, V(0, 0, 0)); return q; }, n = this.node;
    const S = M(n.UpArm_L), E = M(n.Forearm_L), W = M(n.IK_Hand_Cntrl_L); this.ik = { S: at(S), E: at(E), W: at(W), qS: Q(S), qE: Q(E), qP: Q(M(n.UpArm_L.parent)).invert(), sInv: M(n.UpArm_L.parent).invert(), hInv: M(n.IK_Hand_Cntrl_L.parent).invert() }; this.ik.a = this.ik.S.distanceTo(this.ik.E); this.ik.b = this.ik.E.distanceTo(this.ik.W); this.rightOff = V(0, 0, 0);
    { const S = M(n.UpArm_R), E = M(n.Forearm_R), W = M(n.IK_Hand_Cntrl_R), k = this.ikR = { S: at(S), E: at(E), W: at(W), qS: Q(S), qE: Q(E), qP: Q(M(n.UpArm_R.parent)).invert(), sInv: M(n.UpArm_R.parent).invert(), hInv: M(n.IK_Hand_Cntrl_R.parent).invert() }; k.a = k.S.distanceTo(k.E); k.b = k.E.distanceTo(k.W); }
    this.magRest = at(M(n.Magazine)); this.magInv = M(n.Magazine.parent).invert(); this.handOff = V(0, 0, 0); this.gunAdd = [0, 0, 0, 0, 0, 0];
    const g = new THREE.SphereGeometry(.031, 14, 10); g.scale(1, 1.18, 1); const lv = new THREE.BoxGeometry(.010, .058, .005); lv.translate(.021, .022, 0); const nk = new THREE.CylinderGeometry(.011, .013, .022, 10); nk.translate(0, .043, 0); this.nade = new THREE.Group(); const mat = dynMaterial(this.e, { tint: [.060, .072, .040], rough: .62, metal: .1, view: true }); for (const q of [g, lv, nk]) { const m = new THREE.Mesh(q, mat); this.nade.add(m); markView(this.e, m); } this.nade.visible = false; this.gun.add(this.nade);
  }
  // ------------------------------------------------------------ 狙擊槍
  /** 用到的關卡才載。鏡子跟卡賓槍共用同一顆，前面接一截長鏡筒；握把、彈匣、護木的位置跟卡賓槍對齊 */
  addSniper(base = 'assets/weapon/') { return this.snLoad ??= this.loadSniper(base).catch(e => { this.snLoad = null; console.warn('狙擊槍模型載入失敗', e); }); }
  async loadSniper(base) {
    const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); const { scene } = await l.loadAsync(base + 'sniper.glb'), e = this.e, sn = new THREE.Group(), at = this.scope.position; this.snp = {};
    for (const m of [...scene.children]) { this.snp[m.name] = m; m.material = m.name === 'Chassis' ? dynMaterial(e, { tint: [.098, .086, .060], rough: .74, metal: 0, colorAO: true, view: true }) : dynMaterial(e, { scope: true, view: true, side: THREE.DoubleSide }); m.frustumCulled = false; markView(e, m); sn.add(m); }
    this.snp.Bell.position.copy(at); this.snp.Bolt.position.set(0, .055, 0); this.snp.Mag.position.copy(this.magRest); this.mzS = V(0, .055, -.716); this.eyeS = V(at.x, at.y, at.z + EYE_S); sn.visible = false; this.gun.add(sn); this.sn = sn; if (this.lookK) this.setLook(...this.lookK);
  }
  // ------------------------------------------------------------ 火箭筒
  /** 扳機握把對到卡賓槍的握把，左手收到筒身前段；彈頭另外一件，打出去就藏起來。 */
  addLauncher(kit) {
    const M = tint => dynMaterial(this.e, { ...kit.src, tint, roughAdd: .05, view: true }), mk = (n, t) => { const m = new THREE.Mesh(kit.geo[n], M(t)); m.frustumCulled = false; this.rpg.add(m); markView(this.e, m); return m; }; this.rpg = new THREE.Group(); this.rpg.position.set(0, .077, .134); this.tube = mk('tube', [.30, .27, .25]); this.round = mk('round', [.20, .215, .145]); this.rpg.visible = false; this.gun.add(this.rpg);
    this.mzR = V(0, .077, .134 + kit.meta.muzzle); this.eyeR = V(kit.meta.sight[0], .077 + kit.meta.sight[1], .134 + kit.meta.rear[2] + .20);
  }
  /** 各關前景武器的明暗：k＝環境光倍率，arms＝袖子與手套另外乘的顏色。 */
  setLook(k = 1, arms = [1, 1, 1]) {
    this.lookK = [k, arms]; this.root.traverse(o => { const u = o.material?.uniforms; if (!u?.uAmb || !u.uTint) return; const b = o.material.userData.base ??= { amb: u.uAmb.value, tint: u.uTint.value.clone() }; u.uAmb.value = b.amb * k; if (this.isArm(o)) u.uTint.value.copy(b.tint).multiply(V(...arms)); });
  }
  isArm(o) { for (let p = o; p; p = p.parent) if (/^FPArms/.test(p.name)) return true; return false; }
  setWeapon(n) {
    const r = n === 'rpg' && !!this.rpg, s = n === 'snipe' && !!this.sn, K = this.side[n]; this.wp = r ? 'rpg' : s ? 'snipe' : K ? n : 'm4'; for (const o of this.m4) o.visible = this.wp === 'm4'; for (const k in this.side) this.side[k].g.visible = k === n; this.port.position.copy(K?.port || this.port4); if (s) this.scope.visible = true; if (this.rpg) this.rpg.visible = r; if (this.sn) this.sn.visible = s; this.muzzle.position.copy(K ? K.mz : r ? this.mzR : s ? this.mzS : this.mz4); this.eyeOff.copy(K ? K.eye : r ? this.eyeR : s ? this.eyeS : this.eye4); this.hold = r ? V(0, .032, .140) : K?.hold || null; if (!this.hold) this.ikOn = true;
  }
  play(name, speed = 1) { this.act = { ...ACTS[name], name, t: 0, speed, n: 0 }; return this.act; }
  stop() { this.act = null; this.round?.position.set(0, 0, 0); }
  get busy() { return !!this.act; }
  animate(dt) {
    const A = this.act, g = this.gunAdd, h = this.handOff; g.fill(0); h.set(0, 0, 0); this.rightOff?.set(0, 0, 0); let mag = null, hide = false;
    if (A) { const t0 = A.t; A.t += dt * A.speed; while (A.ev && A.n < A.ev.length && A.ev[A.n][0] <= A.t) { const e = A.ev[A.n++][1]; this.onAct?.(e, A.name); } key(A.gun, A.t, g); if (A.hand) h.fromArray(key(A.hand, A.t, [0, 0, 0])); if (A.right) this.rightOff.fromArray(key(A.right, A.t, [0, 0, 0])); if (A.mag) { const [a, s, b] = A.mag; if (A.t > a && A.t < b) { mag = h.clone().sub(V(...(A.grip || GRIP))); hide = A.t > s - .10 && A.t < s + .02; } } this.nade.visible = A.name === 'throw' && A.t > .10 && A.t < .39; if (this.act === A && A.t >= A.dur) this.act = null; } else this.nade.visible = false;
    if (this.round && A?.round) { const [a, b] = A.round; if (A.t >= a && A.t < b) { this.round.visible = true; this.round.position.copy(h).sub(V(...PUSH)); } else this.round.position.set(0, 0, 0); }
    if (!this.ik) return; const M = this.node.Magazine; M.visible = !hide && this.wp === 'm4'; const mp = this.magRest.clone(); if (mag) mp.add(mag); const K = this.side[this.wp]; if (K) { K.mag.visible = !hide; K.mag.position.copy(K.rest || ZERO); if (mag) K.mag.position.add(mag); if (K.part.Slide) K.part.Slide.position.z = .030 * Math.max(0, Math.min(1, this.rackK * 1.6)); } this.rackK = Math.max(0, this.rackK - dt * 11); if (this.wp === 'snipe') { const [a, z] = A?.pull ? key(A.pull, A.t, [0, 0]) : [0, 0], b = this.snp.Bolt; b.rotation.z = a * DEG; b.position.z = z; this.snp.Mag.visible = !hide; this.snp.Mag.position.copy(mp); } M.position.copy(mp.applyMatrix4(this.magInv));
  }
  /** 肩膀固定在鏡頭座標（畫面左下外側）、手肘朝下，槍怎麼轉都不會把手臂甩上來。 */
  solveArm() {
    if (!this.ik) return; const h = this.hold ? this.handOff.clone().add(this.hold) : this.handOff; const moved = h.lengthSq() > 1e-8; if (!moved && !this.ikOn) return; this.ikOn = moved; const { S, E, W, qS, qE, qP, sInv, hInv, a, b } = this.ik, T = W.clone().add(h), n = this.node; n.IK_Hand_Cntrl_L.position.copy(T.clone().applyMatrix4(hInv)); if (this.nade.visible) this.nade.position.copy(T).add(V(.045, .035, -.075));
    const qi = this.root.quaternion.clone().invert(), w = Math.min(1, h.length() / .10), s = S.clone().lerp(V(-.185, -.27, -.03).sub(this.root.position).applyQuaternion(qi), w), d = T.clone().sub(s); let L = d.length(); const mx = (a + b) * .985; if (L > mx) { s.addScaledVector(d, (L - mx) / L); d.subVectors(T, s); L = mx; } d.normalize(); const c = (a * a + L * L - b * b) / (2 * a * L), r = a * Math.sqrt(Math.max(0, 1 - c * c)), pole = E.clone().sub(S).normalize().lerp(V(-.6, -1, .15).normalize().applyQuaternion(qi), w); pole.addScaledVector(d, -pole.dot(d)).normalize(); const e = s.clone().addScaledVector(d, a * c).addScaledVector(pole, r);
    const q1 = new THREE.Quaternion().setFromUnitVectors(E.clone().sub(S).normalize(), e.clone().sub(s).normalize()).multiply(qS), q2 = new THREE.Quaternion().setFromUnitVectors(W.clone().sub(E).normalize(), T.clone().sub(e).normalize()).multiply(qE); n.UpArm_L.position.copy(s.applyMatrix4(sInv)); n.UpArm_L.quaternion.copy(qP).multiply(q1); n.Forearm_L.quaternion.copy(q1).invert().multiply(q2);
  }
  /** 右手平常握著握把不動，只有拉栓時離開；做法跟左手一樣，左右相反。 */
  solveRight() {
    if (!this.ikR) return; const h = this.rightOff, moved = h.lengthSq() > 1e-8 || !!this.side?.[this.wp]?.reach; if (!moved && !this.ikOnR) return; this.ikOnR = moved; const { S, E, W, qS, qE, qP, sInv, hInv, a, b } = this.ikR, T = W.clone().add(h), n = this.node; n.IK_Hand_Cntrl_R.position.copy(T.clone().applyMatrix4(hInv));
    const s = this.side?.[this.wp]?.reach ? V(.20, -.30, .04).sub(this.root.position).applyQuaternion(this.root.quaternion.clone().invert()) : S.clone(), d = T.clone().sub(s); let L = d.length(); const mx = (a + b) * .985; if (L > mx) { s.addScaledVector(d, (L - mx) / L); d.subVectors(T, s); L = mx; } d.normalize(); const c = (a * a + L * L - b * b) / (2 * a * L), r = a * Math.sqrt(Math.max(0, 1 - c * c)), pole = this.side?.[this.wp]?.reach ? V(.7, -1, .1).normalize() : E.clone().sub(S).normalize(); pole.addScaledVector(d, -pole.dot(d)).normalize(); const e = s.clone().addScaledVector(d, a * c).addScaledVector(pole, r);
    const q1 = new THREE.Quaternion().setFromUnitVectors(E.clone().sub(S).normalize(), e.clone().sub(s).normalize()).multiply(qS), q2 = new THREE.Quaternion().setFromUnitVectors(W.clone().sub(E).normalize(), T.clone().sub(e).normalize()).multiply(qE); n.UpArm_R.position.copy(s.applyMatrix4(sInv)); n.UpArm_R.quaternion.copy(qP).multiply(q1); n.Forearm_R.quaternion.copy(q1).invert().multiply(q2);
  }
  /** 槍用自己的視角投影，曳光要從畫面上看到的槍口出發，得把位置換算到世界鏡頭的視角。 */
  muzzleWorld(cam, out = V(0, 0, 0)) { this.muzzle.getWorldPosition(out).applyMatrix4(cam.matrixWorldInverse); const k = Math.tan(cam.fov * DEG / 2) / Math.tan(this.e.gunFov * DEG / 2); out.x *= k; out.y *= k; return out.applyMatrix4(cam.matrixWorld); }
  kick(v = 1) { const r = this.rec, a = this.ads; r.v.z += 1.25 * v * (1 - .35 * a); r.v.y += .20 * v * (1 - .6 * a); r.rv.x += (150 - 95 * a) * v; r.rv.y += (Math.random() - .5) * (120 - 80 * a) * v; r.rv.z += (Math.random() - .5) * 260 * v; }
  update(dt, cam, { ads = 0, move = 0, sprint = 0, look = [0, 0], air = 0, lower = 0 } = {}) {
    this.animate(dt); const P = this.pose, r = this.rec, G = this.gunAdd; this.t += dt; this.ads = ads; const k = ads * ads * (3 - 2 * ads);
    const S = POSES[this.wp] || POSE, tp = V(0, 0, 0), tr = V(0, 0, 0); tp.copy(S.hip.p); tr.copy(S.hip.r); tp.lerp(S.sprint.p, sprint); tr.lerp(S.sprint.r, sprint); tp.lerp(S.low.p, lower); tr.lerp(S.low.r, lower); tp.x += G[0]; tp.y += G[1]; tp.z += G[2]; tr.x += G[3]; tr.y += G[4]; tr.z += G[5];
    for (let n = Math.ceil(dt * 240), h = dt / n, i = 0; i < n; i++) { r.v.addScaledVector(r.p, -420 * h).multiplyScalar(Math.exp(-24 * h)); r.p.addScaledVector(r.v, h); r.rv.addScaledVector(r.r, -380 * h).multiplyScalar(Math.exp(-21 * h)); r.r.addScaledVector(r.rv, h); }
    this.sway.x = damp(this.sway.x, THREE.MathUtils.clamp(-look[0] * .9, -4.5, 4.5), 9, dt); this.sway.y = damp(this.sway.y, THREE.MathUtils.clamp(-look[1] * .9, -4, 4), 9, dt);
    this.bob += dt * (5.2 + 4.2 * sprint) * Math.min(1, move) * 1.55; const b = Math.min(1, move) * (1 - .88 * k) * (1 + .9 * sprint), bx = Math.cos(this.bob) * .0062 * b, by = -Math.abs(Math.sin(this.bob)) * .0085 * b + .004 * b, br = Math.sin(this.bob) * .8 * b * (this.bobScale ?? 1), id = (1 - .75 * k), ix = Math.sin(this.t * 1.1) * .0011 * id, iy = Math.sin(this.t * 1.7 + 1) * .0014 * id;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((tr.x + r.r.x) * DEG + this.sway.y * DEG * (1 - .5 * k), (tr.y + r.r.y) * DEG + this.sway.x * DEG * (1 - .5 * k), (tr.z + r.r.z) * DEG + br * DEG + this.sway.x * -.6 * DEG, 'YXZ'));
    const qa = new THREE.Quaternion().setFromEuler(new THREE.Euler((r.r.x * .32) * DEG + this.sway.y * DEG * .12, (r.r.y * .32) * DEG + this.sway.x * DEG * .12, (r.r.z * .4) * DEG, 'YXZ')); const qh = q.clone().slerp(qa, k);
    // 開鏡時繞眼點旋轉，鏡筒才會一直對著眼睛
    const pa = this.eyeOff.clone().negate().applyQuaternion(qa), ph = tp.clone(); this.root.position.copy(ph.lerp(pa, k)).add(V(bx + ix + r.p.x, by + iy + r.p.y * .5 - air * .012, r.p.z)); this.root.quaternion.copy(qh);
    this.root.position.addScaledVector(V(this.sway.x * -.0012, this.sway.y * .0012, 0), 1 - .8 * k);
    this.solveArm(); this.solveRight(); const m = this.world = new THREE.Matrix4().multiplyMatrices(cam.matrixWorld, new THREE.Matrix4().compose(this.root.position, this.root.quaternion, V(1, 1, 1))); this.root.matrixAutoUpdate = false; this.root.matrix.copy(m); this.root.matrixWorldNeedsUpdate = true; this.root.updateMatrixWorld(true);
    if (this.lens) { const u = this.lens.uniforms; u.uAds.value = k > .55 ? Math.min(1, (k - .55) / .3) : 0; u.uCtr.value.setFromMatrixPosition(this.lensObj.matrixWorld).add(V(0, 0, -.0116).applyQuaternion(this.lensObj.getWorldQuaternion(new THREE.Quaternion()))); u.uAxis.value.set(0, 0, 1).transformDirection(this.lensObj.matrixWorld); }
  }
}
