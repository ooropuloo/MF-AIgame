/** 鍵鼠、手把、觸控統一成同一組動作。press(x)＝這一格剛按下；held(x)＝按著。 */
import { keymap, codeOf, label } from './keys.js';
export class Input {
  constructor(el) {
    this.el = el; this.down = new Set(); this.hit = new Set(); this.dx = 0; this.dy = 0; this.sens = 1; this.invert = false; this.adsToggle = false; this.on = false; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'; this.stick = { x: 0, y: 0 }; this.lookRate = { x: 0, y: 0 }; this.pad = {}; this.bind();
    addEventListener('keydown', e => { const a = this.map[e.code]; if (!a) return; if (this.on || a === 'info') e.preventDefault(); if (!e.repeat) { this.down.add(a); this.hit.add(a); this.setDevice('mouse'); } });
    addEventListener('keyup', e => { const a = this.map[e.code]; if (a) this.down.delete(a); }); addEventListener('blur', () => this.clear());
    addEventListener('mousemove', e => { if (!this.on || this.device === 'touch') return; if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; this.dx += e.movementX * .062 * this.sens; this.dy += e.movementY * .062 * this.sens; });
    addEventListener('mousedown', e => { if (!this.on || this.device === 'touch') return; this.tries = 0; this.lock(); if (e.button === 0) this.tap('fire'); if (e.button === 2) { if (this.adsToggle) this.down.has('ads') ? this.down.delete('ads') : this.down.add('ads'); else this.down.add('ads'); } if (e.button === 1 || e.button === 3) this.tap('melee'); });
    addEventListener('mouseup', e => { if (e.button === 0) this.down.delete('fire'); if (e.button === 2 && !this.adsToggle) this.down.delete('ads'); if (e.button === 1 || e.button === 3) this.down.delete('melee'); }); addEventListener('contextmenu', e => e.preventDefault()); addEventListener('wheel', e => { if (!this.on || Math.abs(e.deltaY) < 4 || performance.now() - (this.wt || 0) < (this.scope ? 110 : 260)) return; this.wt = performance.now(); this.hit.add(this.scope ? e.deltaY < 0 ? 'zin' : 'zout' : 'swap'); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === el; if (!l) { this.clear(); this.onUnlock?.(); } });
  }
  /** 換上玩家改過的按鍵；按著的先放開，不然舊的那顆會卡住 */
  bind(keys) { this.keys = keys; this.map = keymap(keys); this.down.clear(); this.hit.clear(); }
  /** 這個動作現在是哪一顆鍵，給畫面顯示用 */
  key(a) { return label(codeOf(this.keys, a)); }
  setDevice(d) { if (this.device !== d) { this.device = d; this.onDevice?.(d); } }
  tap(a) { this.down.add(a); this.hit.add(a); }
  up(a) { this.down.delete(a); }
  clear() { this.down.clear(); this.hit.clear(); this.dx = this.dy = 0; this.stick.x = this.stick.y = 0; this.lookRate.x = this.lookRate.y = 0; }
  /** 鎖定滑鼠。剛按 Esc 放開後的一秒多內瀏覽器會拒絕，所以失敗要隔一下再試；沒鎖到時滑鼠移動照樣能轉視角。 */
  lock() {
    clearTimeout(this.lt); if (this.device !== 'mouse' || document.pointerLockElement === this.el || !this.el.requestPointerLock) return; const again = () => { if ((this.tries = (this.tries || 0) + 1) < 6) this.lt = setTimeout(() => this.on && this.lock(), 600); }, req = o => Promise.resolve(this.el.requestPointerLock(o));
    try { req({ unadjustedMovement: true }).catch(e => e?.name === 'NotSupportedError' ? req() : Promise.reject(e)).then(() => { this.tries = 0; }, again); } catch { again(); }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  /** 開著狙擊鏡時：手把十字鍵上下、手機的隕石和多頭蛇兩顆，改成調倍率 */
  lens() { if (!this.scope) return 0; const [a, b] = this.device === 'pad' ? ['swap', 'meteor'] : this.device === 'touch' ? ['meteor', 'hydra'] : []; const n = +(this.press('zin') || this.press(a)) - +(this.press('zout') || this.press(b)); if (a) { this.hit.delete(a); this.hit.delete(b); } return n; }
  press(a) { return this.hit.has(a); }
  held(a) { return this.down.has(a); }
  /** 每格呼叫一次，回傳移動向量與視角變化（度）。 */
  sample(dt) {
    let x = +this.down.has('r') - +this.down.has('l'), y = +this.down.has('f') - +this.down.has('b'); const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } let lx = this.dx, ly = this.dy; this.dx = this.dy = 0;
    if (this.stick.x || this.stick.y) { x = this.stick.x; y = this.stick.y; } const g = this.gamepad(dt); if (g) { if (g.x || g.y) { x = g.x; y = g.y; } lx += g.lx; ly += g.ly; }
    return { x, y, lx, ly: this.invert ? -ly : ly, run: this.held('sprint') || (this.device !== 'mouse' && y > .92) };
  }
  gamepad(dt) {
    const p = navigator.getGamepads?.().find(q => q && q.mapping === 'standard'); if (!p) return null; const dz = v => { const a = Math.abs(v); return a < .14 ? 0 : Math.sign(v) * (a - .14) / .86; }, c = v => Math.sign(v) * Math.abs(v) ** 1.7;
    const x = dz(p.axes[0]), y = -dz(p.axes[1]), lx = c(dz(p.axes[2])), ly = c(dz(p.axes[3])); if (x || y || lx || ly || p.buttons.some(b => b.pressed)) this.setDevice('pad'); const k = (this.held('ads') ? 95 : 215) * dt * this.sens;
    for (const [i, a] of [[7, 'fire'], [6, 'ads'], [0, 'jump'], [1, 'crouch'], [2, 'reload'], [3, 'use'], [5, 'nade'], [4, 'light'], [10, 'sprint'], [11, 'melee'], [9, 'pause'], [8, 'info'], [13, 'meteor'], [14, 'hydra'], [12, 'swap']]) { const b = p.buttons[i]?.pressed; if (b && !this.pad[i]) this.tap(a); if (!b && this.pad[i]) this.up(a); this.pad[i] = b; }
    return { x, y, lx: lx * k, ly: ly * k * .72 };
  }
  end() { this.hit.clear(); }
}
