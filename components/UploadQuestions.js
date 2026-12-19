import { useState } from 'react';
import * as XLSX from 'xlsx';
import { tq } from './QuestionPapers';

const BASE = ['Class', 'Subject', 'Topic', 'Step Number', 'Learning Section', 'Teaching', 'Question Type', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct Option', 'Explanation'];
const COLS = [...BASE, ...[1, 2, 3, 4, 5, 6].flatMap(n => [`Left ${n}`, `Right ${n}`])];
const TYPES = { mcq: 'mcq', matchthefollowing: 'match', fillintheblanks: 'fill', descriptive: 'descriptive' };
const ex = (n, type, q, more) => ({ Class: 5, Subject: 'Science', Topic: 'Photosynthesis', 'Step Number': n, 'Question Type': type, Question: q, ...more });
const SAMPLE = [
  ex(1, 'mcq', 'What do leaves make?', { 'Option A': 'Food', 'Option B': 'Sand', 'Correct Option': 'A' }),
  ex(2, 'matchthefollowing', 'Match the parts', { 'Left 1': 'Leaf', 'Right 1': 'Makes food', 'Left 2': 'Root', 'Right 2': 'Takes in water' }),
  ex(3, 'fillintheblanks', 'The green pigment is ____.', { 'Correct Option': 'Chlorophyll' }),
  ex(4, 'descriptive', 'Explain how plants make food.', { Explanation: 'Sunlight, water and carbon dioxide.' })];

function convert(r, i) {
  const v = k => String(r[k] ?? '').trim(), type = TYPES[v('Question Type').toLowerCase().replace(/\s/g, '')];
  const opts = ['A', 'B', 'C', 'D'].map(l => v(`Option ${l}`)), right = v('Correct Option');
  const letters = right.toUpperCase().split(',').map(x => 'ABCD'.indexOf(x.trim()));
  const byLetter = right && letters.every(n => n >= 0 && opts[n]) ? letters.map(n => opts[n]).join('|') : '';
  const pairs = [1, 2, 3, 4, 5, 6].filter(n => v(`Left ${n}`)).map(n => `${v(`Left ${n}`)}=${v(`Right ${n}`)}`);
  const list = opts.filter(Boolean), answer = type === 'mcq' ? byLetter : type === 'fill' ? byLetter || right : type === 'match' ? '' : right;
  const missing = ['Class', 'Subject', 'Topic', 'Step Number', 'Question'].find(k => !v(k));
  const bad = missing ? `${missing} is empty` : !type ? 'unknown Question Type' : type === 'match' && pairs.length < 2 ? 'needs 2 or more pairs' : (type === 'mcq' || type === 'fill') && !answer ? 'check Correct Option' : '';
  return { Class: v('Class'), Subject: v('Subject'), Chapter: v('Topic'), Topic: v('Learning Section'), Definition: v('Teaching'), Number: v('Step Number'), Type: type, Question: v('Question'),
    Options: type === 'match' ? pairs.join('|') : type === 'descriptive' ? '' : list.join('|'), Answer: answer, Explanation: v('Explanation'), bad: bad && `Row ${i + 2}: ${bad}` };
}

export default function UploadQuestions({ token }) {
  const [rows, setRows] = useState([]), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const sample = () => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(SAMPLE, { header: COLS }), 'Questions'); XLSX.writeFile(wb, 'teacher_questions_sample.xlsx'); };
  async function pick(e) {
    const file = e.target.files[0]; if (!file) return;
    try { const wb = XLSX.read(await file.arrayBuffer());
      setRows(XLSX.utils.sheet_to_json(wb.Sheets.Questions || wb.Sheets[wb.SheetNames[0]], { defval: '' }).map(convert)); setMsg(''); }
    catch { setMsg('Could not read that file'); }
    e.target.value = '';
  }
  async function upload() {
    setBusy(true); setMsg('Uploading…');
    const d = await tq({ action: 'upload', rows, token });
    if (d.ok) { setMsg(`✓ ${d.count} questions saved. Students in that class can now see them.${d.warning ? ' ⚠ ' + d.warning : ''}`); setRows([]); } else setMsg(d.error || 'Upload failed');
    setBusy(false);
  }
  const bad = rows.filter(r => r.bad);
  const btn = { border: 0, borderRadius: 10, padding: '12px 20px', fontWeight: 700, color: '#fff', background: '#6d28d9', cursor: 'pointer' };
  return <div style={{ background: '#161d3f', color: '#f1f5f9', border: '1px solid #2a3560', borderRadius: 14, padding: 22, lineHeight: 1.6 }}>
    <h3>Upload teacher questions</h3>
    <p><b>1.</b> <button style={btn} onClick={sample}>Download sample template</button></p>
    <p><b>2.</b> Choose your filled file: <input type="file" accept=".xlsx" onChange={pick} disabled={busy} /></p>
    {bad.map(r => <p key={r.bad} style={{ color: '#fca5a5' }}>{r.bad}</p>)}
    <p><b>3.</b> <button style={{ ...btn, opacity: rows.length && !bad.length ? 1 : .4 }} disabled={busy || !rows.length || !!bad.length} onClick={upload}>Upload {rows.length || ''} questions</button></p>
    <p role="status">{msg}</p></div>;
}
