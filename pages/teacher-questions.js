import { useState } from 'react';
import * as XLSX from 'xlsx';
const norm = s => String(s || '').trim().toLowerCase().split('|').map(x => x.trim()).sort().join('|');
const auto = (q, a) => q.type === 'match' ? q.key.split('|').every((p, i) => (a || [])[i] === p.split('=')[1])
  : q.type !== 'descriptive' && norm(a) === norm(q.key);

export default function TeacherQuestions() {
  const [who, setWho] = useState({ studentId: '', teacherKey: '' });
  const [data, setData] = useState(null), [t, setT] = useState(null), [i, setI] = useState(0);
  const [ans, setAns] = useState({}), [rev, setRev] = useState({}), [to, setTo] = useState({ studentId: '', set: '' });
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const teacher = !!who.teacherKey;
  async function api(body) {
    setBusy(true); setMsg('');
    try {
      const d = await (await fetch('/api/teacher-questions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...who, ...body }) })).json();
      if (d.error) { setMsg(d.error); return null; }
      return d;
    } catch { setMsg('Network error, please try again'); return null; } finally { setBusy(false); }
  }
  const load = async () => { const d = await api({ action: 'list' }); if (d) { setData(d); setT(null); } };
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
    if (q.type === 'mcq') return q.options.map(o => <label key={o} style={{ display: 'block' }}><input type="radio" checked={a === o} onChange={() => set(o)} /> {o}</label>);
    if (q.type === 'match') return q.options.map((l, n) => <p key={l}>{l} <select value={a[n] || ''} onChange={e => { const v = [...(a || [])]; v[n] = e.target.value; set(v); }}><option value="">Choose</option>{q.choices.map(c => <option key={c}>{c}</option>)}</select></p>);
    if (q.type === 'fill' && q.options.length) return <select value={a} onChange={e => set(e.target.value)}><option value="">Choose</option>{q.options.map(o => <option key={o}>{o}</option>)}</select>;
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
  return <main style={{ maxWidth: 720, margin: 'auto', padding: 16, fontFamily: 'sans-serif' }}>
    <a href="/portal">← Portal</a><h1>Teacher Questions</h1><p role="status">{busy ? 'Working…' : msg}</p>
    {!data ? <>
      <input placeholder="Student ID" value={who.studentId} onChange={e => setWho({ ...who, studentId: e.target.value })} />{' '}
      <input type="password" placeholder="Teacher key (teachers only)" value={who.teacherKey} onChange={e => setWho({ ...who, teacherKey: e.target.value })} />{' '}
      <button onClick={load} disabled={busy}>Open</button></>
    : !t ? <>
      {teacher && <><p>Upload workbook: <input type="file" accept=".xlsx" onChange={upload} disabled={busy} /></p>
        <p><input placeholder="Student ID" value={to.studentId} onChange={e => setTo({ ...to, studentId: e.target.value })} />{' '}
          <select value={to.set} onChange={e => setTo({ ...to, set: e.target.value })}><option value="">Question set</option>{data.sets.map(s => <option key={s}>{s}</option>)}</select>{' '}
          <button disabled={busy} onClick={() => act({ action: 'assign', ...to, teacherKey: who.teacherKey })}>Assign</button></p></>}
      {data.tests.map(x => <p key={x.id}><button onClick={() => open(x)}>{x.set} {teacher && `· ${x.studentId}`} · {x.status}</button></p>)}
      <button onClick={load}>Refresh</button></>
    : <>
      <button onClick={() => setT(null)}>Back to list</button>
      {t.status === 'assigned' ? (teacher ? <p>Not submitted yet.</p> : <>
        <h3>Question {i + 1} of {t.questions.length}: {q.text}</h3>{input(q)}
        <p><button disabled={!i} onClick={() => setI(i - 1)}>Previous</button> <button disabled={i === t.questions.length - 1} onClick={() => setI(i + 1)}>Next</button>{' '}
          <button disabled={busy} onClick={() => confirm(`Submit? ${t.questions.filter(x => !ans[x.id]).length} unanswered.`) && act({ action: 'submit', id: t.id, answers: ans })}>Submit test</button></p></>)
      : t.status === 'submitted' && !teacher ? <p>Submitted. Waiting for your teacher.</p>
      : <>{t.questions.map(sheet)}
        {teacher ? t.status === 'submitted' && <><p>Click a word to strike it; Shift+click strikes the line.</p><button disabled={busy} onClick={() => act({ action: 'return', id: t.id, review: rev })}>Return to student</button></>
          : <><button onClick={() => act({ action: 'retake', id: t.id })}>Retake all</button>{' '}
            {t.questions.some(x => !(rev[x.id] || {}).correct) && <button onClick={() => act({ action: 'retake', id: t.id, wrongOnly: true })}>Retake incorrect</button>}</>}</>}
    </>}
  </main>;
}
