import crypto from 'crypto';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { TQ_SCRIPT_URL, TQ_SECRET } = process.env;
  const { token, ...body } = req.body || {};
  const [exp, sig] = String(token || '').split('.');
  const teacher = !!TQ_SECRET && Number(exp) > Date.now() && sig === crypto.createHmac('sha256', TQ_SECRET).update(`tq:${exp}`).digest('hex');
  if ((token || ['upload', 'assign', 'return', 'review', 'archive', 'retakereq', 'allocations', 'unassign', 'tqstats', 'deletetopic', 'done', 'historydelete', 'attempts'].includes(body.action)) && !teacher)
    return res.status(403).json({ error: 'Please log out and log in again' });
  try {
    const r = await fetch(TQ_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ ...body, teacher, secret: TQ_SECRET }) });
    res.status(200).json(await r.json());
  } catch { res.status(503).json({ error: 'Could not reach the sheet' }); }
}
