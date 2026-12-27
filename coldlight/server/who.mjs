// 連線從哪裡來。對外網址走 Cloudflare 隧道，隧道程式就在這台，所以本機來的連線要看它帶的標頭才知道真正的來源。
const near = a => /^(::1$|::ffff:127\.|127\.)/.test(a || '');
export const who = q => (near(q.socket.remoteAddress) && q.headers['cf-connecting-ip']) || q.socket.remoteAddress || '';
/** 真的是這台自己連的（測試程式），不是從隧道進來的 */
export const local = q => near(q.socket.remoteAddress) && !q.headers['cf-connecting-ip'] && !q.headers['x-forwarded-for'];
