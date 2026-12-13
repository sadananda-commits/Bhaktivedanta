export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { TQ_SCRIPT_URL, TQ_SECRET, TQ_TEACHER_KEY } = process.env;
  const { teacherKey, ...body } = req.body || {};
  const teacher = !!TQ_TEACHER_KEY && teacherKey === TQ_TEACHER_KEY;
  if ((teacherKey || ['upload', 'assign', 'return'].includes(body.action)) && !teacher)
    return res.status(403).json({ error: 'Wrong teacher key' });
  try {
    const r = await fetch(TQ_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ ...body, teacher, secret: TQ_SECRET }) });
    res.status(200).json(await r.json());
  } catch { res.status(503).json({ error: 'Could not reach the sheet' }); }
}
