const J = (d, status = 200) => Response.json(d, {status, headers: {'cache-control': 'no-store'}});
const clean = (v, n) => String(v || '').trim().slice(0, n);
let ready;
const setup = db => ready ||= db.batch([
  'CREATE TABLE IF NOT EXISTS trees (id TEXT PRIMARY KEY, name TEXT, key TEXT, unlock INTEGER)',
  'CREATE TABLE IF NOT EXISTS letters (id TEXT PRIMARY KEY, tree TEXT, name TEXT, body TEXT, color TEXT, key TEXT, created INTEGER)',
  'CREATE INDEX IF NOT EXISTS by_tree ON letters (tree)'
].map(q => db.prepare(q)));

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(req);
    await setup(env.DB);
    const q = (sql, ...v) => env.DB.prepare(sql).bind(...v);
    const [kind, id, sub] = path.slice(5).split('/');
    const key = req.headers.get('x-key') || '', method = req.method;
    const input = method === 'POST' || method === 'PUT' ? await req.json().catch(() => ({})) : {};
    const name = clean(input.name, 20) || 'مجهول', body = clean(input.body, 200);
    const color = /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : '#c25563';

    if (kind === 'trees' && !id && method === 'POST') {
      const unlock = Number(input.unlock); // 12 بليل بتوقيت صاحب الشجرة
      if (!(unlock >= Date.UTC(2026, 11, 31, 10) && unlock <= Date.UTC(2027, 0, 1, 12))) return J({error: 'وقت غلط'}, 400);
      const tid = crypto.randomUUID().replaceAll('-', '').slice(0, 10), k = crypto.randomUUID();
      await q('INSERT INTO trees VALUES (?,?,?,?)', tid, clean(input.name, 30) || 'شجرتي', k, unlock).run();
      return J({id: tid, key: k});
    }
    if (kind === 'trees' && id) {
      const tree = await q('SELECT * FROM trees WHERE id=?', id).first();
      if (!tree) return J({error: 'الشجرة دي مش موجودة'}, 404);
      if (!sub && method === 'GET') {
        const owner = key === tree.key;
        // الكلام مابيخرجش من السيرفر غير لصاحب الشجرة وبعد الساعة 12
