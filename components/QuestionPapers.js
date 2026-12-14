import { useState, useEffect } from 'react';

export async function tq(body) {
  try { return await (await fetch('/api/teacher-questions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(); }
  catch { return { error: 'Network error, please try again' }; }
}

const L = ['A', 'B', 'C', 'D'];
const pairText = (left, right) => left.map((l, i) => `${l} → ${right[i] || '—'}`).join('; ');

function fromStep(s, n) {
  const base = { qid: String(n), text: s.Question, explanation: s.Explanation || '' };
  if (String(s['Question Type']).trim().toLowerCase() === 'matchthefollowing') {
    const p = [...Array(10)].map((_, i) => [s[`Left ${i + 1}`], s[`Right ${i + 1}`]]).filter(x => x[0]);
    return { ...base, type: 'match', options: p.map(x => x[0]), choices: p.map(x => x[1]).sort(), correct: pairText(p.map(x => x[0]), p.map(x => x[1])) };
  }
  const o = L.filter(l => s[`Option ${l}`]), right = String(s['Correct Option'] || '').toUpperCase().split(',').map(x => x.trim());
  return { ...base, type: 'mcq', many: right.length > 1, options: o.map(l => s[`Option ${l}`]), correct: o.filter(l => right.includes(l)).map(l => s[`Option ${l}`]).join(' | ') };
}

export function ExamPlayer({ module, steps, paper, studentId, onExit }) {
  const list = paper ? paper.questions : steps.map(fromStep).filter(q => q.options.length);
  const id = paper ? `TQ:${paper.set}` : module['Module ID'], title = paper ? paper.set : module.Title;
  const [i, setI] = useState(0), [ans, setAns] = useState({}), [msg, setMsg] = useState('Loading…'), [ready, setReady] = useState(false), [done, setDone] = useState(false);
  const load = () => { setDone(false); setMsg('Loading…'); tq({ action: 'completed', studentId }).then(d => {
    if (d.error) return setMsg(d.error);
    const old = d.items.find(x => x.moduleId === id), a = {};
    old?.rows.forEach(r => { const n = list.findIndex(q => q.text === r.question); if (n >= 0 && r.raw) a[n] = JSON.parse(r.raw); });
    setAns(a); setReady(true); setMsg(old ? 'Your last answers are filled in. Change any and submit again.' : ''); }); };
  useEffect(load, [id, studentId]);
  const filled = v => Array.isArray(v) ? v.some(Boolean) : !!String(v || '').trim();
  const count = list.filter((_, n) => filled(ans[n])).length;
  const show = (q, v) => q.type === 'match' ? pairText(q.options, v || []) : [].concat(v || []).join(' | ');
  async function submit() {
    if (!confirm(`⚠️ WARNING\n\nYou have answered ${count} of ${list.length} questions.\n${list.length - count} are NOT fully answered.\n\nDo you really want to submit?`)) return;
    setReady(false); setMsg('Saving…');
    const items = list.map((q, n) => ({ qid: q.qid, question: q.text, given: filled(ans[n]) ? show(q, ans[n]) : '', raw: JSON.stringify(ans[n] || ''), correct: q.correct || '', explanation: q.explanation || '' }));
    const d = await tq({ action: 'complete', studentId, moduleId: id, subject: paper ? paper.subject : module.SubjectEN || module.Subject, topic: title, items });
    if (d.ok) { setDone(true); setMsg('✓ Submitted. Your answers have been saved.'); } else { setMsg(d.error); setReady(true); }
  }
  const q = list[i], v = ans[i], set = x => setAns({ ...ans, [i]: x });
  const nav = { fontWeight: 800, fontSize: 17, padding: '14px 28px', borderRadius: 12, border: '2px solid #8b5cf6', background: '#2a2160', color: '#fff', cursor: 'pointer' };
  const box = { width: '100%', boxSizing: 'border-box', padding: 14, borderRadius: 10, border: '1px solid #2a3560', background: '#1e2850', color: '#e2e8f0', font: 'inherit' };
  function input() {
    if (q.type === 'match') return q.options.map((l, n) => <p key={l}><b>{l}</b><select style={box} value={v?.[n] || ''} onChange={e => { const x = [...(v || [])]; x[n] = e.target.value; set(x); }}><option value="">Choose a match</option>{q.choices.map(c => <option key={c}>{c}</option>)}</select></p>);
    if (q.type !== 'descriptive' && q.options.length) return <div className="lp-fs-opts">{q.options.map((o, n) => { const a = [].concat(v || []), on = a.includes(o);
      return <button key={o} className="lp-fs-opt" aria-pressed={on} style={on ? { borderColor: '#8b5cf6', background: 'rgba(139,92,246,.25)' } : undefined} onClick={() => set(q.many ? (on ? a.filter(x => x !== o) : [...a, o]) : o)}><span className="lp-fs-letter">{L[n]}</span><span className="lp-fs-opt-text">{o}</span></button>; })}</div>;
    return <textarea style={box} rows={q.type === 'fill' ? 1 : 8} placeholder="Type your answer here" value={v || ''} onChange={e => set(e.target.value)} />;
  }
  return <div className="lp-fullscreen">
    <div className="lp-fs-header"><button className="lp-fs-back" onClick={onExit} aria-label="Back"><i className="fa-solid fa-arrow-left" /></button><div className="lp-fs-title">{title}</div></div>
    <div className="lp-bar-outer lp-fs-bar"><div className="lp-bar-fill" style={{ width: `${list.length ? (i + 1) / list.length * 100 : 0}%` }} /></div>
    <div className="lp-fs-body"><div className="lp-fs-inner" style={{ paddingBottom: 100 }}>
      <p role="status">{msg}</p>
      {done && <button style={nav} onClick={() => { setI(0); load(); }}>Retake / change answers</button>}
      {ready && !done && q && <>
        <select className="lp-jump-select" value={i} onChange={e => setI(Number(e.target.value))}>{list.map((_, n) => <option key={n} value={n}>{filled(ans[n]) ? '●' : '○'} Question {n + 1} of {list.length}</option>)}</select>
        {q.definition && <div className="lp-fs-teach"><i className="fa-solid fa-lightbulb lp-fs-teach-icon" /><p>{q.definition}</p></div>}
        <div className="lp-fs-question">{q.text}</div>{input()}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 20, marginTop: 24 }}>
          <button style={{ ...nav, opacity: i ? 1 : .4 }} disabled={!i} onClick={() => setI(i - 1)}>← Previous</button>
          <button style={{ ...nav, opacity: i < list.length - 1 ? 1 : .4 }} disabled={i === list.length - 1} onClick={() => setI(i + 1)}>Next →</button></div>
        <button onClick={submit} style={{ ...nav, position: 'fixed', right: 24, bottom: 'calc(24px + env(safe-area-inset-bottom, 0px))', zIndex: 20, background: '#dc2626', borderColor: '#f87171' }}>Submit Paper</button></>}
    </div></div></div>;
}

export function TeacherPapers({ studentId }) {
  const [papers, setPapers] = useState(null), [open, setOpen] = useState(null), [msg, setMsg] = useState('Loading papers…');
  useEffect(() => { tq({ action: 'papers', studentId }).then(d => { if (d.error) setMsg(d.error); else { setPapers(d.papers); setMsg(d.papers.length ? '' : 'No teacher papers yet.'); } }); }, []);
  if (open) return <ExamPlayer paper={open} studentId={studentId} onExit={() => setOpen(null)} />;
  return <div style={{ marginBottom: 18 }}><h3><i className="fa-solid fa-file-lines" /> Teacher papers</h3><p>{msg}</p>
    {papers?.map(p => <button key={p.set} className="btn-outline" style={{ width: '100%', textAlign: 'left', marginBottom: 6 }} onClick={() => setOpen(p)}>{p.set} · {p.questions.length} questions · Start</button>)}</div>;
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
