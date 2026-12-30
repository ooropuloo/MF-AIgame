// 人數統計：誰在線上放記憶體，來過的人放資料庫。只認隨機編號，不記名字；來源位址只用來擋灌水，放在記憶體、每小時清掉。
// 時間一律由外面傳進來，測試才能快轉（tools/test/crowd.mjs）。sql 的介面照 Durable Object 的 storage.sql。
const LIVE = 75e3, SAVE = 15e4, FLOOD = 300;   // 多久沒報到算離開；在線時多久存一次；同一個來源一小時最多算幾台新的
/** 台灣日期 */
export const day = t => new Date(t + 288e5).toISOString().slice(0, 10);

export class Crowd {
  constructor(sql) {
    this.sql = sql; this.on = new Map(); this.sum = null; this.born = new Map();
    // who 每台裝置一列；visit 哪一天來過、玩了幾秒；daily 每天的總數。總數都是逐筆加上去的，看統計時不用把整張表掃一遍（免費額度有算讀取列數）
    this.sql.exec(`CREATE TABLE IF NOT EXISTS who (id TEXT PRIMARY KEY, first INTEGER, last INTEGER, sec INTEGER, kind TEXT, far INTEGER, mp INTEGER) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS visit (d TEXT, id TEXT, sec INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (d, id)) WITHOUT ROWID; CREATE TABLE IF NOT EXISTS daily (d TEXT PRIMARY KEY, n INTEGER, fresh INTEGER, sec INTEGER, peak INTEGER) WITHOUT ROWID;`);
  }
  rows(s, ...a) { return this.sql.exec(s, ...a).toArray(); }
  /** 累計：醒來後第一次用到才從資料庫算，之後跟著報到更新 */
  get all() { if (!this.sum) { const s = this.rows("SELECT COUNT(*) n, SUM(kind = 'm') m, SUM(sec) sec, SUM(mp) mp, MIN(first) since FROM who")[0]; this.sum = { n: s.n, m: s.m || 0, sec: s.sec || 0, mp: s.mp || 0, since: s.since, far: Array(8).fill(0) }; for (const r of this.rows('SELECT far f, COUNT(*) n FROM who GROUP BY far')) this.sum.far[r.f] = r.n; } return this.sum; }

  /** 報到。i 隨機編號、k 手機 m 或電腦 p、f 玩到哪（0 剛打開、1 選單、2～6 第一到第五章、7 全破。第五章上線前的 6 是「四章全破」，正好等於走到第五章）、m 正在多人、x 要離開 */
  here(q, ip, now) {
    if (!/^[\w-]{16,40}$/.test(q?.i)) return false; const i = q.i, k = q.k === 'm' ? 'm' : 'p', f = Math.min(7, Math.max(0, q.f | 0)), mp = q.m ? 1 : 0, d = day(now), A = this.all; this.sweep(now);
    let o = this.on.get(i); if (!o) {
      let w = this.rows('SELECT first, far, mp FROM who WHERE id = ?', i)[0]; if (!w) { if (q.x || this.flood(ip, now)) return true; w = { first: now, far: f, mp }; this.sql.exec('INSERT INTO who (id, first, last, sec, kind, far, mp) VALUES (?, ?, ?, 0, ?, ?, ?)', i, now, now, k, f, mp); A.n++; A.m += k === 'm'; A.mp += mp; A.far[f]++; A.since ??= now; }
      this.on.set(i, o = { ...w, at: now, put: now, sec: 0, d: '' });
    }
    o.sec += Math.min(LIVE, now - o.at) / 1000; o.at = now; o.k = k; o.f = f; o.m = mp;
    if (o.d !== d) { if (o.d) this.keep(i, o, now); o.d = d; if (!this.rows('SELECT 1 FROM visit WHERE d = ? AND id = ?', d, i).length) { this.sql.exec('INSERT INTO visit (d, id) VALUES (?, ?)', d, i); this.sql.exec('INSERT INTO daily (d, n, fresh, sec, peak) VALUES (?, 1, ?, 0, 0) ON CONFLICT (d) DO UPDATE SET n = n + 1, fresh = fresh + excluded.fresh', d, day(o.first) === d ? 1 : 0); } }
    if (f > o.far || mp > o.mp) { if (f > o.far) { A.far[o.far]--; A.far[f]++; o.far = f; } if (mp > o.mp) { A.mp++; o.mp = 1; } this.keep(i, o, now); } else if (q.x || now - o.put > SAVE) this.keep(i, o, now); if (q.x) this.on.delete(i);
    if (this.top?.d !== d) this.top = { d, n: this.rows('SELECT peak FROM daily WHERE d = ?', d)[0]?.peak || 0 }; if (this.on.size > this.top.n) { this.top.n = this.on.size; this.sql.exec('UPDATE daily SET peak = ? WHERE d = ?', this.top.n, d); } return true;
  }
  keep(i, o, now) { const s = Math.round(o.sec); o.sec -= s; o.put = now; this.all.sec += s; this.sql.exec('UPDATE who SET last = ?, sec = sec + ?, far = ?, mp = ? WHERE id = ?', o.at, s, o.far, o.mp, i); if (s) { this.sql.exec('UPDATE visit SET sec = sec + ? WHERE d = ? AND id = ?', s, o.d, i); this.sql.exec('UPDATE daily SET sec = sec + ? WHERE d = ?', s, o.d); } }
  /** 太久沒報到的（手機鎖屏、App 被關掉）存起來、算離開 */
  sweep(now) { for (const [i, o] of this.on) if (now - o.at > LIVE) { this.keep(i, o, now); this.on.delete(i); } }
  flood(ip, now) { const h = Math.floor(now / 36e5); if (this.hour !== h) { this.hour = h; this.born.clear(); } const c = (this.born.get(ip) || 0) + 1; this.born.set(ip, c); return c > FLOOD; }

  /** 這台不要算（站長自己的裝置）：整台拿掉，來過的每一天都扣回去 */
  drop(i) { this.on.delete(i); const w = this.rows('SELECT first FROM who WHERE id = ?', i)[0]; if (!w) return; for (const v of this.rows('SELECT d, sec FROM visit WHERE id = ?', i)) this.sql.exec('UPDATE daily SET n = n - 1, fresh = fresh - ?, sec = sec - ? WHERE d = ?', day(w.first) === v.d ? 1 : 0, v.sec, v.d); this.sql.exec('DELETE FROM visit WHERE id = ?', i); this.sql.exec('DELETE FROM who WHERE id = ?', i); this.sum = null; }

  /** 統計頁要的數字 */
  look(now) {
    this.sweep(now); const L = [...this.on.values()], A = this.all;
    return { on: { n: L.length, m: L.filter(o => o.k === 'm').length, at: A.far.map((_, i) => L.filter(o => !o.m && o.f === i).length), mp: L.filter(o => o.m).length }, all: { n: A.n, m: A.m, sec: A.sec, mp: A.mp, since: A.since }, far: A.far.map((n, f) => ({ f, n })).filter(r => r.n), days: this.rows('SELECT d, n, fresh, sec, peak FROM daily WHERE d > ? ORDER BY d', day(now - 14 * 864e5)) };
  }
}
