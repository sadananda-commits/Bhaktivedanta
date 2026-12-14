import { useState } from 'react';
import * as XLSX from 'xlsx';

export default function QuestionUpload() {
  const [token, setToken] = useState(''), [rows, setRows] = useState([]), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const post = async (url, body) => (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  async function run(fn) { setBusy(true); setMsg(''); try { await fn(); } catch { setMsg('Something went wrong, please try again'); } setBusy(false); }
  const login = e => { e.preventDefault(); const f = new FormData(e.target); run(async () => {
    const d = await post('/api/parent/auth', { username: f.get('u'), password: f.get('p') });
    if (d.tqToken) setToken(d.tqToken); else setMsg(d.message || 'Login failed'); }); };
  const pick = e => { const file = e.target.files[0]; if (file) run(async () => {
    const wb = XLSX.read(await file.arrayBuffer());
    setRows(XLSX.utils.sheet_to_json(wb.Sheets.Questions || wb.Sheets[wb.SheetNames[0]], { defval: '' }).filter(r => r.Question).map((r, n) => {
      const type = String(r.Type).trim().toLowerCase();
      const pairs = [1, 2, 3, 4, 5, 6].filter(k => r[`Left ${k}`]).map(k => `${r[`Left ${k}`]}=${r[`Right ${k}`]}`);
      const opts = ['A', 'B', 'C', 'D'].map(k => String(r[`Option ${k}`] ?? '').trim()).filter(Boolean);
      const answer = String(r.Answer).trim();
      const bad = !['mcq', 'match', 'fill', 'descriptive'].includes(type) ? 'choose a Type' : type === 'match' && pairs.length < 2 ? 'needs 2 or more Left/Right pairs'
        : type === 'mcq' && !opts.includes(answer) ? 'Answer must equal one option' : type === 'fill' && (!answer || (opts.length && !opts.includes(answer))) ? 'Answer missing or not in options' : '';
      return { ...r, Type: type, Options: type === 'match' ? pairs.join('|') : type === 'descriptive' ? '' : opts.join('|'), bad: bad && `Question ${n + 1}: ${bad}` };
    })); }); };
  const upload = () => run(async () => {
    const d = await post('/api/teacher-questions', { action: 'upload', rows, token });
    if (d.ok) { setMsg(`✓ ${d.count} questions saved`); setRows([]); } else setMsg(d.error || 'Upload failed'); });
  const groups = rows.reduce((g, r) => { const k = `${r.Class} › ${r.Subject} › ${r.Chapter}`; g[k] = (g[k] || 0) + 1; return g; }, {});
  return <main><style>{`body{background:#0a0f2c;color:#e2e8f0;font-family:sans-serif}main{max-width:520px;margin:40px auto;padding:24px;background:#161d3f;border-radius:16px}
input{display:block;width:100%;box-sizing:border-box;margin:10px 0;padding:12px;background:#1e2850;color:inherit;border:1px solid #2a3560;border-radius:10px}
button{width:100%;padding:14px;border:0;border-radius:10px;background:#8b5cf6;color:#fff;font-weight:700}`}</style>
    <h2>Upload Teacher Questions</h2>
    {!token ? <form onSubmit={login}><input name="u" placeholder="Teacher username" required /><input name="p" type="password" placeholder="Password" required /><button disabled={busy}>Log in</button></form>
      : <><p>1. Choose your filled template</p><input type="file" accept=".xlsx" onChange={pick} disabled={busy} />
        <p>2. Check the list</p><ul>{Object.entries(groups).map(([k, n]) => <li key={k}>{k}: {n}</li>)}</ul>
        {rows.filter(r => r.bad).map(r => <p key={r.bad} style={{ color: '#f87171' }}>{r.bad}</p>)}<p>3. Upload</p><button onClick={upload} disabled={busy || !rows.length || rows.some(r => r.bad)}>Upload {rows.length || ''} questions</button></>}
    <p role="status">{busy ? 'Working…' : msg}</p>
  </main>;
}
