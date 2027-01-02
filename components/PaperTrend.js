// Improvement report: first attempt against second (and latest) attempt of each question paper.
const pct = a => a && a.Correct !== '' && Number(a.Total) ? Math.round(Number(a.Correct) / Number(a.Total) * 100) : null;
const show = v => v === null ? '—' : `${v}%`;
const tone = d => d > 0 ? '#4ade80' : d < 0 ? '#f87171' : '#fbbf24';
const signed = d => `${d > 0 ? '+' : ''}${d} points`;
const avg = list => Math.round(list.reduce((a, b) => a + b, 0) / list.length);

export default function PaperTrend({ attempts = [], subject, topicName }) {
  const groups = {};
  attempts.forEach(a => {
    const name = a.Subject || 'Unknown';
    if (subject && name !== subject) return;
    (groups[`${name}|${a.ModuleID}`] = groups[`${name}|${a.ModuleID}`] || { subject: name, topic: topicName(a.Topic), list: [] }).list.push(a);
  });
  const rows = Object.values(groups).map(g => {
    const first = pct(g.list[0]), second = pct(g.list[1]);
    const marked = g.list.map(pct).filter(v => v !== null);
    const change = first === null || second === null ? null : second - first;
    return { ...g, first, second, change, latest: marked.length ? marked[marked.length - 1] : null };
  }).sort((a, b) => (a.change ?? 999) - (b.change ?? 999));
  if (!rows.length) return null;
  const both = rows.filter(r => r.change !== null);
  const up = both.filter(r => r.change > 0).length, down = both.filter(r => r.change < 0).length;
  const a1 = both.length && avg(both.map(r => r.first)), a2 = both.length && avg(both.map(r => r.second));
  const weak = rows.filter(r => r.latest !== null && r.latest < 60).map(r => r.topic);

  return <div className="pt-card">
    <div className="pt-card-t" style={{ marginBottom: 10 }}><i className="fa-solid fa-arrow-trend-up" /> Improvement trend — Question Papers</div>
    <p style={{ color: '#fff', marginBottom: 6 }}>{both.length
      ? <>Across {both.length} paper{both.length > 1 ? 's' : ''} with two marked attempts, the average score went from <b>{a1}%</b> to <b>{a2}%</b> (<b style={{ color: tone(a2 - a1) }}>{signed(a2 - a1)}</b>). {up} improved, {both.length - up - down} stayed the same, {down} declined.</>
      : 'No paper has two marked attempts yet. The trend appears after the second attempt is reviewed.'}</p>
    {weak.length > 0 && <p style={{ color: '#fbbf24', marginBottom: 10 }}>Practise next (latest score under 60%): {weak.join(', ')}</p>}
    <div style={{ overflowX: 'auto' }}><table className="pt-topic-t">
      <thead><tr>{['Subject', 'Topic', '1st attempt', '2nd attempt', 'Change', 'Latest', 'Attempts'].map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map(r => <tr key={`${r.subject}|${r.list[0].ModuleID}`}>
        <td>{r.subject}</td><td style={{ fontWeight: 600 }}>{r.topic}</td><td>{show(r.first)}</td><td>{show(r.second)}</td>
        <td style={{ color: r.change === null ? undefined : tone(r.change), fontWeight: 700 }}>{r.change === null ? '—' : `${r.change > 0 ? '▲' : r.change < 0 ? '▼' : '='} ${signed(r.change)}`}</td>
        <td>{show(r.latest)}</td><td>{r.list.length}</td></tr>)}</tbody>
    </table></div>
  </div>;
}
