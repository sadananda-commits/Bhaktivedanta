import { useState, useEffect } from 'react';

export async function tq(body) {
  try { return await (await fetch('/api/teacher-questions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(); }
  catch { return { error: 'Network error, please try again' }; }
}

export function ExamPlayer({ module, steps, studentId, onExit }) {
  const list = steps.filter(s => s['Option A']);
  const [i, setI] = useState(0), [ans, setAns] = useState({}), [msg, setMsg] = useState('Loading…'), [ready, setReady] = useState(false);
  const id = module['Module ID'];
  useEffect(() => { tq({ action: 'completed', studentId }).then(d => {
    if (d.error) return setMsg(d.error);
    if (d.items.some(x => x.moduleId === id)) return setMsg('✓ You have completed this topic. It is in Completed topics.');
    setReady(true); setMsg(''); }); }, [id, studentId]);
  const texts = (s, letters) => letters.map(l => s[`Option ${l}`]).join(' | ');
  async function submit() {
    if (!confirm(`Submit? ${list.length - Object.keys(ans).length} unanswered.`)) return;
    setReady(false); setMsg('Saving…');
    const items = list.map((s, n) => ({ question: s.Question, given: texts(s, ans[n] || []), explanation: s.Explanation || '',
      correct: texts(s, String(s['Correct Option'] || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean)) }));
    const d = await tq({ action: 'complete', studentId, moduleId: id, subject: module.SubjectEN || module.Subject, topic: module.Title, items });
    if (d.ok) setMsg('✓ Completed. Your answers have been saved.'); else { setMsg(d.error); setReady(true); }
  }
  const s = list[i], many = s && String(s['Correct Option']).includes(',');
  const pick = l => { const a = ans[i] || [], v = many ? (a.includes(l) ? a.filter(x => x !== l) : [...a, l]) : [l];
    const next = { ...ans, [i]: v }; if (!v.length) delete next[i]; setAns(next); };
  return <div className="lp-fullscreen">
    <div className="lp-fs-header"><button className="lp-fs-back" onClick={onExit} aria-label="Back"><i className="fa-solid fa-arrow-left" /></button><div className="lp-fs-title">{module.Title}</div></div>
    <div className="lp-bar-outer lp-fs-bar"><div className="lp-bar-fill" style={{ width: `${list.length ? (i + 1) / list.length * 100 : 0}%` }} /></div>
    <div className="lp-fs-body"><div className="lp-fs-inner">
      <p role="status">{msg}</p>
      {ready && s && <>
        <select className="lp-jump-select" value={i} onChange={e => setI(Number(e.target.value))}>{list.map((_, n) => <option key={n} value={n}>{ans[n] ? '●' : '○'} Question {n + 1} of {list.length}</option>)}</select>
        <div className="lp-fs-question">{s.Question}</div>
        <div className="lp-fs-opts">{['A', 'B', 'C', 'D'].filter(l => s[`Option ${l}`]).map(l => { const on = (ans[i] || []).includes(l);
          return <button key={l} className="lp-fs-opt" aria-pressed={on} style={on ? { borderColor: '#8b5cf6', background: 'rgba(139,92,246,.25)' } : undefined} onClick={() => pick(l)}><span className="lp-fs-letter">{l}</span><span className="lp-fs-opt-text">{s[`Option ${l}`]}</span></button>; })}</div>
        <p style={{ display: 'flex', gap: 10 }}><button className="btn-outline" disabled={!i} onClick={() => setI(i - 1)}>← Previous</button><button className="btn-outline" disabled={i === list.length - 1} onClick={() => setI(i + 1)}>Next →</button></p>
        <button className="lp-fs-submit" onClick={submit}>Submit paper</button></>}
    </div></div></div>;
}

export function CompletedTopics({ studentId, students, token }) {
  const [items, setItems] = useState(null), [open, setOpen] = useState(''), [msg, setMsg] = useState('Loading…');
  const teacher = !!students;
  useEffect(() => { tq({ action: 'completed', studentId, token, studentIds: students?.map(x => x.studentId) })
    .then(d => { if (d.error) setMsg(d.error); else { setItems(d.items); setMsg(''); } }); }, []);
  const name = id => students.find(x => String(x.studentId).toLowerCase() === id.toLowerCase())?.studentName || id;
  const cell = { border: '1px solid #2a3560', padding: 8, textAlign: 'left', verticalAlign: 'top' };
  return <div style={{ marginBottom: 18 }}><h3><i className="fa-solid fa-folder-open" /> Completed topics</h3><p role="status">{msg}</p>
    {items && !items.length && <p>Nothing completed yet.</p>}
    {items?.map(x => <div key={x.id}>
      <button className="btn-outline" style={{ width: '100%', textAlign: 'left', marginBottom: 6 }} disabled={!teacher} onClick={() => setOpen(open === x.id ? '' : x.id)}>{teacher && `${name(x.studentId)} · `}{x.subject} · {x.topic} · {x.date}</button>
      {teacher && open === x.id && <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead><tr>{['Question', 'Student’s answer', 'Correct answer', 'Explanation'].map(h => <th key={h} style={cell}>{h}</th>)}</tr></thead>
        <tbody>{x.rows.map((r, n) => <tr key={n}><td style={cell}>{r.question}</td><td style={{ ...cell, color: r.given === r.correct ? '#4ade80' : '#f87171' }}>{r.given || 'Not answered'}</td><td style={cell}>{r.correct}</td><td style={cell}>{r.explanation}</td></tr>)}</tbody></table></div>}
    </div>)}</div>;
}
