import { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
const norm = s => String(s || '').trim().toLowerCase().split('|').map(x => x.trim()).sort().join('|');
const auto = (q, a) => q.type === 'match' ? q.key.split('|').every((p, i) => (a || [])[i] === p.split('=')[1])
  : q.type !== 'descriptive' && norm(a) === norm(q.key);

const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const BLANK = { Set: '', Type: 'mcq', Question: '', Options: '', Answer: '' };

export default function TeacherQuestions({ studentId = '', isTeacher = false, students = [], token = '' }) {
  const [who, setWho] = useState({ studentId, token });
  const [nq, setNq] = useState(BLANK), [sid, setSid] = useState(studentId);
  const [data, setData] = useState(null), [t, setT] = useState(null), [i, setI] = useState(0);
  const [ans, setAns] = useState({}), [rev, setRev] = useState({}), [set_, setSet] = useState('');
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const teacher = isTeacher;
  async function api(body) {
    setBusy(true); setMsg('');
    try {
      const d = await (await fetch('/api/teacher-questions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...who, ...body }) })).json();
      if (d.error) { setMsg(d.error); return null; }
      return d;
    } catch { setMsg('Network error, please try again'); return null; } finally { setBusy(false); }
  }
  const load = async () => { const d = await api({ action: 'list' }); if (d) { setData(d); setT(null); } };
  useEffect(() => { load(); }, []);
  const act = async body => { if (await api(body)) await load(); };
  const open = x => { setT(x); setI(0); setAns(x.answers);
    setRev(x.status === 'submitted' ? Object.fromEntries(x.questions.map(q => [q.id, { correct: auto(q, x.answers[q.id]), struck: [], comment: '' }])) : x.review); };
  async function upload(e) {
    const f = e.target.files[0]; if (!f) return;
    const wb = XLSX.read(await f.arrayBuffer());
    const rows = XLSX.utils.sheet_to_json(wb.Sheets.Questions || wb.Sheets[wb.SheetNames[0]], { defval: '' }).filter(r => r.Question);
    if (await api({ action: 'upload', rows })) { await load(); setMsg(`${rows.length} questions uploaded`); }
    e.target.value = '';
  }
  function input(q) {
    const a = ans[q.id] || '', set = v => setAns({ ...ans, [q.id]: v });
    const opts = list => <div className="lp-fs-opts">{list.map((o, n) => <button key={o} className="lp-fs-opt" aria-pressed={a === o} style={a === o ? { borderColor: '#8b5cf6', background: 'rgba(139,92,246,.15)' } : undefined} onClick={() => set(o)}><span className="lp-fs-letter">{String.fromCharCode(65 + n)}</span><span className="lp-fs-opt-text">{o}</span></button>)}</div>;
    if (q.type !== 'match' && q.type !== 'descriptive' && q.options.length) return opts(q.options);
    if (q.type === 'match') return q.options.map((l, n) => <p key={l}>{l} <select value={a[n] || ''} onChange={e => { const v = [...(a || [])]; v[n] = e.target.value; set(v); }}><option value="">Choose</option>{q.choices.map(c => <option key={c}>{c}</option>)}</select></p>);
    return <textarea rows={q.type === 'fill' ? 1 : 8} style={{ width: '100%' }} value={a} onChange={e => set(e.target.value)} />;
  }
  function sheet(q, n) {
    const r = rev[q.id] || { struck: [] }, edit = teacher && t.status === 'submitted';
    const up = v => setRev({ ...rev, [q.id]: { ...r, ...v } });
    const words = String([].concat(t.answers[q.id] || 'Not answered').join(', ')).split(/(\s+)/);
    const toggle = ids => up({ struck: ids.every(x => r.struck.includes(x)) ? r.struck.filter(x => !ids.includes(x)) : [...new Set([...r.struck, ...ids])] });
    const line = w => { let a = w, b = w; while (a > 0 && !words[a - 1].includes('\n')) a--; while (b < words.length - 1 && !words[b + 1].includes('\n')) b++; return words.map((_, x) => x).slice(a, b + 1); };
    return <section key={q.id}><h3>{n + 1}. {q.text}</h3>
      <p style={{ whiteSpace: 'pre-wrap' }}>{words.map((w, x) => <span key={x} onClick={e => edit && toggle(e.shiftKey ? line(x) : [x])} style={{ textDecoration: r.struck.includes(x) ? 'line-through red' : 'none', cursor: edit ? 'pointer' : 'auto' }}>{w}</span>)}</p>
      {q.key && <p>Answer key: {q.key}</p>}
      {edit ? <><label><input type="checkbox" checked={!!r.correct} onChange={e => up({ correct: e.target.checked })} /> Correct</label>
        <textarea placeholder="Correct answer or comment" style={{ width: '100%' }} value={r.comment || ''} onChange={e => up({ comment: e.target.value })} /></>
        : <p><b>{r.correct ? '✓ Correct' : '✗ Incorrect'}</b> {r.comment}</p>}</section>;
  }
  const q = t && t.questions[i];
  if (!teacher && t && t.status === 'assigned') return <div className="lp-fullscreen tq">
    <div className="lp-fs-header"><button className="lp-fs-back" onClick={() => setT(null)} aria-label="Back"><i className="fa-solid fa-arrow-left" /></button><div className="lp-fs-title">{t.set}</div></div>
    <div className="lp-bar-outer lp-fs-bar"><div className="lp-bar-fill" style={{ width: `${(i + 1) / t.questions.length * 100}%` }} /></div>
    <div className="lp-fs-body"><div className="lp-fs-inner">
      <select className="lp-jump-select" value={i} onChange={e => setI(Number(e.target.value))}>{t.questions.map((x, n) => <option key={x.id} value={n}>{ans[x.id] ? '●' : '○'} Question {n + 1} of {t.questions.length}</option>)}</select>
      <div className="lp-fs-question">{q.text}</div>{input(q)}<p role="status">{msg}</p>
      <p><button disabled={!i} onClick={() => setI(i - 1)}>← Previous</button> <button disabled={i === t.questions.length - 1} onClick={() => setI(i + 1)}>Next →</button></p>
      <button className="lp-fs-submit" disabled={busy} onClick={() => confirm(`Submit? ${t.questions.filter(x => !ans[x.id]).length} unanswered.`) && act({ action: 'submit', id: t.id, answers: ans })}>Submit test</button>
    </div></div><style>{CSS}</style></div>;
  const mine = data ? data.tests.filter(x => same(x.studentId, sid)) : [];
  return <div className="tq"><style>{CSS}</style>
    <h2><i className="fa-solid fa-school" /> Teacher Questions</h2><p role="status">{busy ? 'Loading…' : msg}</p>
    {!data ? <button onClick={load} disabled={busy}>Reload</button>
    : !t ? <>
      {teacher && <>
        <p><select value={sid} onChange={e => setSid(e.target.value)}><option value="">Student</option>{students.map(x => <option key={x.studentId} value={x.studentId}>{x.studentName}</option>)}</select>{' '}<select value={set_} onChange={e => setSet(e.target.value)}><option value="">Question set</option>{data.sets.map(x => <option key={x}>{x}</option>)}</select>{' '}
          <button disabled={busy || !set_ || !sid} onClick={() => act({ action: 'assign', studentId: sid, set: set_ })}>Assign</button></p>
        <details><summary>Add questions</summary>
          <p>Upload workbook: <input type="file" accept=".xlsx" onChange={upload} disabled={busy} /></p>
          <input placeholder="Set name" value={nq.Set} onChange={e => setNq({ ...nq, Set: e.target.value })} />{' '}
          <select value={nq.Type} onChange={e => setNq({ ...nq, Type: e.target.value })}>{['mcq', 'match', 'fill', 'descriptive'].map(x => <option key={x}>{x}</option>)}</select>
          {['Question', 'Options', 'Answer'].map(f => <input key={f} style={{ width: '100%', marginTop: 8 }} placeholder={f === 'Options' ? 'Options: a|b|c (match: left=right|left=right)' : f} value={nq[f]} onChange={e => setNq({ ...nq, [f]: e.target.value })} />)}
          <p><button disabled={busy || !nq.Set || !nq.Question} onClick={async () => { if (await api({ action: 'upload', rows: [nq] })) { setNq({ ...BLANK, Set: nq.Set }); await load(); setMsg('Question added'); } }}>Add question</button></p>
        </details></>}
      {!mine.length && <p>No teacher questions assigned yet.</p>}
      {mine.map(x => <div key={x.id} className="asgn-item asgn-item-v2"><div className="asgn-dot" style={{ background: '#a78bfa' }} />
        <div className="asgn-body" style={{ flex: 1, display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <div><div className="asgn-title">{x.set}</div><div className="asgn-meta">Teacher Questions · {x.questions.length} questions</div></div>
          <div style={{ textAlign: 'right' }}><span className="asgn-badge pending">{{ assigned: 'Task assigned', submitted: 'Submitted', returned: '✓ Reviewed' }[x.status]}</span><br />
            <button onClick={() => open(x)}><i className="fa-solid fa-play" /> {teacher ? 'Open' : x.status === 'assigned' ? 'Start Quiz' : 'View'}</button></div></div></div>)}
      <button onClick={load}>Refresh</button></>
    : <>
      <button onClick={() => setT(null)}>Back to list</button>
      {t.status === 'assigned' ? <p>Not submitted yet.</p>
      : t.status === 'submitted' && !teacher ? <p>Submitted. Waiting for your teacher.</p>
      : <>{t.questions.map(sheet)}
        {teacher ? t.status === 'submitted' && <><p>Click a word to strike it; Shift+click strikes the line.</p><button disabled={busy} onClick={() => act({ action: 'return', id: t.id, review: rev })}>Return to student</button></>
          : <><button onClick={() => act({ action: 'retake', id: t.id })}>Retake all</button>{' '}
            {t.questions.some(x => !(rev[x.id] || {}).correct) && <button onClick={() => act({ action: 'retake', id: t.id, wrongOnly: true })}>Retake incorrect</button>}</>}</>}
    </>}
  </div>;
}

const CSS = `.tq{background:var(--surf,#161d3f);border:1px solid var(--border,#2a3560);border-radius:16px;padding:22px;margin-bottom:18px;color:var(--text,#e2e8f0);font-size:14px;line-height:1.5}
.tq h2{font-size:17px;margin:0}.tq h3{font-size:15px}.tq section{border-top:1px solid var(--border,#2a3560);padding:8px 0}
.tq input:not([type=radio]):not([type=checkbox]),.tq select,.tq textarea{background:var(--surf2,#1e2850);color:inherit;border:1px solid var(--border,#2a3560);border-radius:10px;padding:10px 12px;font:inherit;max-width:100%}
.tq input[type=radio],.tq input[type=checkbox]{accent-color:#8b5cf6;margin-right:8px}
.tq button:not([class^=lp-]){background:linear-gradient(135deg,#8b5cf6,#6d28d9);color:#fff;border:0;border-radius:10px;padding:10px 18px;font:600 13px inherit;cursor:pointer;margin:2px}
.tq button:not([class^=lp-]):disabled{opacity:.4;cursor:default}.tq summary{cursor:pointer;font-weight:600}
.tq button.row{display:flex;justify-content:space-between;width:100%;background:var(--surf2,#1e2850);color:inherit}.tq input:focus{outline:1px solid #8b5cf6}
.tq.lp-fullscreen{border:0;border-radius:0;padding:0;margin:0;background:var(--navy,#0a0f2c)}.tq .lp-fs-submit{width:100%}
.tq em{color:#8b5cf6;text-transform:capitalize;font-style:normal}`;
