// 音效引擎（WebAudio）。介面見 docs/DESIGN.md「音效」，音效名稱表見 tools/audio/README.md。
//
// 訊號流：
//   聲源 ─ 增益 ─ 空氣吸收低通 ─ HRTF 方位 ─┬─ 匯流排 sfx / voice / amb ─ 悶聲低通 ─ 閃避 ─┐
//          └─ 殘響送出 ─ 目前 zone 的卷積 ──┘                                music ─ 閃避 ─┼─ 壓限 ─ 軟削峰 ─ 主音量
//                                                                       ui（不受悶聲影響）─┘

const db = (v) => 10 ** (v / 20);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const X = (p) => p.x ?? p[0], Y = (p) => p.y ?? p[1], Z = (p) => p.z ?? p[2];
const V = (p) => [X(p), Y(p), Z(p)];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const NOOP = { stop() {}, setGain() {}, setRate() {}, setPos() {}, dead: true };

// size：寬、高、長（公尺）；rt：125 Hz、500 Hz、2 kHz、8 kHz 的殘響秒數；refl：牆面反射率；wet：殘響音量（dB）
const ZONES = {
  ward: { size: [7, 3.4, 11], rt: [0.85, 0.7, 0.55, 0.3], refl: 0.74, early: 0.10, wet: -10, amb: 'amb_ward' },
  corridor: { size: [2.8, 3.2, 34], rt: [1.5, 1.45, 1.1, 0.5], refl: 0.86, early: 0.22, wet: -8, amb: 'amb_corridor' },
  hall: { size: [18, 8, 26], rt: [2.8, 2.5, 1.8, 0.8], refl: 0.84, early: 0.20, wet: -7.5, amb: 'amb_corridor', ambRate: 0.88 },
  basement: { size: [12, 3, 16], rt: [1.9, 1.6, 0.95, 0.4], refl: 0.82, early: 0.13, wet: -8, amb: 'amb_basement' },
  city: { size: null, rt: [2.2, 2.0, 1.3, 0.6], refl: 0, early: 0.8, wet: -10, amb: 'amb_corridor', ambRate: 0.74 },
  outdoor: { size: null, rt: [1.5, 1.3, 0.8, 0.35], refl: 0, early: 0.7, wet: -12, amb: 'amb_forest' },
};

// 隨機環境點音：[名稱, 最短間隔, 最長間隔, 最近, 最遠, 高度下限, 高度上限]
const AMBIENT = {
  ward: [['drip', 4, 11, 3, 9, -1.4, -1], ['creak_wood', 14, 34, 5, 12, -1, 2], ['wind_gust', 18, 40, 8, 14, 0, 2], ['groan_metal', 45, 95, 10, 20, 0, 3], ['spark', 25, 70, 5, 12, 1, 2]],
  corridor: [['drip', 6, 15, 4, 14, -1.4, -1], ['groan_metal', 28, 60, 12, 26, 0, 2], ['pipe_knock', 18, 45, 8, 22, 1, 2], ['creak_wood', 24, 50, 6, 16, -1, 1]],
  hall: [['drip', 5, 14, 4, 14, -1.4, -1], ['wind_gust', 14, 34, 8, 16, 2, 6], ['groan_metal', 30, 70, 10, 24, 2, 6], ['creak_wood', 18, 40, 6, 16, 0, 4]],
  basement: [['drip', 2, 7, 3, 10, -1.4, -1], ['pipe_knock', 8, 22, 5, 16, 0, 2], ['steam_burst', 14, 36, 5, 14, 0, 2], ['groan_metal', 30, 70, 8, 18, 0, 2]],
  city: [['drip', 2, 6, 3, 10, -1.4, 1], ['spark', 14, 38, 6, 16, 2, 5], ['groan_metal', 30, 70, 14, 30, 3, 9], ['wind_gust', 10, 26, 8, 18, 3, 8], ['rumble_far', 20, 50, 35, 60, 0, 6]],
  outdoor: [['branch', 9, 24, 6, 18, -1, 5], ['wind_gust', 9, 22, 8, 18, 2, 6], ['crow', 28, 75, 18, 40, 6, 14], ['owl', 50, 110, 18, 36, 5, 10], ['rumble_far', 35, 90, 35, 60, 0, 6]],
};

const STEP = { plaster: 'concrete', flesh: 'soft', cloth: 'soft' };
const CASE = { plaster: 'concrete', glass: 'concrete', cloth: 'dirt', flesh: 'dirt', gravel: 'dirt' };
// 先解碼開場就用得到的，其餘在背景補
const FIRST = ['ui', 'gun_self', 'mech', 'reload', 'gun_near', 'impact', 'step', 'hit', 'casing', 'whiz', 'foley'];

export class AudioEngine {
  constructor(base = 'assets/audio/', opts = {}) {
    this.base = base.endsWith('/') ? base : base + '/';
    this.lite = opts.lite ?? (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
    this.maxVoices = opts.maxVoices ?? (this.lite ? 26 : 44);
    this.maxHrtf = opts.maxHrtf ?? (this.lite ? 7 : 16);
    this.autoAmbience = opts.autoAmbience ?? true;
    this.ctx = null;
    this.zone = null;
    this.voices = [];
    this.pos = [0, 0, 0];
    this.volume = { master: 1, sfx: 1, music: 0.8, voice: 1 };
    this.occluder = null;
    this._man = null;
    this._buf = new Map();     // 名稱 → AudioBuffer[]（變化）
    this._loopBuf = new Map(); // 循環檔名 → { p: Promise<AudioBuffer>, used }
    this._ir = {};
    this._last = new Map();
    this._warned = new Set();
    this._music = { name: null, h: null, turn: 0 };
    this._amb = { name: null, h: null };
    this._nextAmb = {};
    this._muffle = 0;
    if (opts.context) this._attach(opts.context);
  }

  // ---------- 載入 ----------
  async load(onProgress = () => {}) {
    const get = async (f, on) => {
      const r = await fetch(this.base + f);
      if (!r.ok) throw new Error(`音效檔載入失敗：${f}（${r.status}）`);
      if (!on || !r.body?.getReader) return r.arrayBuffer();
      const out = [], rd = r.body.getReader();
      for (let n = 0; ;) {
        const { done, value } = await rd.read();
        if (done) return new Blob(out).arrayBuffer();
        out.push(value);
        on(n += value.length);
      }
    };
    this._man = JSON.parse(new TextDecoder().decode(await get('manifest.json')));
    this._pack = await get(this._man.pack, (n) => onProgress(0.6 * Math.min(1, n / this._man.bytes)));
    for (const z in ZONES) { this._ir[z] = this._impulse(z); await new Promise((r) => setTimeout(r)); }

    const rank = (n) => { const i = FIRST.indexOf(this._man.sfx[n].c); return i < 0 ? 99 : i; };
    const names = Object.keys(this._man.sfx).sort((a, b) => rank(a) - rank(b));
    const core = names.filter((n) => rank(n) < 99);
    let done = 0;
    await this._each(core, 8, async (n) => { await this._decode(n); onProgress(0.6 + 0.4 * (++done / core.length)); });
    this._loadSpeech();
    this.ready = this._each(names.slice(core.length), 4, (n) => this._decode(n)).then(() => { this._pack = null; });
    this._replay();
    onProgress(1);
  }

  async _each(list, width, fn) {
    let i = 0;
    await Promise.all(Array.from({ length: width }, async () => { while (i < list.length) await fn(list[i++]); }));
  }

  // 解碼不需要真正的 AudioContext；在手勢之前建立它會被瀏覽器擋下並印警告
  _decoder(rate) {
    if (this.ctx && !rate) return this.ctx;
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    try { return new C(2, 1, rate || 48000); } catch { return new C(2, 1, 48000); }
  }

  _decodeData(ctx, data) {
    return new Promise((ok, no) => { const p = ctx.decodeAudioData(data, ok, no); p?.catch?.(no); });
  }

  _decode(name) {
    let b = this._buf.get(name);
    if (!b) {
      const dec = this._dec ??= this._decoder();
      b = { list: [], p: null };
      b.p = Promise.all(this._man.sfx[name].f.map(([o, n], i) => this._decodeData(dec, this._pack.slice(o, o + n)).then((x) => { b.list[i] = x; }, () => this._warn(`音效解碼失敗：${name} #${i + 1}`))));
      this._buf.set(name, b);
    }
    return b.p;
  }

  _warn(msg) { if (!this._warned.has(msg)) { this._warned.add(msg); console.warn(msg); } }

  // ---------- 任務語音：整包先抓下來，輪到那句才解碼；沒有語音檔也能玩 ----------
  async _loadSpeech() {
    try { const [i, b] = await Promise.all(['voice.json', 'voice.bin'].map((f) => fetch(this.base + f).then((r) => { if (!r.ok) throw 0; return f.endsWith('json') ? r.json() : r.arrayBuffer(); }))); this._say = { i, b }; } catch { this._warn('沒有任務語音檔'); }
  }

  /** 唸一句台詞，回傳秒數（沒有這句就回 0）。同時只會有一句。 */
  speech(text) {
    this.hush();
    const e = this._say?.i[text];
    if (!e) return 0;
    if (this.ctx?.state === 'running' || this._offline) {
      const id = this._sid = {};
      this._decodeData(this.ctx, this._say.b.slice(e[0], e[0] + e[1])).then((b) => {
        if (this._sid !== id) return;
        const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), t = this.now + 0.1;
        s.buffer = b; s.connect(g).connect(this.bus.radio); s.start(t); this._line = { s, g };
        this._ramp(this._mvoice.gain, 0.6, 0.3);
        s.onended = () => { if (this._line?.s === s) { this._line = null; this._ramp(this._mvoice.gain, 1, 0.9); } };
      }, () => {});
    }
    return e[2] + 0.1;
  }

  hush(sec = 0.05) { this._sid = null; const l = this._line; if (!l) return; this._line = null; this._ramp(l.g.gain, 0, sec); l.s.stop(this.now + sec * 2); this._ramp(this._mvoice.gain, 1, 0.9); }

  // 先解碼待會要用的長檔（循環、配樂、重音），切換時才不會慢半拍
  prepare(...names) { for (const n of names) if (this._man?.loops[n]) this._loopData(n).catch(() => {}); }

  _loopData(name) {
    let e = this._loopBuf.get(name);
    if (!e) {
      const L = this._man.loops[name];
      // 環境與配樂在 14 kHz 以上沒有內容，用 32 kHz 解碼省三分之一記憶體
      const p = fetch(this.base + L.file).then((r) => {
        if (!r.ok) throw new Error(`音效檔載入失敗：${L.file}（${r.status}）`);
        return r.arrayBuffer();
      }).then((d) => this._decodeData(this._decoder(32000), d)).then((b) => { if (L.loop) seal(b, L.loop[0], L.loop[1]); return b; });
      p.catch(() => this._loopBuf.delete(name));
      this._loopBuf.set(name, e = { p });
    }
    e.used = performance.now();
    return e.p;
  }

  // 解碼後的長檔很佔記憶體（一段配樂約 16 MB），只留最近用到的幾個
  _trimLoops() {
    const live = new Set([this._music.name && `music_${this._music.name}`, this._amb.name]);
    const idle = [...this._loopBuf].filter(([n]) => !live.has(n)).sort((a, b) => a[1].used - b[1].used);
    while (idle.length > (this.lite ? 2 : 5)) this._loopBuf.delete(idle.shift()[0]);
  }

  // ---------- 啟動 ----------
  resume() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return Promise.resolve();
      // iOS：不設成 playback 的話，側邊靜音鍵會把遊戲也靜音
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* 舊版沒有 */ }
      let c;
      try { c = new C({ latencyHint: 'interactive', sampleRate: 48000 }); } catch { c = new C(); }
      this._attach(c);
      const s = this.ctx.createBufferSource();   // iOS 要在手勢裡真的播一次才會解鎖
      s.buffer = this.ctx.createBuffer(1, 32, this.ctx.sampleRate);
      s.connect(this.ctx.destination);
      s.start();
      const wake = () => { if (this._want && this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {}); };
      document.addEventListener('visibilitychange', () => { document.hidden ? this.ctx.suspend().catch(() => {}) : wake(); });
      // 來電、切換耳機後 iOS 會停在 interrupted，要等下一次觸控才能恢復
      for (const e of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(e, wake, { passive: true });
    }
    this._want = true;
    return this.ctx.resume?.() ?? Promise.resolve();
  }

  suspend() { this._want = false; return this.ctx?.suspend?.() ?? Promise.resolve(); }

  _attach(ctx) {
    this.ctx = ctx;
    const G = (v = 1, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const out = this._out = G(1, ctx.destination);
    const shaper = ctx.createWaveShaper();       // 最後一道軟削峰：平常不動作，只接住壓限器來不及處理的尖峰
    shaper.curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = (i / 2048 - 1) * 2, a = Math.abs(x), k = 0.75;
      return Math.sign(x) * (a < k ? a : k + (0.97 - k) * Math.tanh((a - k) / (0.97 - k)));
    });
    shaper.connect(out);
    const comp = this._comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -8; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.007; comp.release.value = 0.12;
    // 規格要求壓限器自動補增益；反向扣掉，沒觸發壓限時進出才會一樣大。0.5 是配合削峰曲線的 ±2 範圍
    const post = G(0.5 * db(-MAKEUP), shaper);
    comp.connect(post);

    const world = this._duck = G(1, comp);
    const muf = this._muf = ctx.createBiquadFilter();
    muf.type = 'lowpass'; muf.frequency.value = Math.min(22000, ctx.sampleRate * 0.49); muf.Q.value = 0.4;
    muf.connect(world);
    this._mduck = G(1, comp);
    this._mside = G(1, this._mduck);
    this.bus = { sfx: G(1, muf), voice: G(1, muf), amb: G(1, muf), music: G(1, this._mvoice = G(1, this._mside)), ui: G(1, comp), radio: G(1, comp) };
    this._ambSide = G(1, this.bus.amb);
    this._wetOut = G(1, muf);
    this._wetSide = G(1, this._wetOut);
    this._send = ctx.createBiquadFilter();       // 低頻不進殘響，連發與爆炸才不會糊成一團
    this._send.type = 'highpass'; this._send.frequency.value = 170; this._send.Q.value = 0.6;
    this._conv = {};
    // 第一個 HRTF 節點會觸發載入資料庫，先放一個啞的，開第一槍時才不會卡頓
    try { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.connect(out); this._warm = p; } catch { /* 不支援就用一般聲像 */ }
    this._applyVolume(0);
    this._replay();
  }

  // 載入完成或手勢啟動之前就設定過的場所與配樂，兩者都到齊時補做
  _replay() {
    const z = this.zone, m = this._music.name;
    if (!this.ctx || !this._man) return;
    if (z && !this._conv[z]) { this.zone = null; this.setZone(z); }
    if (m && !this._music.h) { this._music.name = null; this.music(m, 1.5); }
  }

  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  // setTargetAtTime 從當下的實際值接手，不必讀 param.value（Firefox 讀不到自動化途中的值）
  _ramp(param, v, sec) {
    const t = this.now;
    param.cancelScheduledValues(t);
    sec > 0.001 ? param.setTargetAtTime(v, t, sec / 5) : param.setValueAtTime(v, t);
  }

  setVolume(v) { Object.assign(this.volume, v); this._applyVolume(0.05); }

  _applyVolume(sec) {
    if (!this.ctx) return;
    const v = this.volume, sq = (x) => clamp(x, 0, 1) ** 1.6;      // 滑桿接近聽感
    this._ramp(this._out.gain, sq(v.master), sec);
    for (const k of ['sfx', 'amb', 'ui']) this._ramp(this.bus[k].gain, sq(v.sfx), sec);
    this._ramp(this._wetOut.gain, sq(v.sfx), sec);
    this._ramp(this.bus.voice.gain, sq(v.voice), sec);
    this._ramp(this.bus.radio.gain, sq(v.radio ?? 1) * 0.56, sec);
    this._ramp(this.bus.music.gain, sq(v.music), sec);
  }

  // ---------- 聽者與空間 ----------
  setListener(p, f, u) {
    this.pos = V(p);
    if (!this.ctx) return;
    const L = this.ctx.listener;
    if (L.positionX) {
      L.positionX.value = this.pos[0]; L.positionY.value = this.pos[1]; L.positionZ.value = this.pos[2];
      L.forwardX.value = X(f); L.forwardY.value = Y(f); L.forwardZ.value = Z(f);
      L.upX.value = X(u); L.upY.value = Y(u); L.upZ.value = Z(u);
    } else {
      L.setPosition(...this.pos);
      L.setOrientation(...V(f), ...V(u));
    }
    const t = this.now;
    if (t - (this._tick ?? -1) > 0.1) {
      this._tick = t;
      for (const v of this.voices) if (v.track) this._space(v, 0.12);
      if (this.autoAmbience) this._ambient(t);
    }
  }

  // fn(pos) → 0（看得到）..1（完全擋住）；擋住的聲音變悶變小，殘響不變
  setOccluder(fn) { this.occluder = fn; }

  setZone(name, sec = 0.8) {
    if (!ZONES[name] || name === this.zone) return;
    const old = this.zone;
    this.zone = name;
    this._nextAmb = {};
    if (!this.ctx || !this._man) return;
    const Zn = ZONES[name], o = this._conv[old];
    let c = this._conv[name];
    if (!c) {
      const conv = this.ctx.createConvolver(), g = this.ctx.createGain();
      conv.normalize = false;
      conv.channelCount = 1; conv.channelCountMode = 'explicit';
      conv.buffer = this._irFor(name);
      g.gain.value = 0;
      conv.connect(g).connect(this._wetSide);
      c = this._conv[name] = { conv, g };
    }
    clearTimeout(c.off);
    this._send.connect(c.conv);
    this._ramp(c.g.gain, db(Zn.wet), o ? sec : 0);
    if (o) {
      this._ramp(o.g.gain, 0, sec);
      o.off = setTimeout(() => { try { this._send.disconnect(o.conv); } catch { /* 已斷開 */ } }, sec * 1000 + 3500);   // 沒接輸入的卷積不耗運算
    }
    if (this.autoAmbience) this.ambience(Zn.amb, 1.8, { rate: Zn.ambRate ?? 1 });
  }

  ambience(name, fade = 1.8, opts = {}) {
    const key = name && `${name}@${opts.rate ?? 1}`;
    if (key === this._amb.key) return;
    this._amb.h?.stop(fade);
    this._amb = { name, key, h: name ? this.loop(name, { ...opts, fade, out: this._ambSide }) : null };
    this._trimLoops();
  }

  _ambient(t) {
    if (!this.zone || this.ctx.state === 'suspended' || /combat|boss/.test(this._music.name ?? '')) return;
    for (const [n, a, b, r0, r1, y0, y1] of AMBIENT[this.zone]) {
      if (this._nextAmb[n] === undefined) this._nextAmb[n] = t + rand(a * 0.3, b);
      if (t < this._nextAmb[n]) continue;
      this._nextAmb[n] = t + rand(a, b);
      const w = rand(0, 6.283), r = rand(r0, r1);
      this.play(n, { pos: [this.pos[0] + Math.cos(w) * r, this.pos[1] + rand(y0, y1), this.pos[2] + Math.sin(w) * r], gain: rand(0.6, 1), occlude: false });
    }
  }

  // ---------- 發聲 ----------
  _pick(name, n) {
    if (n < 2) return 0;
    const last = this._last.get(name) ?? -1;
    let i = Math.floor(Math.random() * (n - 1));
    if (i >= last && last >= 0) i++;       // 不連續播同一個變化
    this._last.set(name, i % n);
    return i % n;
  }

  play(name, o = {}) {
    const S = this._man?.sfx[name];
    if (!S) {
      if (this._man?.loops[name]) return this.loop(name, { ...o, once: !this._man.loops[name].loop });
      if (this._man) this._warn(`沒有這個音效：${name}`);
      return NOOP;
    }
    if (!this.ctx || (this.ctx.state !== 'running' && this.now > 0 && !this._offline)) return NOOP;       // 剛啟動還沒跑起來時照排，按鈕聲才不會被吃掉
    const b = this._buf.get(name);
    const i = this._pick(name, S.f.length);
    if (!b?.list[i]) { if (!b && this._pack) this._decode(name); return NOOP; }
    const C = this._man.cats[S.c];
    const pv = o.vary === false ? 0 : C.pv;
    return this._voice(b.list[i], {
      name, cat: S.c, C, base: db(S.f[i][2] + (pv ? rand(-1, 0.6) : 0)),
      ...o, loop: o.loop ? S.loop : null, rate: (o.rate ?? 1) * (1 + rand(-pv, pv)),
    });
  }

  loop(name, o = {}) {
    if (this._man?.sfx[name]) return this.play(name, { ...o, loop: true, vary: false });
    const L = this._man?.loops[name];
    if (!L || !this.ctx) return NOOP;
    // 長檔要先下載解碼，先回傳把手，準備好才真的出聲
    const h = { v: null, dead: false, g: o.gain ?? 1, r: o.rate ?? 1,
      stop(f = 0.5) { this.dead = true; this.v?.stop(f); },
      setGain(g, t) { this.g = g; this.v?.setGain(g, t); },
      setRate(r) { this.r = r; this.v?.setRate(r); },
      setPos(p) { o.pos = p; this.v?.setPos(p); } };
    const t0 = this.now;
    h.ready = this._loopData(name).then((buf) => {
      if (h.dead) return;
      if (o.once && !this._offline && this.now - t0 > 0.6) return;     // 重音遲到就不要播了
      const off = L.loop ? L.loop[0] + (o.offset ?? 0) % (L.loop[1] - L.loop[0]) : 0;
      h.v = this._voice(buf, { name, cat: 'long', C: { bus: L.bus, ref: 0, prio: 99, wet: 0, pv: 0 }, base: db(L.gain), ...o, gain: h.g, rate: h.r, loop: L.loop, offset: off });
    }).catch((e) => this._warn(e.message));
    return h;
  }

  _voice(buffer, o) {
    const { ctx } = this, { C } = o, t = this.now + (o.delay ?? 0);
    const pos = o.pos && C.ref ? V(o.pos) : null;
    const v = { ...o, pos, t0: t, gain: o.gain ?? 1, track: !!o.loop && !!pos };
    const d = pos ? dist(pos, this.pos) : 0;
    if (pos && !o.loop && d > C.max) return NOOP;
    v.att = pos ? C.ref / (C.ref + C.roll * Math.max(0, d - C.ref)) : 1;
    v.score = C.prio * 6 + 20 * Math.log10(v.gain * v.att + 1e-4);
    if (!this._room(v)) return NOOP;

    const src = v.src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = o.rate ?? 1;
    const g = v.g = ctx.createGain();
    const peak = v.base * v.gain;
    g.gain.setValueAtTime(o.fade ? 0 : peak, t);
    if (o.fade) g.gain.setTargetAtTime(peak, t, o.fade / 3);       // 線性漸變被中途取消會跳回起點，這個不會
    src.connect(g);
    const out = o.out ?? this.bus[o.bus ?? C.bus] ?? this.bus.sfx;
    v.nodes = [src, g];

    let tail = g;
    if (pos) {
      const f = v.lp = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.Q.value = 0.3;
      const p = v.pan = ctx.createPanner();
      // 循環會一直佔著 HRTF 名額，只給坦克；環境點音最多用一半，留給槍聲與腳步
      const quota = o.loop && C.prio < 9 ? 0 : C.prio < 3 ? this.maxHrtf / 2 : this.maxHrtf;
      v.hrtf = this.voices.filter((q) => q.hrtf).length < quota;
      p.panningModel = v.hrtf ? 'HRTF' : 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = C.ref; p.rolloffFactor = C.roll; p.maxDistance = 10000;
      place(p, pos);
      g.connect(f).connect(p);
      v.occ = ctx.createGain();
      p.connect(v.occ).connect(out);
      v.nodes.push(f, p, v.occ);
      tail = null;
    } else if (o.pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = o.pan;
      g.connect(p);
      v.nodes.push(p);
      tail = p;
    }
    tail?.connect(out);
    const wet = (o.wet ?? 1) * C.wet;
    if (wet > 0 && this.zone) {
      v.wetAmt = wet;
      v.send = ctx.createGain();
      g.connect(v.send).connect(this._send);
      v.nodes.push(v.send);
    }
    this._space(v, 0);

    if (o.loop) { src.loop = true; src.loopStart = o.loop[0]; src.loopEnd = o.loop[1]; }
    src.start(t, o.offset ?? (o.loop ? o.loop[0] : 0));
    src.onended = () => { v.dead = true; for (const n of v.nodes) n.disconnect(); const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1); };
    this.voices.push(v);
    return this._handle(v);
  }

  // 距離、遮蔽 → 低通、殘響比例。單發音只在開始時算一次；會動的循環由 setListener 每 0.1 秒更新
  _space(v, sec) {
    const p = v.pos, C = v.C;
    let k = 1;
    if (p) {
      const d = dist(p, this.pos);
      const occ = this.occluder && v.occlude !== false ? clamp(this.occluder(p) || 0, 0, 1) : 0;
      const f = clamp((18000 / (1 + (d / 18) ** 1.3)) * (1 - 0.94 * occ), 250, this.ctx.sampleRate * 0.49);
      sec ? v.lp.frequency.setTargetAtTime(f, this.now, sec) : (v.lp.frequency.value = f);
      const edge = v.track ? clamp((C.max - d) / (C.max * 0.15), 0, 1) : 1, a = (1 - 0.5 * occ) * edge;
      sec ? v.occ.gain.setTargetAtTime(a, this.now, sec) : (v.occ.gain.value = a);
      if (v.track && !edge !== !!v.far) { v.far = !edge; v.far ? v.g.disconnect(v.lp) : v.g.connect(v.lp); }     // 超出範圍的循環不再做方位運算
      k = Math.sqrt(C.ref / (C.ref + C.roll * Math.max(0, d - C.ref))) * edge;       // 直達聲衰減得比殘響快，遠處自然聽起來比較「濕」
    }
    if (v.send) sec ? v.send.gain.setTargetAtTime(v.wetAmt * k, this.now, sec) : (v.send.gain.value = v.wetAmt * k);
  }

  // 發聲數滿了就搶最不重要的單發音；新來的更不重要就放棄。循環不會被搶，搶掉就回不來了
  _room(v) {
    if (v.cat === 'long') return true;
    const live = this.voices.filter((q) => !q.dying && q.cat !== 'long'), shots = live.filter((q) => !q.loop);
    const worth = (q) => q.score - (this.now - q.t0) * 4;
    const same = v.loop ? [] : shots.filter((q) => q.name === v.name);
    if (same.length >= (v.C.prio > 6 ? 8 : 5)) { this._kill(same[0]); return true; }
    if (live.length < this.maxVoices) return true;
    const low = shots.reduce((m, q) => (!m || worth(q) < worth(m) ? q : m), null);
    if (!low || worth(low) > v.score) return false;
    this._kill(low);
    return true;
  }

  _kill(v, fade = 0.015) {
    if (v.dying) return;
    v.dying = true;
    const wait = this.now < v.t0;        // 還沒開始就取消：直接不要播
    if (!wait) this._ramp(v.g.gain, 0, fade);
    try { v.src.stop(wait ? 0 : this.now + fade + 0.01); } catch { /* 已經停了 */ }
  }

  _handle(v) {
    const E = this;
    return {
      get dead() { return !!v.dead || !!v.dying; },
      stop(fade = 0.05) { E._kill(v, fade); },
      setGain(g, t = 0.05) { if (!v.dying) { v.gain = g; E._ramp(v.g.gain, v.base * g, t); } },
      setRate(r) { v.src.playbackRate.setTargetAtTime(r, E.now, 0.04); },
      setPos(p) { if (v.pan) { v.pos = V(p); place(v.pan, v.pos); } },
    };
  }

  // ---------- 遊戲事件 ----------
  // 近聲與遠聲在 a～b 公尺之間交叉淡化，並延遲聲音傳過來的時間
  _shot(near, far, pos, a, b, o) {
    const p = V(pos), d = dist(p, this.pos), k = clamp((d - a) / (b - a), 0, 1) * Math.PI / 2, delay = Math.min(0.3, d / 343);
    const h = k < 1.57 ? this.play(near, { ...o, pos: p, delay, gain: o.gain * Math.cos(k) }) : NOOP;
    const f = k > 0 ? this.play(far, { ...o, pos: p, delay, gain: o.gain * Math.sin(k) }) : NOOP;
    return h === NOOP ? f : h;
  }

  // id 除了六種槍，也接受 'tank'（主砲）
  gun(id, { pos, self = !pos, suppressed = false, gain = 1 } = {}) {
    if (id === 'tank') return this._shot('tank_fire', 'tank_fire_far', pos ?? this.pos, 45, 110, { gain });
    const n = suppressed ? 'gun_sup' : `gun_${id}`;
    if (!self) return suppressed ? this.play('gun_sup_near', { pos, gain, delay: Math.min(0.3, dist(V(pos), this.pos) / 343) }) : this._shot(`${n}_near`, `${n}_far`, pos, 12, 45, { gain });
    const out = (this.zone === 'outdoor' || this.zone === 'city') && !suppressed;
    this._selfShot?.stop(0.09);        // 連發時前一槍的低頻尾巴疊起來會糊成一片
    this._selfShot = this.play(`${n}_self`, { gain: out ? gain * 1.3 : gain });       // 戶外少了牆面反射，補回份量
    this.play(`gun_${id}_mech`, { delay: 0.012, pan: 0.16, gain: gain * 1.5 });
    if (out) this.play(`gun_${id}_far`, { delay: 0.05, gain: 0.3 * gain, wet: 0.4 });
    if (this.ctx && !suppressed) {
      this._dip(this._ambSide, 0.35, 0.25, 0.35);
      this._dip(this._mside, 0.7, 0.12, 0.25);
      this._dip(this._wetSide, 0.4, 0.045, 0.07);      // 上一槍的尾音讓開，連發才一發一發分明
    }
    return this._selfShot;
  }

  impact(surface, { pos, gain = 1, ricochet } = {}) {
    const n = this._man?.sfx[`impact_${surface}`] ? surface : 'concrete';
    if (ricochet ?? (/concrete|metal|tile/.test(n) && Math.random() < 0.1)) this.play('ricochet', { pos, gain: 0.8 * gain, delay: 0.01 });
    return this.play(`impact_${n}`, { pos, gain });
  }

  // 沒給 pos＝玩家自己的腳步：不走方位、比較小聲，外加衣物裝備聲
  step(surface, { pos, gain = 1, run = false } = {}) {
    const s = STEP[surface] ?? surface, n = this._man?.sfx[`step_${s}`] ? s : 'concrete', k = gain * (run ? 1.35 : 0.85);
    if (!pos) this.play(run ? 'gear' : 'cloth', { gain: k * 0.7, delay: 0.03 });
    return this.play(`step_${n}`, { pos, gain: pos ? k : k * 0.75, rate: run ? 1.04 : 0.97, pan: pos ? 0 : (this._foot = -(this._foot ?? 0.12)) });
  }

  casing(surface, { pos, gain = 1, shotgun = false, delay = 0 } = {}) {
    const s = CASE[surface] ?? surface, n = this._man?.sfx[`casing_${s}`] ? s : 'concrete';
    return this.play(shotgun && n !== 'dirt' ? 'casing_shotgun' : `casing_${n}`, { pos, gain, delay });
  }

  explosion({ pos, size = 1, ring = true } = {}) {
    const p = pos ? V(pos) : this.pos, d = dist(p, this.pos), near = clamp(1 - d / (11 * size), 0, 1);
    this._shot('explosion_near', 'explosion_far', p, 18, 58, { gain: 1.35 * size, rate: 1 / Math.sqrt(clamp(size, 0.6, 2)) });
    this.play('rubble', { pos: p, delay: 0.35 + d / 343, gain: 0.8 });
    if (this.ctx && d < 45 * size) {
      this._dip(this._ambSide, 0.2, 0.5, 0.6);
      this._dip(this._mside, 0.45, 0.35, 0.5);
    }
    if (near > 0.15) {
      this.duck(0.75 * near, 1.6 + near);
      if (ring) this.tinnitus(near);
    }
  }

  // 爆炸耳鳴：悶聲隨時間退去，尖音留得比較久
  tinnitus(amount = 1) {
    if (!this.ctx) return;
    const { ctx } = this, t = this.now, end = 1.6 + 2.6 * amount;
    this._ring?.gain.cancelScheduledValues(t);
    this._ring?.gain.setTargetAtTime(0, t, 0.02);
    const g = this._ring = ctx.createGain();
    g.connect(this.bus.ui);
    g.gain.setValueAtTime(0, t);
    g.gain.setTargetAtTime(0.02 * amount, t, 0.05);
    g.gain.setTargetAtTime(0, t + 0.3, end / 3.2);
    [[5830, 1], [5846, 0.6], [7210, 0.35]].forEach(([f, a]) => {
      const o = ctx.createOscillator(), k = ctx.createGain();
      o.frequency.value = f; k.gain.value = a;
      o.connect(k).connect(g); o.start(t); o.stop(t + end + 1.2);
      o.onended = () => k.disconnect();
    });
    this._shock = { t, a: 0.9 * amount, sec: end };
    this._muffleNow();
  }

  // 讓位：重擊的瞬間把別的東西壓低再放回來，不必加大音量就更有份量
  _dip(g, to, hold, back) {
    const p = g.gain, t = this.now;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(to, t, 0.008);
    p.setTargetAtTime(1, t + hold, back);
  }

  // amount 0..1：整體壓低多少；sec：恢復所需時間
  duck(amount, sec = 1) {
    if (!this.ctx) return;
    const t = this.now, v = 1 - clamp(amount, 0, 1) * 0.85;
    for (const g of [this._duck.gain, this._mduck.gain]) {
      g.cancelScheduledValues(t);
      g.setTargetAtTime(v, t + 0.06, 0.03);       // 留 60 ms 讓爆炸本身的衝擊先過去
      g.setTargetAtTime(1, t + 0.06 + sec * 0.35, sec * 0.3);
    }
  }

  setMuffle(v) {
    v = clamp(v, 0, 1);
    if (Math.abs(v - this._muffle) < 0.004) return;
    this._muffle = v;
    if (this.ctx) this._muffleNow();
  }

  _muffleNow() {
    const t = this.now, top = Math.min(22000, this.ctx.sampleRate * 0.49), hz = (m) => top * (420 / top) ** m, f = this._muf.frequency;
    f.cancelScheduledValues(t);
    const s = this._shock, left = s ? s.a * clamp(1 - (t - s.t) / s.sec, 0, 1) : 0;
    f.setTargetAtTime(hz(Math.max(this._muffle, left)), t, 0.03);
    if (left > this._muffle) f.setTargetAtTime(hz(this._muffle), t + 0.25, Math.max(0.1, (s.sec - (t - s.t)) / 3));
  }

  // 切到 combat／boss 時自動加一記重音；{ stinger: false } 可關
  music(name, fade = 2, { stinger = true } = {}) {
    const M = this._music;
    if (name === M.name) return;
    const from = M.name;
    M.name = name;
    if (!this.ctx || !this._man) return;
    M.h?.stop(fade);
    M.h = null;
    if (name && this._man.loops[`music_${name}`]) {
      if (stinger && from && (name === 'combat' || name === 'boss')) this.play(`st_${name}`);
      // 每次從不同段落進，連續幾場戰鬥才不會老是聽到同一個開頭
      const seg = name === 'combat' ? [0, 16, 48][M.turn++ % 3] : 0;
      M.h = this.loop(`music_${name}`, { fade: Math.max(0.05, fade), offset: seg });
      if (name === 'calm') setTimeout(() => this.prepare('music_combat', 'st_combat'), 1200);
    }
    this._trimLoops();
  }

  // ---------- 殘響脈衝 ----------
  // 裝置不一定是 48 kHz，而 ConvolverNode 只收同取樣率的脈衝
  _irFor(zone) {
    const sr = this.ctx.sampleRate;
    if (this._ir[zone]?.sampleRate !== sr) this._ir[zone] = this._impulse(zone, sr);
    return this._ir[zone];
  }

  _impulse(zone, sr = 48000) {
    const z = ZONES[zone], max = this.lite ? 1.3 : 3;
    const n = Math.floor(sr * Math.min(max, Math.max(...z.rt) * 1.05)), out = [new Float32Array(n), new Float32Array(n)];
    let seed = zone.length * 7919 + zone.charCodeAt(0);
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };

    // 早期反射：鏡像源法。每多反射一次就更悶一點，所以依反射次數分層再各自低通
    const layers = Array.from({ length: 7 }, () => [new Float32Array(n), new Float32Array(n)]);
    const tap = (ord, t, a, pan) => {
      const i = Math.round(t * sr), L = layers[Math.min(ord, 6)];
      if (i < n) { const w = (pan + 1) * Math.PI / 4; L[0][i] += a * Math.cos(w); L[1][i] += a * Math.sin(w); }
    };
    if (z.size) {
      const [w, h, l] = z.size, S = [w * 0.47, 1.5, l * 0.42], E = [w * 0.53, 1.65, l * 0.45], lim = z.early;
      for (let ix = -9; ix <= 9; ix++) for (let iy = -4; iy <= 4; iy++) for (let iz = -4; iz <= 4; iz++) {
        const ord = Math.abs(ix) + Math.abs(iy) + Math.abs(iz);
        if (!ord || ord > 10) continue;
        const im = (k, s, L) => (k % 2 ? L - s : s) + k * L;
        const dx = im(ix, S[0], w) - E[0], dy = im(iy, S[1], h) - E[1], dz = im(iz, S[2], l) - E[2], d = Math.hypot(dx, dy, dz);
        if (d / 343 < lim) tap(ord, d / 343 + rnd() * 0.0003, (z.refl ** ord / d) * (rnd() > 0 ? 1 : -1) * 1.6, clamp(dx / d, -1, 1) * 0.85);
      }
    } else {
      // 戶外：樹線與建築的零星回聲，越晚越散
      for (let k = 0; k < 46; k++) { const t = 0.05 + 0.62 * ((rnd() + 1) / 2) ** 1.4; tap(2 + Math.floor(t * 7), t, 0.5 * Math.exp(-t / 0.22) * rnd(), rnd() * 0.9); }
    }
    layers.forEach((L, o) => { for (const c of [0, 1]) { const y = onePole(L[c], 9500 / (1 + o * 0.8), sr); for (let i = 0; i < n; i++) out[c][i] += y[i]; } });

    // 晚期殘響：分頻噪音各自衰減，低頻拖得久
    const bands = [[125, 1], [500, 1], [2000, 0.8], [8000, 0.45]], rise = z.size ? z.early * 0.3 : 0.16;
    const late = [new Float32Array(n), new Float32Array(n)];
    for (const c of [0, 1]) bands.forEach(([f, a], b) => {
      let y = new Float32Array(n);
      for (let i = 0; i < n; i++) y[i] = rnd();
      y = bandpass(bandpass(y, f, 0.7, sr), f, 0.7, sr);
      let e = 0;
      for (let i = 0; i < n; i++) e += y[i] * y[i];
      const g = a / Math.sqrt(e / n), k = -6.908 / (z.rt[b] * sr);
      for (let i = 0; i < n; i++) late[c][i] += y[i] * g * Math.exp(k * i) * Math.min(1, i / (rise * sr)) ** 1.5;
    });
    const en = (A) => A.reduce((s, x) => s + x.reduce((q, v) => q + v * v, 0), 0) / 2;
    const ge = Math.sqrt(0.45 / en(out)), gl = Math.sqrt(0.55 / en(late));       // 總能量固定為 1，wet 才有可比的意義
    const buf = this._decoder(48000).createBuffer(2, n, sr);
    for (const c of [0, 1]) {
      const y = buf.getChannelData(c), fadeN = Math.floor(n * 0.12);
      for (let i = 0; i < n; i++) y[i] = (out[c][i] * ge + late[c][i] * gl) * Math.min(1, (n - i) / fadeN);
    }
    return buf;
  }

  // ---------- 查詢 ----------
  stats() {
    return { state: this.ctx?.state ?? 'none', rate: this.ctx?.sampleRate, voices: this.voices.length, hrtf: this.voices.filter((v) => v.hrtf).length,
      zone: this.zone, music: this._music.name, reduction: this._comp?.reduction ?? 0, latency: (this.ctx?.baseLatency ?? 0) + (this.ctx?.outputLatency ?? 0) };
  }
}

// 以離線 context 算繪時要允許在非 running 狀態排程
export function offlineEngine(base, context, opts = {}) {
  const e = new AudioEngine(base, { ...opts, context, lite: false });
  e._offline = true;
  return e;
}

const MAKEUP = 1.35;   // 壓限器自動補增益（dB），由 tools/audio/test.html 量測；改壓限參數就要重量

function place(p, [x, y, z]) {
  if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z);
}

// 檔案在循環前後各多存一段：把「循環開頭之前」淡入「循環結尾」，MP3 編碼雜訊的差異就聽不到接點
function seal(b, s, e) {
  const sr = b.sampleRate, S = Math.round(s * sr), E = Math.round(e * sr), k = Math.min(S, Math.round(0.05 * sr));
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < k; i++) { const w = i / k; d[E - k + i] = d[E - k + i] * (1 - w) + d[S - k + i] * w; }
  }
}

function onePole(x, f, sr) {
  const a = Math.exp(-2 * Math.PI * f / sr), y = new Float32Array(x.length);
  for (let i = 0, p = 0; i < x.length; i++) y[i] = p = x[i] * (1 - a) + p * a;
  return y;
}

function bandpass(x, f, q, sr) {
  const w = 2 * Math.PI * Math.min(f, sr * 0.45) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
  const y = new Float32Array(x.length);
  for (let i = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0; i < x.length; i++) {
    const v = b0 * (x[i] - x2) - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y[i] = y1 = v;
  }
  return y;
}
