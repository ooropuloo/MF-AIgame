import './core/retry.js';
import * as THREE from 'three';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './ui/hud.css';
import { Engine, QUALITY } from './core/engine.js';
import { report, mark, where, watchErrors, device, inspect } from './core/report.js'; import { here } from './core/here.js';
import { Level } from './core/level.js';
import { initPhysics } from './core/physics.js';
import { AudioEngine } from './core/audio.js';
import { dynMaterial, eyesMaterial } from './core/dynamic.js';
import { Input } from './game/input.js';
import { World } from './game/world.js';
import { Nav } from './game/nav.js';
import { Player } from './game/player.js';
import { ViewModel, PIP_FOV, PIP_1X } from './game/viewmodel.js';
import { Fx } from './game/fx.js';
import { loadTrooperKit, CLOTH } from './game/trooper.js';
import { Combat, CARBINE, SNIPER, ZOOMS, ZOOM0 } from './game/combat.js';
import { Director, DIFF } from './game/ai.js';
import { Mission } from './game/mission.js';
import { LEVELS, START, PINNED, LAST } from './game/levels/index.js';
import { Items } from './game/items.js';
import { Tank, loadTankKit } from './game/tank.js';
import { Launcher, loadLauncherKit } from './game/launcher.js';
import { UPGRADES, applyUpgrades, offer } from './game/upgrades.js';
import { Hud } from './ui/hud.js';
import { Touch } from './ui/touch.js';
import { CREDITS } from './ui/credits.js';
import { Net } from './net/net.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = Math.PI / 180, clamp = THREE.MathUtils.clamp, damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
const Q = new URLSearchParams(location.search), COARSE = matchMedia('(pointer: coarse)').matches;
const DEFAULTS = { diff: 'normal', quality: 'auto', sens: 1, adsSens: .55, fov: 62, master: .9, music: .6, sfx: 1, voice: 1, adsToggle: COARSE, invert: false, flash: 'full', bob: true, subs: true, map: true, pad: {}, keys: {}, hydra: 0 };
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 無痕模式沒有儲存空間 */ } } };
const STEPS = [1, .87, .75, .66, .58];   // 動態解析度的分段（邊長倍率）
const frame = () => new Promise(requestAnimationFrame);

class Game {
  constructor() {
    this.version = `冷光 ${__BUILD__}`; this.settings = { ...DEFAULTS, ...store.get('cold.settings') }; this.save = { unlocked: 0, grades: {}, ups: [], ...store.get('cold.save') }; if (Q.has('unlock')) this.save.unlocked = LAST;
    LEVELS.forEach((l, i) => { if (!l.bonus && this.save.grades[l.id]) this.save.unlocked = Math.max(this.save.unlocked, Math.min(LAST, i + 1)); });   // 後來才加的新章節：上一章已經破過的人直接開放
    { const s = this.save, i = LEVELS.findIndex((l, i) => i > 0 && !l.bonus && !s.grades[l.id] && s.grades[LEVELS[i - 1].id]); if (i > 0 && !s.next && !s.cp && !(s.met ?? []).includes(LEVELS[i].id)) { s.next = i; s.met = [...(s.met ?? []), LEVELS[i].id]; } }   // 全破的人回來，「開始任務」接到新章節（只接一次，之後照他自己選的）
    this.state = 'load'; this.timeScale = 1; this.hold = 0; this.goal = null; this.pulse = 0; this.fade = 0; this.fadeTo = 1; this.stats = this.newStats(); this.io = {}; this.zoneT = 0; this.fightT = 0; this.musicBase = null; this.step = 0; this.times = []; this.settle = 0; this.last = performance.now(); this.bot = null;
  }
  newStats() { return { shots: 0, hits: 0, kills: 0, heads: 0, nades: 0, deaths: 0, dmg: 0, intel: 0, score: 0 }; }
  // ------------------------------------------------------------ 開機
  async boot() {
    watchErrors(); mark('啟動 ' + this.version); here(this); const ui = document.getElementById('ui'), canvas = document.getElementById('c'); this.audio = new AudioEngine('assets/audio/'); this.hud = new Hud(ui, this); this.hud.show('load'); await frame();
    const e = this.e = new Engine(canvas, this.pickQuality()); e.look.fade = 0; await e.tex.init(); device(e); this.input = new Input(canvas); this.input.onUnlock = () => { if (this.state === 'play' && !this.bot) this.pause(); }; document.addEventListener('visibilitychange', () => { if (document.hidden && !this.bot && !this.manual) this.pause(); }); canvas.addEventListener('webglcontextlost', ev => { ev.preventDefault(); report('繪圖環境遺失', { state: this.state, where: where(), reason: ev.statusMessage || '' }); this.lost(); }); this.touch = new Touch(ui, this.input, this); this.hud.root.append(...Object.values(this.hud.scr)); this.applySettings(); this.hud.credits(CREDITS);
    const P = { phys: 0, audio: 0, foe: 0, gun: 0, level: 0 }, W = { phys: .06, audio: .2, foe: .12, gun: .1, level: .52 }, up = t => this.hud.loading(Object.keys(P).reduce((s, k) => s + P[k] * W[k], 0), t);
    const foes = this.foeMats = [], keep = q => { q.userData.tint0 = q.uniforms.uTint.value.clone(); q.uniforms.uTint.value.multiplyScalar(this.def?.foe ?? 1); foes.push(q); return q; }, mk = (m, role) => role === 'eyes' ? eyesMaterial(e, m.map, m.color) : keep(dynMaterial(e, { map: m.map, nor: m.normalMap, orm: m.roughnessMap, tint: m.color.toArray().map(v => v * (role === 'gun' ? 1.1 : .50)), roughAdd: role === 'gun' ? .02 : .06, desat: role === 'body' ? .8 : .45, colorAO: true, ormAO: true, cloth: role === 'body' && CLOTH }));
    mark('物理'); this.phys = await initPhysics(); P.phys = 1; up('載入中'); mark('載入素材');
    const audio = this.audio.load(k => { P.audio = k; up(); }).catch(err => { console.warn('音效載入失敗', err); }).then(() => { P.audio = 1; up(); });
    const kit = loadTrooperKit({ base: 'assets/char/', phys: this.phys, makeMaterial: mk }).then(k => { this.kit = k; P.foe = 1; up(); }), gun = new ViewModel(e).load().then(v => { this.vm = v; P.gun = 1; up(); });
    await Promise.all([kit, gun, this.loadLevel(this.first(), k => { P.level = k; up(); })]);
    this.net = new Net(this); e.scene.add(this.vm.root); this.combat = new Combat(this); this.dir = new Director(this, this.kit); this.items = new Items(this); this.vm.onAct = (ev, n) => this.combat.onAct(ev, n); this.applySettings(); if (this.def.rule === 'snipe') await this.vm.addSniper(); this.wireLevel();
    e.pipPose = c => { c.position.copy(this.player.cam); c.quaternion.copy(e.cam.quaternion); }; e.pipFov = PIP_FOV; e.onResize = () => { if (this.state !== 'play' && this.state !== 'load') this.redraw = true; };
    up('編譯著色器'); mark('編譯著色器'); await this.warm(); mark('等音效'); await audio; this.menu(); mark('選單'); this.ready = true; this.net.wake(); this.look1 = [[2, '選單 2 秒']]; this.last = performance.now(); requestAnimationFrame(this.frame);
  }
  pickQuality() {
    const s = Q.get('q') || this.settings.quality; if (QUALITY[s]) return s; if (COARSE) return 'low'; const g = document.createElement('canvas').getContext('webgl2'), x = g?.getExtension('WEBGL_debug_renderer_info'), n = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; g?.getExtension('WEBGL_lose_context')?.loseContext(); this.gpu = n; return /RTX|GTX 1[06]|Radeon RX|Radeon Pro|Apple M\d|Arc/i.test(n) ? 'high' : 'mid';
  }
  async loadLevel(i, on = () => {}) {
    if ((i.id ? i : LEVELS[i]).rule === 'snipe') await this.vm?.addSniper();
    // 順序有意義：外觀、霧、積水要先設好，環境貼圖才會拍到這一關的樣子
    const e = this.e, def = i.id ? i : LEVELS[i], no = def.mp || def.bonus ? def.title : `第 ${LEVELS.indexOf(def) + 1} 關`; if (this.level) { this.dir?.clear(); this.items?.clear(); this.boss?.dispose(); this.boss = null; this.mirror?.dispose(); this.mirror = null; this.fx.dispose(); this.level.dispose(); } this.def = def; this.index = LEVELS.indexOf(def); const L = this.level = await new Level(e, this.phys).load(def.id, k => on(k * .7)); e.scene.add(L.root); e.scene.updateMatrixWorld(true); Object.assign(e.look, this.look0 ??= { ...e.look }, L.meta.look, def.look); const F = def.fog || L.meta.fog || {}; e.S.uFogCol.value.set(...(F.col || [.012, .016, .019])); e.S.uFogUp.value.set(...(F.up || [1, 1, 1, 1])); e.S.uFogK.value = F.k ?? .012; e.S.uFogN.value = F.near || 0; e.setFogBox(F.box); e.S.uWater.value = def.water || 0; e.S.uBare.value = def.bare || 0; e.S.uSoil.value.set(...(def.soil || [.27, .255, .23])); e.S.uPond.value.set(...(L.meta.pond || [0, 0, 0, 0])); mark(`${no}陰影`); e.setSun(L.meta.sun, L.bounds, L.casters()); mark(`${no}著色器`); if (this.vm) this.vm.root.visible = false; for (const o of L.meshes) o.visible = true; await e.r.compileAsync(e.scene, e.cam).catch(() => {}); mark(`${no}環境反射`); L.captureEnv(); L.setState(def.power || 'base'); if (this.vm) this.vm.root.visible = true; mark(`${no}碰撞`); on(.75);
    this.world = new World(L, this.phys); while (!this.world.prepare(14)) { on(.75 + .2 * this.world.list.filter(o => o.userData.bvh).length / this.world.list.length); await frame(); } this.nav = new Nav(L.meta, L.terrain); this.fx = new Fx(e, L, this.phys); this.fx.floorAt = (x, z) => this.nav.height(x, z); await e.tex.done(); if (this.player) this.player.world = this.world; else this.player = new Player(this.phys, this.world); this.player.minY = Math.min(...this.nav.rooms.map(r => r.minY ?? r.y ?? 0), 0) - 1.5; this.player.safeY = (x, z) => this.nav.height(x, z); this.player.inside = (x, z) => this.nav.floor(x, z) !== null; this.phys.world.step();
    for (const q of this.foeMats) q.uniforms.uTint.value.copy(q.userData.tint0).multiplyScalar(def.foe ?? 1); this.evBase = def.exposure ?? 9; const a = L.ambient(V(...(def.exposureAt || [-15, 1.4, 5]))); this.amb0 = lum(a); if (def.boss) { this.bossKit ??= await loadTankKit(e); this.rpgKit ??= await loadLauncherKit(e); await e.tex.done(); this.boss = new Tank(this, this.bossKit); } on(1);
  }
  wireLevel() { this.vm.setWeapon(this.def.rule === 'snipe' ? 'snipe' : 'm4'); if (this.rpgKit) this.rpg ??= new Launcher(this, this.rpgKit); this.vm.setLook(this.def.view, this.def.arms); this.dir.sight = this.level.meta.sight ?? 48; this.fx.flash = this.settings.flash === 'soft' ? .3 : 1; this.fx.onCasing = p => this.audio.casing(this.surfaceAt(p), { pos: p }); this.audio.setOccluder(p => { const q = V(p.x ?? p[0], (p.y ?? p[1]) + .05, p.z ?? p[2]); return this.world.sees(this.player.cam, q, .35) ? 0 : .72; }); }
  /** 先把每種材質都畫過一次，第一次開槍、第一個敵人出現時才不會卡頓。 */
  async warm() { await this.combat?.hydra.ready();
    const e = this.e, p = this.player, L = this.level, f = this.dir.spawn({ kind: 'rifle', x: this.def.start[0], z: this.def.start[1] - 2, yaw: 0 }); p.spawn(...this.def.start); p.camera(e.cam, 62, .016); this.vm.update(.016, e.cam, { ads: 1 }); e.pipOn = true; this.fx.muzzle(p.cam.clone().add(V(0, 0, -2)), V(0, 0, 1)); this.fx.impact(p.cam.clone().add(V(0, 0, -1.5)), V(0, 0, 1), 'plaster'); this.fx.shell(p.cam.clone(), V(1, 1, 0)); const at0 = V(p.pos.x, p.pos.y, p.pos.z - 2), c0 = [this.combat?.meteor.warm(at0), this.combat?.hydra.warm(at0)], cold = () => c0.forEach(f => f?.()); this.fx.update(.016, e.cam); for (const m of L.meshes) m.visible = true; if (this.boss) { this.boss.place(0); this.boss.m.root.position.copy(p.cam).add(V(0, -1.6, -9)); this.boss.m.root.updateMatrixWorld(true); }
    await e.r.compileAsync?.(e.scene, e.cam).catch(() => {}); this.dir.render(); e.render(.016, 9); e.first = true; e.pipOn = false; cold?.(); this.boss?.reset(); f.dispose(); this.dir.list.length = 0; e.casters = []; await frame();
  }
  // ------------------------------------------------------------ 選單與流程
  menu() {
    if (this.gone || this.e.gl.isContextLost()) return this.lost();   // 載入途中就被收走：不能讓選單蓋掉提示
    this.net.close(); this.state = 'menu'; this.setCine(null); this.mirror?.show(false); this.mission?.cancel(); if (this.mission) this.mission.gen++; this.mission = null; this.dir.clear(); this.boss?.reset(); this.dir.blind = true; this.items.clear(); this.combat.reset(); this.hud.clear(); this.hud.levels(LEVELS, this.save); this.hud.show('menu'); this.input.on = false; this.input.clear(); this.input.unlock(); this.touch.show(false); this.goal = null; this.timeScale = 1; this.vm.root.visible = false; this.e.pipOn = false; this.pulse = 0; this.fade = 0; this.fadeTo = 1; this.t0 = 0; this.wantMusic('menu', 2);
    const m = this.def.menu || LEVELS[0].menu; this.menuDef = m; for (const f of m.foes || []) { const q = this.dir.spawn({ ...f, idle: 'pose' }); q.deaf = true; } if (m.boss !== undefined && this.boss) this.boss.place(this.boss.S[m.boss]); this.menuCam(0);
  }
  menuCam(dt) { const m = this.menuDef, c = this.e.cam, t = (this.t0 += dt), [x, y, z, yaw, pitch, fov = 50] = m.cam; c.position.set(x + Math.sin(t * .11) * .10, y + Math.sin(t * .17) * .03, z + Math.cos(t * .13) * .08); c.rotation.set((pitch + Math.sin(t * .21) * .35) * D, (yaw + Math.sin(t * .13) * .8) * D, 0, 'YXZ'); if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); } c.updateMatrixWorld(true); this.player.cam.copy(c.position); this.player.pos.set(c.position.x, 0, c.position.z); this.player.fwd.set(0, 0, -1).applyQuaternion(c.quaternion); this.audio.setListener(c.position, this.player.fwd, (this.up ??= V()).set(0, 1, 0).applyQuaternion(c.quaternion)); }
  action(a, v) {
    this.audio.resume(); if (a.startsWith('n:')) return this.net.action(a.slice(2), v); const h = this.hud, back = { menu: 'menu', pause: 'pause', dead: 'dead', result: 'result' };
    if (a === 'play') this.startLevel(this.first(), !PINNED); else if (a === 'reload') location.reload(); else if (a === 'level') this.startLevel(+v); else if (a === 'levels' || a === 'settings' || a === 'help' || a === 'credits') { this.from = back[h.on] ? h.on : this.from; h.show(a); } else if (a === 'back') h.show(this.from || 'menu'); else if (a === 'pad') { h.show('pad'); this.touch.edit(true); } else if (a === 'keys') h.show('keys'); else if (a === 'bind') h.rebind(v); else if (a === 'keysReset') { this.settings.keys = {}; this.applySettings(); h.keys('已經還原成預設。'); } else if (a === 'padReset') this.touch.reset(); else if (a === 'padDone') { this.touch.edit(false); h.show('settings'); }
    else if (a === 'resume') this.resume(); else if (a === 'retry') this.retry(); else if (a === 'quit') this.match ? this.net.leave() : this.menu(); else if (a === 'next') this.next(); else if (a === 'pick') this.pick(v);
  }
  applySettings(k) {
    const s = this.settings; store.set('cold.settings', s); this.audio.setVolume({ master: s.master, music: s.music, sfx: s.sfx, voice: s.sfx, radio: s.voice }); if (this.input) { Object.assign(this.input, { sens: s.sens, invert: s.invert, adsToggle: s.adsToggle }); if (this.input.keys !== s.keys) this.input.bind(s.keys); } if (this.player) this.player.bobScale = s.bob ? 1 : 0; if (this.vm) this.vm.bobScale = s.bob ? 1 : .15; if (this.fx) this.fx.flash = s.flash === 'soft' ? .3 : 1; if (this.dir) this.dir.diff = DIFF[s.diff] || DIFF.normal; if (k === 'quality' && this.e) { this.e.setQuality(this.pickQuality()); this.step = 0; this.settle = 2; this.redraw = true; }
  }
  /** 開場與「繼續」要進的關卡 */
  first() { return PINNED ? START : Math.min(this.save.next ?? 0, LEVELS.length - 1); }
  /** 關卡中途的存檔；關卡改版後階段對不上就當作沒有 */
  saved(i) { const o = this.save.cp, d = LEVELS[i]; return o?.id === d.id && o.cp?.c?.s && o.cp.stage > 0 && o.cp.stage < d.stages.length ? o : null; }
  /** 顯示卡把畫面收走了（手機切到背景最常見）：貼圖和光照都要重傳，重新載入最可靠，進度在存檔裡 */
  lost() { if (this.state === 'lost') return; this.gone = true; this.state = 'lost'; this.input.on = false; this.input.clear(); this.input.unlock(); this.touch.show(false); this.audio.suspend(); this.hud.show('lost'); }
  /** 需要的話換一張地圖；載入畫面留著，由叫的人接著進場 */
  async bring(def) { this.hud.show('load'); this.hud.loading(0, def.place); this.wantMusic(null, 1); await frame(); await frame(); if (this.def !== def) { this.state = 'load'; await this.loadLevel(def, k => this.hud.loading(k)); this.wireLevel(); await this.warm(); } else this.dir.clear(); }
  async startLevel(i, cont = false) {
    await this.bring(LEVELS[i]); if (this.gone) return; const o = cont ? this.saved(i) : null; this.stats = { ...this.newStats(), ...o?.stats }; this.time = o?.time || 0; this.taken = new Set(); this.combat.reset(this.def.rule === 'snipe' ? SNIPER : applyUpgrades(CARBINE, this.save.ups, this.player)); this.fx.clearDecals(); if (!this.def.bonus) { this.save.next = i; if (!o) this.save.cp = null; store.set('cold.save', this.save); } const st = +Q.get('stage') || 0; this.cp = o?.cp || { stage: st, c: this.combat.snapshot(), taken: [], intel: 0 }; this.begin(this.cp.stage, this.cp); this.hud.chapter(`${this.def.chapter}　${this.def.title}`, this.def.place);
  }
  /** 過場：fn(鏡頭, dt) 每格接手鏡頭，操作與介面先收起來；給 null 就還給玩家。 */
  setCine(fn) { this.cine = fn; this.hud.cine(!!fn); this.vm.root.visible = !fn; }
  /** 清場、就定位、把操作交給玩家。單人的檢查點和多人的進場都走這裡。 */
  enter(at, cp) {
    this.setCine(null); this.mirror?.show(false); this.dir.clear(); this.dir.blind = false; this.items.clear(); this.flick = null; this.level.setState(this.def.power || 'base'); this.level.resetGates(); for (const n of this.nav.drums.keys()) this.nav.drum(n, true); this.level.trees?.reset(); this.boss?.reset(); this.barrels = new Map(); this.drops = []; this.fx.clearEmitters(); for (const q of this.def.emit || []) this.fx.emit(q.kind, q.at, q); if (cp) { this.combat.restore(cp.c); this.taken = new Set(cp.taken); this.stats.intel = cp.intel; } this.items.place(this.def.pickups, this.taken); this.player.spawn(...at); this.over = false; this.hud.clear(); this.hud.show(null); this.state = 'play'; this.vm.root.visible = true; this.vm.play('draw'); this.audio.play('weapon_draw', { delay: .1 }); this.timeScale = 1; this.fade = 0; this.fadeTo = 1; this.pulse = 0; this.e.first = true; this.goal = null; this.fightT = 0; this.combatOn = false; this.audio.setMuffle(0); this.wantMusic(this.def.music || 'calm', 3);
    this.input.clear(); this.input.on = true; this.input.lock(); this.touch.show(this.input.device === 'touch'); this.input.onDevice = d => this.touch.show(d === 'touch' && this.state === 'play'); this.last = performance.now(); this.settle = 2; this.phys.world.step();
  }
  begin(stage, cp) {
    this.enter(this.def.stages[stage].spawn, cp); this.script(stage);
  }
  /** 從某個檢查點開始跑這一關的腳本 */
  script(stage) {
    if (this.mission) { this.mission.gen++; this.mission.cancel(); } this.mission = new Mission(this, this.def); this.mission.run(stage).catch(err => { console.error('任務腳本出錯', err); this.lastError = String(err?.stack || err); });
  }
  saveCheckpoint(i) { if (this.match) return this.match.checkpoint(i); this.cp = { stage: i, c: this.combat.snapshot(), taken: [...this.taken], intel: this.stats.intel }; if (i > 0 && this.def.bonus) { this.audio.play('st_checkpoint'); this.hud.toast('到達檢查點', 1.8); } else if (i > 0) { this.save.cp = { id: this.def.id, cp: this.cp, stats: { ...this.stats }, time: this.time }; store.set('cold.save', this.save); this.audio.play('st_checkpoint'); this.hud.toast('進度已記錄', 1.8); } }
  retry() { this.audio.setMuffle(0); if (this.state === 'pause') this.stats.deaths++; this.begin(this.cp?.stage || 0, this.cp); }
  pause() { if (this.state !== 'play' || this.over) return; if (this.match) this.over = true; else this.state = 'pause'; this.input.on = false; this.input.clear(); this.input.unlock(); this.touch.show(false); if (!this.over) this.audio.suspend(); this.hud.show('pause'); }
  resume() { if (this.state !== 'pause' && !this.over) return; this.over = false; this.input.clear(); this.audio.resume(); this.hud.show(null); this.state = 'play'; this.input.on = true; this.input.lock(); this.touch.show(this.input.device === 'touch'); this.last = performance.now(); this.settle = 1; }
  /** 破了第 i 關：開放下一關 */
  unlock(i) { if (LEVELS[i]?.bonus) return; this.save.unlocked = Math.max(this.save.unlocked, Math.min(LAST, i + 1)); store.set('cold.save', this.save); }
  complete() {
    if (this.match) return this.match.won();
    const s = this.stats, def = this.def, acc = s.shots ? s.hits / s.shots : 0, hr = s.kills ? s.heads / s.kills : 0, par = def.par || 420, pts = clamp(acc / .55, 0, 1) * 30 + clamp(hr / .5, 0, 1) * 20 + clamp(par / Math.max(1, this.time), 0, 1) * 25 + Math.max(0, 25 - s.deaths * 8), grade = pts > 88 ? 'S' : pts > 72 ? 'A' : pts > 52 ? 'B' : 'C';
    this.state = 'result'; this.input.on = false; this.input.clear(); this.input.unlock(); this.touch.show(false); this.audio.play('st_win'); this.wantMusic(null, 3); this.fadeTo = .35; const i = this.index, rank = 'CBAS'; this.unlock(i); if (!def.bonus) { this.save.next = i < LAST ? i + 1 : 0; this.save.cp = null; } if (!(rank.indexOf(this.save.grades[def.id]) >= rank.indexOf(grade))) this.save.grades[def.id] = grade; store.set('cold.save', this.save); const t = Math.round(this.time), n = (def.pickups || []).filter(p => p[0] === 'intel').length;
    setTimeout(() => this.hud.result({ title: `${def.title}　完成`, grade, rows: [['時間', `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`], ['擊殺', s.kills], ['命中率', `${Math.round(acc * 100)}%`], ['爆頭', s.heads], ['陣亡', s.deaths], ['文件', `${s.intel} / ${n}`]] }), 1400);
  }
  next() { if (this.def.bonus) this.menu(); else if (this.index < LAST) { const o = offer(this.save.ups); if (o.length) this.hud.upgrade(o); else this.startLevel(this.index + 1); } else { this.hud.ending(); this.wantMusic('menu', 2); } }
  pick(id) { if (UPGRADES.some(u => u.id === id)) this.save.ups.push(id); store.set('cold.save', this.save); this.startLevel(this.index + 1); }
  // ------------------------------------------------------------ 遊戲事件
  setObjective(t, at) { this.hud.objective(t, this.def.title); this.goal = at ? V(at[0], at[2] ?? this.nav.height(at[0], at[1]) + 1.35, at[1]) : null; if (this.match) this.match.mark = this.goal; this.audio.play('st_objective', { gain: .7 }); }
  wantMusic(n, f = 3) { this.musicBase = n; this.combatOn = false; this.audio.music(n, f); }
  setCheckpointLabel() {}
  addUse(o) { return this.items.addUse(o); }
  addPickup(o) { return this.items.add(o); }
  onKill(f, part, blast) { const melee = blast === 170, n = f.k.score + (part === 'head' ? 50 : 0) + (blast > 175 ? 30 : 0); this.stats.score += n; this.hud.score(n, melee ? '近戰' : { 171: '毒殺', 172: '燒毀', 173: '凍碎', 174: '電擊', 175: '燒毀' }[blast] ?? (blast > 175 ? '爆破' : part === 'head' ? '爆頭' : '擊殺'), part === 'head'); }
  onFoeDead(f) { if (f.kind === 'sniper' && f.drop !== false && !this.def.rule) return this.items.fallen(f); const low = this.combat.main.reserve < 70; if (f.drop !== false && Math.random() < (low ? 1 : .45)) this.items.add({ type: Math.random() < .12 && this.combat.grenades < 2 ? 'nade' : 'mag', x: f.pos.x, z: f.pos.z, n: 30 }); }
  freeze(s) { if (!this.match) this.hold = s; }
  /** 狙擊手的雷射與鏡片反光：k 是瞄準進度，越接近開槍越亮。 */
  onLaser(f, k) {
    const m = f.t.muzzle(V(), V()), p = this.player, to = this.match ? V(f.look.x, f.look.y - .16, f.look.z) : V(p.cam.x, p.cam.y - .32, p.cam.z), d = to.clone().sub(m), L = d.length(); d.multiplyScalar(1 / L); const w = this.world.cast(m, d, L - .2), end = w ? m.clone().addScaledVector(d, w.dist) : to, i = this.e.S.uInvEv.value, b = .25 + .75 * k * k;
    this.fx.beam(m, end, [26 * i, 2.2 * i, .9 * i], .007, b); this.fx.add({ x: m.x + d.x * .1, y: m.y + .06, z: m.z + d.z * .1, life: .02, s0: .05 + L * .012 * b, s1: .05 + L * .012 * b, c: [30 * i * b, 5 * i * b, 2 * i * b], add: 1, f: 14, a: 1, soft: .05, hold: .99 }); if (w) this.fx.add({ x: end.x - d.x * .02, y: end.y - d.y * .02, z: end.z - d.z * .02, life: .02, s0: .025, s1: .025, c: [40 * i, 4 * i, 1 * i], add: 1, f: 14, a: 1, soft: .01, hold: .99 });
  }
  /** 復電：燈管閃幾下才穩定。停電：直接切回。 */
  powerUp(sec = 1.5) { if (!this.level.sets.on) return; this.flick = { t: 0, sec, at: [0, .06, .22, .27, .55, .60, .68, .95, 1].map((k, i) => [k * sec, i % 2 ? 'base' : 'on']) }; this.audio.play('spark'); }
  lightsOut() { this.flick = null; this.level.setState('base'); }
  openGate(n, o) { this.level.openGate(n, o); }
  /** 名稱以 fuel 開頭的可動件是油桶：打到漏火，再打就炸，炸到旁邊的會連鎖。 */
  hitGate(n, dmg, p, d, by) {
    if (this.match && by === undefined) return this.match.gate(n, dmg, p, d); this.mission?.hits.get(n)?.(dmg, p, d); if (!n.startsWith('fuel')) return; const L = this.level, g = L.gates.get(n), b = this.barrels.get(n) || this.barrels.set(n, { hp: 95 }).get(n); if (g.burnt || b.boom) return; b.by = by; b.hp -= dmg; b.dir = d ? [d.x, d.z] : b.dir; if (b.hp <= 0) { b.boom = .02; return; }
    if (!b.leak && p) { b.leak = this.fx.emit('fire', p, { r: .13, k: .8 }); this.audio.play('steam_burst', { pos: p, gain: .7 }); b.fuse = 2.6; }
  }
  /** 掛著的東西掉下來砸人（吊燈、管線）：dy 是落差（負值），落地時傷到半徑 r 內的人。 */
  dropGate(n, { dy = -3, r = 1.7, dmg = 420, snd = 'rubble' } = {}) {
    const g = this.level.gates.get(n); if (!g || g.open) return false; const sec = Math.sqrt(2 * Math.abs(dy) / 9.8), b = g.meshes.reduce((q, o) => q.union(o.userData.home0 || o.userData.box), new THREE.Box3()), c = b.getCenter(V()); c.y = b.min.y + dy + .1;
    this.level.openGate(n, { dy, sec, fall: true }); this.audio.play('groan_metal', { pos: b.getCenter(V()) }); this.drops.push({ t: sec, c, r, dmg, snd }); return true;
  }
  tickDrops(dt) {
    for (let i = this.drops.length; i--;) { const q = this.drops[i]; if ((q.t -= dt) > 0) continue; this.drops.splice(i, 1); this.fx.crash(q.c, q.r); this.audio.play(q.snd, { pos: q.c }); this.audio.play('impact_metal', { pos: q.c }); this.player.shake(clamp(1 - this.player.pos.distanceTo(q.c) / 14, 0, 1) * .8); this.dir.noise(q.c, 30);
      for (const f of q.dmg ? [...this.dir.list] : []) { const d = Math.hypot(f.pos.x - q.c.x, f.pos.z - q.c.z); if (!f.dead && d < q.r && Math.abs(f.pos.y - q.c.y) < 1.2) this.combat.wound(f, 'torso', q.dmg, V(f.pos.x - q.c.x, .4, f.pos.z - q.c.z).normalize(), V(f.pos.x, f.pos.y + 1.4, f.pos.z), true, 260); } if (this.player.pos.distanceTo(q.c) < q.r) this.hurt(70, q.c, 'blast'); }
  }
  /** 樹倒到地上：沿樹幹揚起塵土 */
  onTimber = t => { const p = V(t.x + t.dir[0] * t.h * .55, 0, t.z + t.dir[1] * t.h * .55); p.y = this.nav.height(p.x, p.z) + .1; for (const k of [.25, .5, .8]) { const q = V(t.x + t.dir[0] * t.h * k, 0, t.z + t.dir[1] * t.h * k); q.y = this.nav.height(q.x, q.z) + .1; this.fx.crash(q, .8, [.26, .21, .15]); } this.audio.play('branch', { pos: p, gain: 1.6 }); this.audio.play('rubble', { pos: p }); this.player.shake(clamp(1 - this.player.pos.distanceTo(p) / 16, 0, 1) * .5); };
  chain(o, r, by) { for (const n of this.mission?.hits.keys() || []) { const g = this.level.gates.get(n); if (g && !g.open) { const d = this.gateAt(g).distanceTo(o); if (d < r) this.hitGate(n, 190 * (1 - d / r), this.match ? this.gateAt(g) : null, null); } } for (const [n, g] of this.level.gates) { if (!n.startsWith('fuel') || g.burnt) continue; const c = this.gateAt(g); if (c.distanceTo(o) < r * .75) { const b = this.barrels.get(n) || this.barrels.set(n, { hp: 95 }).get(n); b.by ??= by; b.boom ??= .12 + Math.random() * .25; b.dir = [c.x - o.x, c.z - o.z]; } } }
  gateAt(g) { return g.mid ??= g.meshes.reduce((b, o) => b.union(o.userData.home0 || o.userData.box), new THREE.Box3()).getCenter(V()); }
  topple(n, dx, dz) { this.level.topple(n, dx, dz); this.nav.drum(n, false); }
  tickBarrels(dt) { for (const [n, b] of this.barrels) { if (b.fuse > 0 && (b.fuse -= dt) <= 0) b.boom ??= .01; if (!(b.boom > 0) || (b.boom -= dt) > 0) continue; b.boom = -1; const g = this.level.gates.get(n), c = this.gateAt(g); if (b.leak) b.leak.on = false; this.topple(n, b.dir?.[0] ?? 1, b.dir?.[1] ?? 0); this.match?.burst(n); this.combat.explode(c, { r: 5.4, dmg: 230, mine: !this.match || b.by === this.match.me, hurt: 1.1, by: b.by }); const f = V(c.x, this.nav.height(c.x, c.z) + .03, c.z); this.fx.emit('fire', f, { r: .55, sec: 11 }); this.fx.emit('smoke', f, { r: .5, sec: 14 }); this.fx.decal(f, V(0, 1, 0), 1.9, 7, 1); } }
  surfaceAt(p) { const h = this.world.cast(V(p.x, p.y + .35, p.z), DOWN, 1.2, false); return h?.surf || 'concrete'; }
  hurt(n, from, kind, by) {
    const p = this.player; if (p.dead || this.state !== 'play' || this.god || !(n > 0)) return; const took = p.hurt(n, V().subVectors(from, p.cam)); this.stats.dmg += took; this.hud.hurtFrom(from); this.audio.play('hurt', { gain: Math.min(1, .5 + n / 40) }); this.pulse = Math.min(1, this.pulse + .25 + n / 45); if (p.dead) this.onDeath(kind, by);
  }
  onDeath(kind, by) {
    if (this.match) return this.match.down(kind, by); this.stats.deaths++; this.hud.q.length = 0; if (this.hud.cur) this.hud.cur.s = 0; this.state = 'dead'; this.input.on = false; this.input.clear(); this.touch.show(false); this.timeScale = .32; this.audio.play('st_dead'); this.audio.setMuffle(.8); this.wantMusic(null, 1.2); this.hud.prompt(null);
    const T = { bullet: ['貼著掩體，探頭打完就縮回來。', '換彈前先蹲下。', '瞄準頭部，兩發就能放倒一個。', '蹲下比較難被打中。'], blast: ['看到紅色的手榴彈提示，立刻離開。'], burn: ['別站在火圈裡，火會燒六秒。'], melee: ['牠們會衝到你面前。後退，或先用槍托。'], tank: ['綠眼變亮就是要開砲：縮回壕溝，或打牠的眼睛。', '火箭彈打側面和尾部才有用。', '別站在同一個射擊位太久。'] }, L = T[this.boss?.fight ? 'tank' : kind] || T.bullet; const gen = this.mission?.gen; setTimeout(() => { if (this.state !== 'dead' || this.mission?.gen !== gen) return; this.input.unlock(); this.hud.scr.dead.querySelector('p').textContent = L[Math.random() * L.length | 0]; this.hud.show('dead'); }, 1700);
  }
  // ------------------------------------------------------------ 每格
  frame = now => {
    requestAnimationFrame(this.frame); this.e.fit(); const real = Math.min(.25, (now - this.last) / 1000); if (this.look1?.length && (this.look1[0][0] -= real) <= 0) inspect(this.e, this.look1.shift()[1]); this.last = now; if (real <= 0 || this.manual) return; const dt = Math.min(.05, real);
    if (this.state === 'play' || this.state === 'dead' || this.state === 'result') { this.quality(real); let k = this.timeScale; if (this.hold > 0) { this.hold -= dt; k *= .06; } this.tick(dt * k, dt); }
    else if (this.state === 'menu') { this.menuCam(dt); this.dir.update(dt); this.phys.step(dt); this.fx.update(dt, this.e.cam); this.draw(dt); } else if (this.redraw && this.state === 'pause') { this.redraw = false; this.draw(1e-4); }
    this.padMenu(real); this.input.end();
  };
  /** 手把操作選單；遊戲中按著的鍵先記成「已用掉」，切到選單時才不會立刻觸發。 */
  padMenu(dt) {
    const p = navigator.getGamepads?.().find(q => q && q.mapping === 'standard'); if (!p) return; const o = this.pn ??= {}, X = p.axes, B = i => p.buttons[i]?.pressed, S = { up: B(12) || X[1] < -.6, down: B(13) || X[1] > .6, left: B(14) || X[0] < -.6, right: B(15) || X[0] > .6, ok: B(0), back: B(1), start: B(9) }, act = (this.state !== 'play' || this.over) && this.hud.on;
    for (const k in S) { if (!S[k]) { delete o[k]; continue; } if (!act) { o[k] = 1e9; continue; } if (o[k] === undefined || (o[k] -= dt) <= 0) { const one = k === 'ok' || k === 'back' || k === 'start'; o[k] = one ? 1e9 : o[k] === undefined ? .38 : .13; this.hud.nav(k); } }
  }
  tick(dt, real) {
    const { input: I, player: p, combat: c, vm, e, fx, settings: s, io } = this, cam = e.cam, playing = this.state === 'play'; if (playing) this.time += dt; if (this.bot && playing) this.bot(dt); const m = I.sample(real); if (playing && I.press('pause')) { this.pause(); return; } if (this.state === 'result') { m.x = m.y = m.lx = m.ly = 0; } if (this.cine) { I.clear(); m.x = m.y = m.lx = m.ly = 0; }
    this.assist(m, real); I.scope = playing && !!c.s.zoom && !this.rpg?.on && I.held('ads') && !p.dead; const zn = I.lens(); if (zn) this.zoom(zn); const X = this.power; const rel = c.reloading, busy = c.busy; io.ads = I.held('ads') && !busy; io.adsSens = s.adsSens * (c.s.zoom ? Math.min(1, .46 * (6 / X) ** .65) : 1); io.adsTime = c.s.adsTime; p.swayK = (c.s.sway || 0) * (I.device === 'mouse' ? 1 : .6) * Math.min(1, (6 / X) ** .5); e.pipFov = c.s.zoom ? damp(I.scope ? e.pipFov : PIP_1X / X, PIP_1X / X, 16, real) : PIP_FOV; io.crouchPressed = I.press('crouch'); io.jumpPressed = I.press('jump'); io.fire = I.held('fire'); io.fireHit = I.press('fire'); io.reload = I.press('reload'); io.nade = I.press('nade'); io.meteor = I.press('meteor'); io.hydra = !I.scope && c.hydra.press(I, real); io.melee = I.press('melee'); io.swap = I.press('swap'); io.w1 = I.press('w1'); io.w2 = I.press('w2'); io.pistol = I.press('pistol'); io.flame = I.press('flame'); io.snipe = I.press('snipe'); io.block = io.fire || (busy && !rel);
    io.onJump ??= () => this.audio.play('jump'); io.onLand ??= k => { this.audio.play('land', { gain: .4 + k * .6 }); }; io.onStep ??= (run, cr) => { this.audio.step(this.surfaceAt(p.pos), { gain: cr ? .35 : run ? 1 : .62, run }); if (run) this.dir.noise(p.pos, 8); }; if (io.ads !== this.wasAds) { this.audio.play(io.ads ? 'ads_in' : 'ads_out', { gain: .6 }); this.wasAds = io.ads; }
    p.update(dt, m, io); this.level.tick(dt); this.level.trees?.tick(dt, this.onTimber); this.tickBarrels(dt); this.tickDrops(dt); if (this.flick) { const f = this.flick; f.t += dt; while (f.at.length && f.at[0][0] <= f.t) this.level.setState(f.at.shift()[1]); if (!f.at.length) this.flick = null; } this.mission?.tick(dt); this.match?.tick(dt, real); this.dir.update(dt); this.boss?.update(dt); this.phys.step(dt); p.camera(cam, s.fov, dt); this.cine?.(cam, dt); if (playing) c.update(dt, io); else c.update(dt, { }); if (playing && !p.dead) this.items.update(dt, I); this.rpg?.step(dt);
    const wall = this.world.cast(p.cam, p.fwd, .8, false), near = wall ? clamp((.62 - wall.dist) / .34, 0, 1) : 0; this.lower = damp(this.lower ?? 0, busy ? 0 : near * (1 - .4 * p.ads), 12, dt); vm.update(dt, cam, { ads: p.ads, move: p.ground ? p.speed / 3.35 : 0, sprint: busy ? 0 : p.sprint, look: p.look, air: p.air > .08 ? 1 : 0, lower: Math.max(this.lower, p.dead ? 1 : 0) });
    if (I.press('mic')) this.net.action('mic'); if (I.press('light') && playing) { fx.torch = !fx.torch; this.audio.play('flashlight'); } this.light(); fx.mz = vm.muzzle.getWorldPosition(fx.mz || V()); fx.update(dt, cam); if (fx.shake > 0) { p.shake(fx.shake); fx.shake = 0; }
    this.feel(dt); this.draw(dt); this.hud.update(real);
  }
  /** 狙擊鏡現在幾倍。對戰和撿來的那把分開記，下次開遊戲還在 */
  get power() { const k = this.combat.s.plain ? 'duel' : 'pick', v = this.settings.scope?.[k]; return ZOOMS.includes(v) ? v : ZOOM0[k]; }
  zoom(n) { const i = ZOOMS.indexOf(this.power), j = clamp(i + n, 0, ZOOMS.length - 1); if (i === j) return; this.settings.scope = { ...this.settings.scope, [this.combat.s.plain ? 'duel' : 'pick']: ZOOMS[j] }; store.set('cold.settings', this.settings); this.audio.play('fire_select', { gain: .6 }); }
  /** 手機與手把的輔助瞄準：準星靠近敵人時轉慢，開鏡瞬間往胸口吸一小段。 */
  assist(m, dt) {
    const I = this.input, p = this.player; if (I.device === 'mouse' || p.dead) return; let best = null, ba = 9; for (const f of this.dir.list) { if (f.dead || !f.los) continue; const v = V(f.pos.x - p.cam.x, f.pos.y + (f.crouch > .5 ? .85 : 1.32) - p.cam.y, f.pos.z - p.cam.z), yaw = Math.atan2(-v.x, -v.z), pit = Math.atan2(v.y, Math.hypot(v.x, v.z)), dy = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw)) / D, dp = (pit - p.pitch) / D, a = Math.hypot(dy, dp); if (a < ba) { ba = a; best = [dy, dp]; } } const ads = I.held('ads'); if (ads && !this.wasAim) this.snap = .16; this.wasAim = ads; this.snap = Math.max(0, (this.snap ?? 0) - dt); if (!best) return;
    const k = clamp(1 - ba / 7, 0, 1), slow = 1 - .5 * k; m.lx *= slow; m.ly *= slow; const act = Math.abs(m.lx) + Math.abs(m.ly) > .02 || I.held('fire') || Math.hypot(m.x, m.y) > .2, r = this.snap > 0 ? 11 : act ? 2.4 * k : 0; const g = 1 - Math.exp(-r * dt); m.lx += best[0] * -g / (1 - p.ads * (1 - this.settings.adsSens)); m.ly += best[1] * -g / (1 - p.ads * (1 - this.settings.adsSens));
  }
  light() { const S = this.e.S, t = this.fx.torch, c = this.e.cam, Z = this.def?.torch || {}; this.fx.torchLit = !!Z.lit; if (t) { S.uLP.value[0].set(c.position.x, c.position.y - .06, c.position.z, 1 / (Z.range || 22) ** 2); const k = this.e.S.uInvEv.value * (Z.k || 26) * (Z.near ? clamp(((this.bz ?? 9) / Z.near) ** (Z.pow || 1), Z.min || .34, 1) : 1); S.uLC.value[0].set(k, k * .95, k * .84); S.uSpot.value.set(1, Math.cos((Z.out || 25) * D), Math.cos((Z.inn || 3) * D), Z.soft || 0); const d = S.uSpotDir.value.set(0, 0, -1).applyQuaternion(c.quaternion);
    // 手電筒打在牆上的反光：在命中點放一盞很弱的點光，暗處才不會只剩一個光圈
    const h = this.world.cast(c.position, d, 16), L = h ? h.dist : 16, b = this.bz = damp(this.bz ?? L, L, 14, 1 / 60), p = V().copy(c.position).addScaledVector(d, Math.max(.3, b * .86 - .15)), q = k * (Z.bounce || 1) * .17 / (1 + b * b * .10); S.uLP.value[1].set(p.x, p.y, p.z, 1 / 64); S.uLC.value[1].set(q, q * .93, q * .80); this.fx.bounce = true; } else S.uSpot.value.x = 0; }
  /** 受傷、低血量、音樂與區域。 */
  feel(dt) {
    const p = this.player, L = this.e.look, hp = p.hp / p.maxHp, low = clamp((.42 - hp) / .42, 0, 1); this.pulse = Math.max(0, this.pulse - dt * 1.9); L.damage = damp(L.damage, Math.min(1, this.pulse * .8 + low * .75), 14, dt); L.desat = damp(L.desat, low * .55 + (p.dead ? .5 : 0), 5, dt); this.fade = damp(this.fade, this.fadeTo, this.fadeTo > this.fade ? 1.9 : 4, dt); L.fade = this.fade;
    if (!p.dead) { this.audio.setMuffle(low * .55); if (low > 0) { this.beat = (this.beat ?? 0) - dt; if (this.beat <= 0) { this.beat = 1.05 - low * .35; this.audio.play('heartbeat', { gain: .5 + low * .6 }); } } } const c = this.e.cam, u = (this.up ??= V()).set(0, 1, 0).applyQuaternion(c.quaternion); this.audio.setListener(c.position, p.fwd, u);
    if ((this.zoneT -= dt) <= 0) { this.zoneT = .3; const r = this.level.meta.rooms[this.level.roomAt(p.pos)]; if (r?.zone) this.audio.setZone(r.zone); }
    if (this.musicBase === 'calm' && this.state === 'play') { const f = this.dir.fighting && this.dir.time - this.dir.lastSeen < 6; this.fightT = f ? Math.min(2, this.fightT + dt) : Math.max(-7, this.fightT - dt); if (!this.combatOn && this.fightT > .7) { this.combatOn = true; this.fightT = 2; this.audio.music('combat', .8); } else if (this.combatOn && this.fightT <= -7 + 2) { this.combatOn = false; this.audio.music('calm', 5); } }
  }
  draw(dt) {
    const e = this.e, L = this.level, c = e.cam, a = L.ambient(c.position, this.av ??= V()), k = clamp((this.amb0 / Math.max(lum(a), 1e-4)) ** .42, .55, 1.75) * this.evBase, v = L.env.get(L.roomAt(c.position)); if (v) for (const n in e.dynEnv) e.dynEnv[n].value = v[n].value;
    e.pipOn = this.state !== 'menu' && this.player.ads > .5 && this.vm.scoped; c.updateMatrixWorld(); const f = this.fr ??= new THREE.Frustum(); f.setFromProjectionMatrix((this.fm ??= new THREE.Matrix4()).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); L.cull(f, c); this.dir.render(); if (this.state === 'menu') { e.look.fade = damp(e.look.fade, this.fadeTo, 1.6, dt); e.look.damage = 0; e.look.desat = 0; } e.render(dt, k);
  }
  /** 動態解析度：連續掉格就降一級，穩定有餘裕才升回來。 */
  quality(dt) {
    if (this.settings.quality !== 'auto' || Q.has('noscale')) return; if (this.settle > 0) { this.settle -= dt; this.times.length = 0; return; } this.times.push(dt); if (this.times.length < 75) return; const t = this.times.sort((a, b) => a - b), md = t[37] * 1000, p90 = t[67] * 1000; this.times = []; this.fpsNow = 1000 / md;
    if (md > 21 && this.step < STEPS.length - 1) { this.step += md > 30 ? 2 : 1; this.step = Math.min(this.step, STEPS.length - 1); this.cap = this.step; this.calm = 0; this.setScale(); } else if (md < 17.2 && p90 < 19 && this.step > 0) { if (++this.calm > (this.step <= (this.cap ?? 0) ? 14 : 5)) { this.step--; this.calm = 0; this.setScale(); } } else this.calm = 0;
  }
  setScale() { this.e.scale = STEPS[this.step]; this.e.resize(); this.settle = .5; }
}
const DOWN = V(0, -1, 0), lum = a => .2126 * a.x + .7152 * a.y + .0722 * a.z;

const g = window.G = new Game(); window.THREE = THREE;
/** 開不起來時告訴玩家怎麼辦：沒有 3D 繪圖、下載斷線、其他。 */
const why = e => !document.createElement('canvas').getContext('webgl2') ? ['開不了 3D 畫面', '電腦：到瀏覽器設定打開圖形（硬體）加速，再重新開啟。\n手機：更新系統，或改用 Safari、Chrome。'] : e instanceof Event || /讀不到|Load failed|Failed to fetch|NetworkError/i.test(e.message) ? ['下載中斷', '素材沒有下載完。確認網路後重新載入。'] : ['無法啟動', e.message];
g.boot().catch(err => { if (g.gone) return g.hud.show('lost'); console.error(err); g.lastError = String(err?.stack || err); const s = g.hud?.scr.lost; if (!s) return; const t = s.querySelector('h3'); t.style.whiteSpace = 'pre-line'; [s.querySelector('h2').textContent, t.textContent] = why(err); g.hud.show('lost'); });
