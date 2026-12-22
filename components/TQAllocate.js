import { useState, useEffect } from 'react';
import { tq } from './QuestionPapers';

const CSS = `.tqa{background:#161d3f;border:1px solid #2a3560;border-radius:14px;padding:18px;margin-bottom:18px;color:#f1f5f9;line-height:1.6}
.tqa h3{margin:0 0 10px;font-size:18px;font-weight:800}.tqa select,.tqa button{border-radius:9px;padding:10px 14px;font:inherit}
.tqa select{background:#0f1638;color:#fff;border:1px solid #475569}.tqa button{border:0;background:#6d28d9;color:#fff;font-weight:700;cursor:pointer;margin-left:8px}
.tqa table{width:100%;border-collapse:collapse;margin-top:12px;font-size:14px}.tqa th{color:#a5b4fc;font-size:12px;text-transform:uppercase;text-align:left;padding:8px}.tqa td{border-top:1px solid #2a3560;padding:8px}
.tqa .b{padding:3px 10px;border-radius:99px;font-size:12px;font-weight:700}.tqa .st{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}
.tqa .k{background:#1e2850;border-radius:12px;padding:12px}.tqa .k b{display:block;font-size:24px}.tqa .bar{height:8px;border-radius:9px;background:#2a3560;overflow:hidden}.tqa .bar i{display:block;height:100%;background:linear-gradient(90deg,#22c55e,#38bdf8)}`;
const COLOR = { Assigned: '#f59e0b', Submitted: '#38bdf8', Reviewed: '#22c55e', 'Retake requested': '#a78bfa' };

export function TQAllocate({ studentId, token }) {
  const [d, setD] = useState({ sets: [], items: [] }), [set, setSet] = useState(''), [msg, setMsg] = useState('');
  const load = () => tq({ action: 'allocations', studentIds: [studentId], token }).then(r => r.error ? setMsg(r.error) : setD(r));
  useEffect(() => { setMsg(''); load(); }, [studentId]);
  const act = async body => { setMsg('Saving…'); const r = await tq({ ...body, token }); setMsg(r.error || ''); if (!r.error) await load(); };
  return <div className="tqa"><style>{CSS}</style><h3>Teacher Questions: allocate to this student</h3>
    <select value={set} onChange={e => setSet(e.target.value)}><option value="">Choose a question set</option>{d.sets.map(x => <option key={x}>{x}</option>)}</select>
    <button disabled={!set} onClick={() => act({ action: 'assign', studentId, set })}>Allocate</button> <span role="status">{msg}</span>
    {d.items.length ? <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Question set</th><th>Status</th><th /></tr></thead><tbody>{d.items.map(x => <tr key={x.id}><td>{x.set}</td>
      <td><span className="b" style={{ background: COLOR[x.status] }}>{x.status}</span></td>
      <td><button onClick={() => confirm('Remove this allocation?') && act({ action: 'unassign', id: x.id })} style={{ background: '#b91c1c' }}>Remove</button></td></tr>)}</tbody></table></div> : <p>Nothing allocated yet.</p>}</div>;
}

const week = d => { const t = new Date(d); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return t.toISOString().slice(0, 10); };
const KEY = { overview: r => r.subj, subjects: r => `${r.subj} · ${r.topic}`, daily: r => r.date, weekly: r => week(r.date) };
const HEAD = { overview: 'Subject', subjects: 'Subject · Topic', daily: 'Day', weekly: 'Week starting' };

export function TQStats({ studentId, token, mode }) {
  const [rows, setRows] = useState(null);
  useEffect(() => { tq({ action: 'tqstats', studentIds: [studentId], token }).then(r => setRows(r.rows || [])); }, [studentId]);
  if (!rows) return null;
  const g = {}; rows.forEach(r => { const k = KEY[mode](r); g[k] = g[k] || { c: 0, w: 0 }; r.ok ? g[k].c++ : g[k].w++; });
  const list = Object.entries(g).sort((a, b) => mode === 'daily' || mode === 'weekly' ? b[0].localeCompare(a[0]) : (b[1].c + b[1].w) - (a[1].c + a[1].w)).slice(0, 14);
  const c = rows.filter(r => r.ok).length, pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  return <div className="tqa"><style>{CSS}</style><h3>Teacher Questions: reviewed results</h3>
    {mode === 'overview' && <div className="st"><div className="k"><b>{rows.length}</b>Reviewed answers</div><div className="k"><b style={{ color: '#4ade80' }}>{c}</b>Correct</div><div className="k"><b style={{ color: '#f87171' }}>{rows.length - c}</b>Incorrect</div><div className="k"><b>{pct(c, rows.length)}%</b>Score</div></div>}
    {list.length ? <div style={{ overflowX: 'auto' }}><table><thead><tr><th>{HEAD[mode]}</th><th>Correct</th><th>Incorrect</th><th style={{ minWidth: 120 }}>Score</th></tr></thead><tbody>{list.map(([k, v]) =>
      <tr key={k}><td>{k}</td><td style={{ color: '#4ade80' }}>{v.c}</td><td style={{ color: '#f87171' }}>{v.w}</td><td><div className="bar"><i style={{ width: `${pct(v.c, v.c + v.w)}%` }} /></div></td></tr>)}</tbody></table></div>
      : <p>No reviewed answers yet. Results appear after a teacher marks and returns a paper.</p>}</div>;
}
