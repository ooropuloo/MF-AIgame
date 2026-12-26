// 遊戲網址上會動的路徑（/net、/here、/stats、/report）都轉給房間伺服器；其他是靜態檔，不會經過這裡。
// tools/pages.mjs 會把這一份原樣放進輸出夾，檔名 _worker.js。
export default { fetch: (q, env) => env.HALL.get(env.HALL.idFromName('hall')).fetch(q) };
