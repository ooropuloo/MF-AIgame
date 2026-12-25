/** 素材下載斷線會自己重試（手機換基地台、伺服器剛好重啟）。內容讀到一半斷掉也算，所以整包讀完才交出去。 */
const raw = window.fetch.bind(window), wait = ms => new Promise(r => setTimeout(r, ms));
window.fetch = async (u, o) => {
  if ((o?.method || u.method || 'GET') !== 'GET' || !/(^|\/)assets\//.test(u.url || String(u))) return raw(u, o);
  for (let i = 0; ; i++) {
    try { const r = await raw(u, o); if (r.ok) return new Response(await r.arrayBuffer(), { status: r.status, headers: r.headers }); if ((r.status < 500 && r.status !== 429) || i > 2) return r; } catch (e) { if (i > 2 || o?.signal?.aborted) throw e; }
    await wait(500 * 3 ** i);   // 0.5、1.5、4.5 秒
  }
};
