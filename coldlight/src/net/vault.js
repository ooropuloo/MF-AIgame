// 把玩家的金鑰加密後才存進瀏覽器。加密用的鑰匙由瀏覽器保管（IndexedDB），設成不能匯出，程式只能請瀏覽器代為加解密。
// 防的是有人直接翻瀏覽器的儲存內容；防不了在這個網頁裡跑的惡意程式，它一樣能請瀏覽器解密。
const DB = 'cold.vault', done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const b64 = u => btoa(String.fromCharCode(...u)), raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let mine;
/** 第一次用時產生一把。兩個分頁同時產生時，以先存進去的為準 */
const key = () => mine ??= (async () => {
  const o = indexedDB.open(DB, 1); o.onupgradeneeded = () => o.result.createObjectStore('k'); const db = await done(o), box = m => db.transaction('k', m).objectStore('k'); let k = await done(box('readonly').get(1));
  if (!k) { const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']), s = box('readwrite'); k = await done(s.get(1)); if (!k) { await done(s.put(fresh, 1)); k = fresh; } }
  return k;
})().catch(e => { mine = null; throw e; });

export const seal = async t => { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + '.' + b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(t)))); };
export const unseal = async s => { const [iv, x] = s.split('.').map(raw); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await key(), x)); };
