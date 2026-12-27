// Turns Question Papers data (TQ_Done) into the row shape used by the parent/teacher analytics.
//   marked : `tqstats` progress rows (answers the teacher has marked, including archived papers)
//   items  : `completed` items (submitted papers, used for unmarked answers and the paper list)

const mark = r => { try { return JSON.parse(r.review).ok; } catch { return undefined; } };
const isMarked = r => mark(r) === true || mark(r) === false;

// Teacher sets are named "Class · Subject · Chapter": show just the chapter.
export const topicName = t => String(t || '').split(' · ').slice(2).join(' · ') || t;

export function paperRows(marked = [], items = []) {
  const pending = items.flatMap(x => x.rows
    .filter(r => !isMarked(r) && String(r.given || '').trim())
    .map(r => ({ Subject: x.subject, Topic: x.topic, ModuleID: x.moduleId, Date: x.date,
      Timestamp: `${x.date}T12:00:00.000Z`, Status: 'Pending' })));
  return [...marked, ...pending].map(r => ({ ...r, Topic: topicName(r.Topic), Source: 'paper' }));
}

export function paperList(items = []) {
  return items.map(x => {
    const marked = x.rows.filter(isMarked);
    return {
      id: x.id, subject: x.subject || 'Unknown', topic: topicName(x.topic), date: x.date,
      status: x.status === 'retake' ? 'Retake requested' : marked.length ? 'Reviewed' : 'Awaiting review',
      total: x.rows.length,
      answered: x.rows.filter(r => String(r.given || '').trim()).length,
      marked: marked.length,
      correct: marked.filter(r => mark(r) === true).length,
    };
  }).sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
