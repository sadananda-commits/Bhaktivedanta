import { copyLink } from '../lib/copyLink';
import { useState, useEffect, useRef } from 'react';

export async function tq(body) {
  try { return await (await fetch('/api/teacher-questions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(); }
  catch { return { error: 'Network error, please try again' }; }
}

const L = ['A', 'B', 'C', 'D'];
const pairText = (left, right) => left.map((l, i) => `${l} → ${right[i] || '—'}`).join('; ');

function fromStep(s, n) {
  const base = { qid: String(n), text: s.Question, explanation: s.Explanation || '',
    section: s['Learning Section'], sectionBody: s['Learning Section Body'], teaching: s.Teaching,
    image: s['Step Image URL'], moreUrl: s['Learn More URL'], moreLabel: s['Learn More Label'] };
  if (String(s['Question Type']).trim().toLowerCase() === 'descriptive') return { ...base, type: 'descriptive', options: [], correct: '' };
  if (String(s['Question Type']).toLowerCase().replace(/[\s_-]/g, '').startsWith('fillin')) {
    const o = L.filter(l => s[`Option ${l}`]).map(l => s[`Option ${l}`]), raw = String(s['Correct Option'] || '').trim();
    const pick = o[L.indexOf(raw.toUpperCase())];
    return { ...base, type: 'fill', options: o, correct: raw.length === 1 && pick ? pick : raw };
  }
  if (String(s['Question Type']).trim().toLowerCase() === 'matchthefollowing') {
    const p = [...Array(10)].map((_, i) => [s[`Left ${i + 1}`], s[`Right ${i + 1}`]]).filter(x => x[0]);
    return { ...base, type: 'match', options: p.map(x => x[0]), choices: p.map(x => x[1]).sort(), correct: pairText(p.map(x => x[0]), p.map(x => x[1])) };
  }
  const o = L.filter(l => s[`Option ${l}`]), right = String(s['Correct Option'] || '').toUpperCase().split(',').map(x => x.trim());
  return { ...base, type: 'mcq', many: right.length > 1, options: o.map(l => s[`Option ${l}`]), correct: o.filter(l => right.includes(l)).map(l => s[`Option ${l}`]).join(' | ') };
}



const markOk = r => { try { return JSON.parse(r.review).ok === true; } catch { return false; } };
const isDone = x => x.status === 'reviewed' && x.rows.every(markOk);
const isReturned = x => !x.done && (x.status === 'retake' || (x.status === 'reviewed' && !isDone(x)));
const picked = {}; // retake choice made on the Assignments page

// Unsubmitted answers are kept in this browser so a refresh does not lose them.
const readDraft = key => { try { return JSON.parse(localStorage.getItem(key)) || null; } catch { return null; } };
const writeDraft = (key, d) => { try { localStorage.setItem(key, JSON.stringify(d)); return true; } catch { return false; } };
const dropDraft = key => { try { localStorage.removeItem(key); } catch {} };

export function ExamPlayer({ module, steps, paper, studentId, onExit, guest, onShare, shared, onSubmitted }) {
  const list = paper ? paper.questions : steps.map(fromStep).filter(q => q.type === 'fill' || q.type === 'descriptive' || q.options.length);
  const id = paper ? `TQ:${paper.set}` : module['Module ID'], title = paper ? paper.set : module.Title;
  const [i, setI] = useState(0), [ans, setAns] = useState({}), [msg, setMsg] = useState('Loading…'), [ready, setReady] = useState(false), [done, setDone] = useState(false);
  const [only, setOnly] = useState(null), [choice, setChoice] = useState(null), mode = useRef(null), base = useRef(''), [saved, setSaved] = useState(''), draft = useRef(null), saving = useRef(Promise.resolve());
  const key = `vedanta_draft:${studentId}:${id}`;
  // Fill the form with the answers given so far, and return to the question the student was on.
  const restore = (a, indices) => {
    const d = draft.current;
    if (d && d.base === base.current && d.mode === mode.current) {
      list.forEach((q, n) => { if (q.text in d.ans) a[n] = d.ans[q.text]; });
      const at = indices.findIndex(n => list[n].text === d.at); if (at > 0) setI(at);
    }
    setAns(a);
  };
  const load = () => { setDone(false); setOnly(null); setChoice(null); setI(0); setSaved(''); if (guest) { setAns({}); setReady(true); setMsg(''); return; } setMsg('Loading…'); Promise.all([tq({ action: 'completed', studentId }), saving.current.then(() => tq({ action: 'draftGet', studentId, moduleId: id }))]).then(([d, stored]) => {
    if (d.error) return setMsg(d.error);
    const old = d.items.find(x => x.moduleId === id && !x.done), a = {}; // Done items never pre-fill a new attempt
    if (old && isDone(old) && list.every(q => old.rows.some(r => r.question === q.text))) { setReady(false); return setMsg('✓ All answers are correct. See Completed Topics.'); }
    const back = old && isReturned(old);
    base.current = old ? `${old.id}|${old.status}` : '';
    // Use whichever is newer: the copy in the sheet or the copy in this browser.
    let remote = null; try { remote = JSON.parse(stored.draft); } catch {}
    draft.current = [remote, readDraft(key)].filter(x => x?.base === base.current).sort((x, y) => y.t - x.t)[0] || null;
    if (back && draft.current) mode.current = mode.current || draft.current.mode;
    mode.current = back ? mode.current || picked[id] || null : null; delete picked[id];
    if (back && !mode.current) { setReady(false); setChoice(old); return setMsg('Your teacher has returned this test.'); }
    if (mode.current === 'all') { restore({}, list.map((_, n) => n)); setReady(true); return setMsg('Full retake: answer every question again.'); }
    let indices = list.map((_, n) => n);
    if (mode.current === 'wrong') {
      const wrong = list.map((q, n) => n).filter(n => old.rows.some(r => r.question === list[n].text && !markOk(r)));
      setOnly(wrong.length ? wrong : null); if (wrong.length) indices = wrong; }
    old?.rows.forEach(r => { const n = list.findIndex(q => q.text === r.question); if (n >= 0 && r.raw) a[n] = JSON.parse(r.raw); });
    restore(a, indices); setReady(true); setMsg(old ? 'Your last answers are filled in. Change any and submit again.' : ''); }); };
  useEffect(load, [id, studentId]);
  const filled = v => Array.isArray(v) ? v.some(Boolean) : !!String(v || '').trim();
  const shown = only || list.map((_, n) => n);
  const count = shown.filter(n => filled(ans[n])).length;
  const retake = m => { mode.current = m; load(); };
  const show = (q, v) => q.type === 'match' ? pairText(q.options, v || []) : [].concat(v || []).join(' | ');
  async function submit() {
    if (!confirm(`⚠️ WARNING\n\nYou have answered ${count} of ${shown.length} questions.\n${shown.length - count} are NOT fully answered.\n\nDo you really want to submit?`)) return;
    if (guest) { setDone(true); setMsg('✓ Thank you. Nothing is saved for guests. Create a free account to have your teacher review your answers.'); return; }
    setReady(false); setMsg('Saving…');
    await saving.current; // a late draft save must not arrive after the submission
    const items = list.map((q, n) => ({ qid: q.qid, question: q.text, given: filled(ans[n]) ? show(q, ans[n]) : '', raw: JSON.stringify(ans[n] || ''), type: q.type, correct: q.correct || '', explanation: q.explanation || '' }));
    
    const d = await tq({ action: 'complete', keepCorrect: mode.current !== 'all', studentId, moduleId: id, subject: paper ? paper.subject : module.SubjectEN || module.Subject, topic: title, items });
    if (d.ok) { dropDraft(key); draft.current = null; setSaved(''); mode.current = null; onSubmitted?.(); setDone(true); setMsg('✓ Submitted. Your answers have been saved.'); } else { setMsg(d.error); setReady(true); }
  }
  const at = shown[i], q = list[at], v = ans[at];
  // Typing is kept in this browser; moving to another question also saves to the sheet.
  const keep = (answers, position, toSheet) => {
    if (guest) return;
    const d = draft.current, same = d && d.base === base.current && d.mode === mode.current;
    const texts = Object.fromEntries(Object.entries(answers).map(([n, x]) => [list[n].text, x]));
    const next = draft.current = { base: base.current, mode: mode.current, at: list[shown[position]]?.text, ans: { ...(same ? d.ans : {}), ...texts }, t: Date.now() };
    const local = writeDraft(key, next);
    if (!toSheet) return setSaved(local ? 'local' : '');
    setSaved('saving');
    saving.current = saving.current.then(() => tq({ action: 'draftSave', studentId, moduleId: id, draft: JSON.stringify(next) }))
      .then(r => { if (draft.current === next) setSaved(r.ok ? 'sheet' : local ? 'failed' : 'lost'); });
  };
  const set = x => { const answers = { ...ans, [at]: x }; setAns(answers); keep(answers, i); };
  const go = n => { setI(n); keep(ans, n, true); };
  const leave = () => { if (ready && !done && draft.current) keep(ans, i, true); onExit(); };
  const NOTE = { local: 'Kept on this device. Press Next to save.', saving: 'Saving…', sheet: '✓ Saved', failed: '⚠ Saved on this device only. Press Next or Save to try again.', lost: '⚠ Not saved. Check your connection and try again.' };
  const nav = { fontWeight: 800, fontSize: 17, padding: '14px 28px', borderRadius: 12, border: '2px solid #8b5cf6', background: '#2a2160', color: '#fff', cursor: 'pointer' };
  const box = { width: '100%', boxSizing: 'border-box', padding: 14, borderRadius: 10, border: '1px solid #2a3560', background: '#1e2850', color: '#e2e8f0', font: 'inherit' };
  function input() {
    if (q.type === 'match') return q.options.map((l, n) => <p key={l}><b>{l}</b><select style={box} value={v?.[n] || ''} onChange={e => { const x = [...(v || [])]; x[n] = e.target.value; set(x); }}><option value="">Choose a match</option>{q.choices.map(c => <option key={c}>{c}</option>)}</select></p>);
    if (q.type !== 'descriptive' && q.options.length) return <div className="lp-fs-opts">{q.options.map((o, n) => { const a = [].concat(v || []), on = a.includes(o);
      return <button key={o} className="lp-fs-opt" aria-pressed={on} style={on ? { borderColor: '#8b5cf6', background: 'rgba(139,92,246,.25)' } : undefined} onClick={() => set(q.many ? (on ? a.filter(x => x !== o) : [...a, o]) : o)}><span className="lp-fs-letter">{L[n]}</span><span className="lp-fs-opt-text">{o}</span></button>; })}</div>;
    return <textarea style={box} rows={q.type === 'fill' ? 1 : 8} placeholder="Type your answer here" value={v || ''} onChange={e => set(e.target.value)} />;
  }
  return <div className="lp-fullscreen">
    <div className="lp-fs-header"><button className="lp-fs-back" onClick={leave} aria-label="Back"><i className="fa-solid fa-arrow-left" /></button><div className="lp-fs-title">{(ready && !done && q?.section) || title}</div>{onShare && <button className="asgn-share-btn" onClick={onShare} style={{ marginLeft: 'auto' }}><i className={`fa-solid ${shared ? 'fa-check' : 'fa-share-nodes'}`} /> {shared ? 'Copied!' : 'Share'}</button>}</div>
    <div className="lp-bar-outer lp-fs-bar"><div className="lp-bar-fill" style={{ width: `${list.length ? (i + 1) / shown.length * 100 : 0}%` }} /></div>
    <div className="lp-fs-body"><div className="lp-fs-inner" style={{ paddingBottom: 100 }}>
      <p role="status">{msg}</p>
      {done && !guest && <button style={nav} onClick={load}>Change answers</button>}
      {choice && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}><button style={nav} onClick={() => retake('all')}>Retake complete test</button><button style={nav} onClick={() => retake('wrong')}>Retake incorrect only</button></div>}
      {ready && !done && q && <>
        <select className="lp-jump-select" value={i} onChange={e => go(Number(e.target.value))}>{shown.map((x, n) => <option key={x} value={n}>{filled(ans[x]) ? '●' : '○'} Question {n + 1} of {shown.length}</option>)}</select>
        {q.sectionBody && <div className="lp-fs-learn-sec"><div className="lp-fs-learn-sec-hd"><i className="fa-solid fa-book-open" /><span>Learning Section</span></div><p>{q.sectionBody}</p></div>}
        {q.teaching && <div className="lp-fs-teach"><i className="fa-solid fa-lightbulb lp-fs-teach-icon" /><p>{q.teaching}</p></div>}
        {q.image && <div className="lp-fs-step-img" key={q.image}><img src={q.image} alt="Question illustration" onError={e => { e.currentTarget.parentElement.style.display = 'none'; }} /></div>}
        {q.definition && <div className="lp-fs-teach"><i className="fa-solid fa-lightbulb lp-fs-teach-icon" /><p>{q.definition}</p></div>}
        <div className="lp-fs-question">{q.text}</div>{input()}
        {q.moreUrl && <p><a className="lp-learnmore" href={q.moreUrl} target="_blank" rel="noopener noreferrer"><i className="fa-solid fa-book-open" /> {q.moreLabel || 'Learn more'}</a></p>}
        {saved && <p role="status" style={{ textAlign: 'center', color: saved === 'sheet' ? '#4ade80' : '#fbbf24', fontSize: 13 }}>{NOTE[saved]}</p>}
        <div className="qp-nav" style={{ display: 'flex', justifyContent: 'center', gap: 20, marginTop: 24 }}>
          <button style={{ ...nav, opacity: i ? 1 : .4 }} disabled={!i} onClick={() => go(i - 1)}>← Previous</button>
          <button style={{ ...nav, opacity: !guest || i < shown.length - 1 ? 1 : .4 }} disabled={guest && i >= shown.length - 1} onClick={() => go(Math.min(i + 1, shown.length - 1))}>{!guest && i >= shown.length - 1 ? 'Save ✓' : 'Next →'}</button></div>
        <button className="qp-submit" onClick={submit} style={{ ...nav, position: 'fixed', right: 24, bottom: 'calc(24px + env(safe-area-inset-bottom, 0px))', zIndex: 20, background: '#dc2626', borderColor: '#f87171' }}>Submit Paper</button></>}
    </div></div></div>;
}

export function TeacherPapers({ studentId, classLevel }) {
  const [papers, setPapers] = useState(null), [open, setOpen] = useState(null), [msg, setMsg] = useState('Loading papers…');
  const [assigned, setAssigned] = useState([]), [rt, reload] = useReturned(studentId), [copied, setCopied] = useState('');
  const link = set => `${window.location.origin}/quiz?${new URLSearchParams({ mode: 'paper', tqset: set, classLevel: classLevel || '' })}`;
  const share = set => copyLink(link(set), () => { setCopied(set); setTimeout(() => setCopied(''), 1800); });
  useEffect(() => { tq({ action: 'papers', studentId, classLevel }).then(d => { if (d.error) setMsg(d.error); else { setPapers([...d.papers].sort((a, b) => (d.assigned || []).includes(b.set) - (d.assigned || []).includes(a.set))); setAssigned(d.assigned || []); setMsg(d.papers.length ? '' : 'No teacher papers yet.'); } }); }, []);
  if (open) return <ExamPlayer paper={open} studentId={studentId} onExit={() => { setOpen(null); reload(); }} onShare={() => share(open.set)} shared={copied === open.set} />;
  return <div style={{ marginBottom: 18 }}><h3><i className="fa-solid fa-file-lines" /> Teacher papers</h3><p>{msg}</p>
    {papers?.map(p => { const x = rt.find(r => r.moduleId === `TQ:${p.set}`); return <div key={p.set} style={{ marginBottom: 6 }}>
      <button className="btn-outline" style={{ width: '100%', textAlign: 'left' }} onClick={() => setOpen(p)}>{assigned.includes(p.set) ? '★ Assigned: ' : ''}{p.set} · {p.questions.length} questions · {x ? '↻ Retake requested' : 'Start'}</button>
      {x && <RetakeButtons item={x} onPick={() => setOpen(p)} />}</div>; })}</div>;
}

const CSS = `.ct{color:#f1f5f9;font-size:15px;line-height:1.6;margin-bottom:18px}.ct h3{font-size:20px;font-weight:800}
.ct article{background:#161d3f;border:1px solid #2a3560;border-left:5px solid #f59e0b;border-radius:14px;padding:16px;margin-bottom:12px}.ct article.ok{border-left-color:#22c55e}.ct article.rt{border-left-color:#38bdf8}.ct button.rtq{background:#0369a1}
.ct header{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}.ct small{display:block;color:#a5b4fc}
.ct button{border:0;border-radius:9px;padding:9px 18px;font-weight:700;color:#fff;background:#6d28d9;cursor:pointer;margin-left:8px}.ct button.del{background:#b91c1c}
.ct section{border-top:1px solid #2a3560;padding:12px 0}.ct dt{color:#94a3b8;font-size:12px;font-weight:700;text-transform:uppercase}.ct dd{margin:0 0 8px}
.ct table.ct-t{width:100%;border-collapse:collapse;font-size:14px}.ct-t th{background:#1e2850;color:#c7d2fe;font-size:12px;text-transform:uppercase;letter-spacing:.04em;text-align:left;padding:10px;position:sticky;top:0}.ct-t td{border-top:1px solid #2a3560;padding:10px;vertical-align:top;min-width:90px}
.ct button.mk{padding:5px 10px;margin:0 4px 0 0;font-size:12px;opacity:.45}.ct button.mk[aria-pressed=true]{opacity:1;outline:2px solid #fff}.ct button.mk.g{background:#15803d}.ct button.mk.r{background:#b91c1c}
.ct textarea{width:100%;box-sizing:border-box;background:#0f1638;color:#fff;border:1px solid #475569;border-radius:8px;padding:10px;font:inherit}`;

// Same spelling counts as correct: capitals, extra spaces and the order of multiple choices are ignored.
const plain = v => String(v || '').split('|').map(x => x.trim().replace(/\s+/g, ' ').toLowerCase()).sort().join('|');
const autoMark = r => ({ ok: plain(r.given) && plain(r.given) === plain(r.correct) ? true : r.type === 'mcq' && r.given ? false : null, comment: '' });

export function CompletedTopics({ studentId, students, token, history = false }) {
  const [items, setItems] = useState(null), [open, setOpen] = useState(''), [rev, setRev] = useState([]), [msg, setMsg] = useState('Loading…');
  const teacher = !!students, marking = teacher && !history, ids = students?.map(x => x.studentId);
  const load = () => tq({ action: 'completed', studentId, token, studentIds: ids })
    .then(d => { if (d.error) setMsg(d.error); else { setItems(teacher ? d.items.filter(x => (x.status === 'done') === history) : d.items.filter(x => x.done || isDone(x))); setMsg(''); } });
  useEffect(() => { load(); }, []);
  const name = id => students.find(x => String(x.studentId).toLowerCase() === id.toLowerCase())?.studentName || id;
  const view = x => { setOpen(open === x.id ? '' : x.id); setRev(x.rows.map(r => r.review ? JSON.parse(r.review) : autoMark(r))); };
  // Runs the steps in order and stops at the first error, then reloads so the list shows what was saved.
  const act = async (...steps) => { setMsg('Saving…'); let error = ''; for (const body of steps) { error = (await tq({ ...body, token, studentIds: ids })).error || ''; if (error) break; } if (!error) setOpen(''); await load(); if (error) setMsg(error); };
  const up = (n, v) => setRev(rev.map((r, k) => k === n ? { ...r, ...v } : r));
  const table = (x, list) => <div style={{ overflowX: 'auto', marginTop: 12 }}><table className="ct-t"><thead><tr>{['#', 'Question', 'Student’s answer', 'Correct answer', 'Explanation', 'Mark', 'Teacher’s explanation'].map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{list.map(n => { const r = x.rows[n], v = rev[n] || {};
          return <tr key={n}><td>{n + 1}</td><td>{r.question}</td><td style={{ color: v.ok === true ? '#4ade80' : v.ok === false ? '#f87171' : '#e2e8f0' }}>{r.given || 'Not answered'}</td><td style={{ color: '#4ade80' }}>{r.correct || '—'}</td><td>{r.explanation || '—'}</td>
            <td style={{ whiteSpace: 'nowrap' }}>{marking ? <><button className="mk g" aria-pressed={v.ok === true} onClick={() => up(n, { ok: true })}>✓ Correct</button><button className="mk r" aria-pressed={v.ok === false} onClick={() => up(n, { ok: false })}>✗ Incorrect</button></>
              : <b>{v.ok === true ? '✓ Correct' : v.ok === false ? '✗ Incorrect' : '—'}</b>}</td>
            <td>{marking ? <textarea rows={2} placeholder="Explain or correct…" value={v.comment || ''} onChange={e => up(n, { comment: e.target.value })} /> : v.comment || '—'}</td></tr>; })}</tbody></table></div>;
  return <div className="ct"><style>{CSS}</style><h3><i className="fa-solid fa-folder-open" /> {history ? 'Completed history' : 'Completed topics'}</h3><p role="status">{msg}</p>
    {items && !items.length && <p>Nothing here yet.</p>}
    {items?.map(x => <article key={x.id} className={x.status === 'retake' ? 'rt' : x.status ? 'ok' : ''}>
      <header><div><b>{teacher ? name(x.studentId) : x.topic}</b><small>{teacher && `${x.topic} · `}{x.date} · {x.status === 'retake' ? 'Retake requested' : x.status === 'done' ? 'Done' : x.status ? 'Reviewed' : 'Awaiting review'}</small></div>
        <div>{(teacher || x.status) && <button onClick={() => view(x)}>{open === x.id ? 'Close' : marking ? 'Review' : 'View review'}</button>}
          {marking && x.status === 'reviewed' && <button className="rtq" onClick={() => act({ action: 'retakereq', id: x.id })}>Ask for retake</button>}
          {marking && (x.status === 'reviewed' || x.status === 'retake') && <button style={{ background: '#15803d' }} onClick={() => confirm('Mark as Done and move to Completed History? The next assignment starts as a fresh attempt.') && act({ action: 'done', id: x.id })}>Done</button>}
          {history && <button className="del" onClick={() => confirm('Delete from Completed History? This cannot be undone here.') && act({ action: 'historydelete', id: x.id })}>Delete</button>}</div></header>
      {open === x.id && <>{marking ? (() => {
        const all = x.rows.map((_, n) => n), right = all.filter(n => rev[n]?.ok === true), todo = all.filter(n => rev[n]?.ok !== true);
        return <>
          <p style={{ margin: '12px 0 0', fontWeight: 800 }}>{todo.length ? `To review (${todo.length})` : '✓ All answers are correct. Nothing left to review.'}</p>
          {todo.length > 0 && table(x, todo)}
          {right.length > 0 && <details style={{ marginTop: 12 }}><summary style={{ cursor: 'pointer', fontWeight: 800, color: '#4ade80' }}>Correct answers ({right.length}). Click to show or hide</summary>{table(x, right)}</details>}
        </>;
      })() : table(x, x.rows.map((_, n) => n))}
        {marking && <p style={{ margin: '12px 0 0' }}><b>{rev.filter(r => r.ok === true).length} correct · {rev.filter(r => r.ok === false).length} incorrect · {rev.filter(r => r.ok == null).length} not marked</b>
          <button disabled={rev.some(r => r.ok == null)} onClick={() => act({ action: 'review', id: x.id, reviews: rev.map(r => JSON.stringify(r)) })}>Save review and return</button>
          <button style={{ background: '#15803d' }} disabled={rev.some(r => r.ok == null)} onClick={() => confirm('Save the review and mark as Done? It moves to Completed History and cannot be sent for retake.') && act({ action: 'review', id: x.id, reviews: rev.map(r => JSON.stringify(r)) }, { action: 'done', id: x.id })}>Save review and mark as Done</button></p>}</>}
    </article>)}</div>;
}

export function RetakePanel({ studentId, onOpen }) {
  const [list, setList] = useState([]);
  useEffect(() => { tq({ action: 'completed', studentId }).then(d => setList((d.items || []).filter(x => x.status === 'retake' && !String(x.moduleId).startsWith('TQ:')))); }, []);
  if (!list.length) return null;
  return <div style={{ marginBottom: 18 }}><h3 style={{ color: '#38bdf8' }}><i className="fa-solid fa-rotate-right" /> Retake requested by your teacher</h3>
    {list.map(x => <button key={x.id} className="btn-outline" style={{ width: '100%', textAlign: 'left', marginBottom: 6, borderColor: '#38bdf8' }} onClick={() => onOpen(x.moduleId)}>{x.subject} · {x.topic} · Start retake</button>)}</div>;
}

export function AssignedPaper({ row, studentId, classLevel, onExit, onSubmitted, onShare, shared }) {
  const [work, setWork] = useState(null), [msg, setMsg] = useState('Loading questions…'), [attempt, setAttempt] = useState(0);
  const isPaper = String(row.ModuleID).startsWith('TQ:');
  useEffect(() => {
    let off = false;
    setWork(null); setMsg('Loading questions…');
    async function load() {
      if (isPaper) {
        const d = await tq({ action: 'papers', studentId, classLevel });
        const paper = (d.papers || []).find(x => `TQ:${x.set}` === row.ModuleID);
        if (!paper) throw new Error(d.error || 'This teacher paper could not be found for your class. Ask your teacher to check the class on it.');
        return { paper };
      }
      // Ask exactly as Question Papers does first (the student's own class), then fall back to
      // the class saved on the assignment, then search every subject of those classes.
      const same = x => String(x['Module ID']).trim().toLowerCase() === String(row.ModuleID).trim().toLowerCase();
      const classes = [...new Set([classLevel, row.ClassLevel].filter(Boolean))];
      let d, all = [];
      for (const subject of [row.Subject || '', '']) {
        for (const cl of classes) {
          const r = await fetch(`/api/portal-config?${new URLSearchParams({ classLevel: cl, subject, moduleId: row.ModuleID })}`, { cache: 'no-store' });
          if (!r.ok) throw new Error('Could not load the questions. Please try again.');
          d = await r.json();
          all = (d.learningSteps || []).filter(same);
          if (all.length) break;
        }
        if (all.length) break;
      }
      if (!all.length) throw new Error(`No questions were found for chapter ${row.ModuleID} (subject: ${row.Subject || 'not set'}, class: ${classes.join(' / ') || 'not set'}).`);
      all.sort((a, b) => (Number(a['Step Number']) || 0) - (Number(b['Step Number']) || 0));
      let steps = all.slice((Number(row.FromQuestion) || 1) - 1, Number(row.ToQuestion) || all.length);
      // A saved range that holds nothing answerable must not block the student: open the whole chapter.
      if (!steps.map(fromStep).some(q => q.type === 'fill' || q.type === 'descriptive' || q.options.length)) steps = all;
      const module = (d.learningModules || []).find(same)
        || { Title: row.ChapterTitle || row.ModuleID, Subject: row.Subject };
      return { module: { ...module, 'Module ID': row.ModuleID }, steps };
    }
    load().then(w => { if (!off) setWork(w); }).catch(e => { if (!off) setMsg(e.message); });
    return () => { off = true; };
  }, [row.AssignmentID, attempt]);
  if (!work) return <div className="content"><div className="card" style={{ textAlign: 'center' }}><p role="status">{msg}</p>
    <button className="lp-back" onClick={onExit}>← Back</button>{' '}<button className="lp-back" onClick={() => setAttempt(attempt + 1)}>Try again</button></div></div>;
  return <ExamPlayer {...work} studentId={studentId} onExit={onExit} onSubmitted={onSubmitted} onShare={onShare} shared={shared} />;
}

export function useReturned(studentId, refresh) {
  const [items, setItems] = useState([]);
  const load = () => { if (studentId) tq({ action: 'completed', studentId }).then(d => setItems((d.items || []).filter(isReturned))); };
  useEffect(load, [studentId, refresh]);
  return [items, load];
}

export function RetakeButtons({ item, onPick }) {
  const go = m => { picked[item.moduleId] = m; onPick(item.moduleId); };
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
    <button className="btn-outline" style={{ borderColor: '#38bdf8' }} onClick={() => go('all')}>↻ Retake complete test</button>
    {item.rows.some(r => !markOk(r)) && <button className="btn-outline" style={{ borderColor: '#38bdf8' }} onClick={() => go('wrong')}>↻ Retake incorrect only</button>}
  </div>;
}

export function ReturnedPapers({ studentId, classLevel, assignedIds, onOpenModule }) {
  const [all, reload] = useReturned(studentId), [paper, setPaper] = useState(null), [msg, setMsg] = useState('');
  async function open(id) {
    if (!String(id).startsWith('TQ:')) return onOpenModule(id);
    setMsg('Loading…');
    const d = await tq({ action: 'papers', studentId, classLevel });
    const p = (d.papers || []).find(y => `TQ:${y.set}` === id);
    setMsg(p ? '' : d.error || 'This paper is no longer available.'); if (p) setPaper(p);
  }
  const items = all.filter(x => !assignedIds.includes(x.moduleId));
  if (paper) return <ExamPlayer paper={paper} studentId={studentId} onExit={() => { setPaper(null); reload(); }} />;
  if (!items.length) return null;
  return <div style={{ marginBottom: 18 }}><h3><i className="fa-solid fa-rotate-right" /> Returned by your teacher</h3><p role="status">{msg}</p>
    {items.map(x => <div key={x.id} className="card" style={{ padding: 14, marginBottom: 8 }}><b>{x.topic}</b><RetakeButtons item={x} onPick={open} /></div>)}</div>;
}
