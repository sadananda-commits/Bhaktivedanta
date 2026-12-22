import dynamic from 'next/dynamic';
import { useMemo } from 'react';

export const ExamPlayer = dynamic(() => import('../../components/QuestionPapers').then(m => m.ExamPlayer), { ssr: false });

export function ModuleStatusBadge({ progress, total, t }) {
  // attempted: how many questions the student has answered so far in this
  // chapter, however far along they are. remaining is derived from that vs
  // total — total itself is nearly free (see LearningModulesGrid below), so
  // this adds no extra fetches, just a bit more math on data already loaded.
  const attempted = progress?.answers ? Object.keys(progress.answers).length : (progress?.attempted || 0);
  const remaining = total > 0 ? Math.max(total - attempted, 0) : null;
  const countSuffix = total > 0 ? ` · ${total} question${total === 1 ? '' : 's'}` : '';

  if (!progress || !progress.startedAt) {
    return <span className="lm-status notstarted"><i className="fa-solid fa-circle-play" /> {t('p_not_started')}{countSuffix}</span>;
  }
  if (progress.completedAt) {
    return <span className="lm-status completed"><i className="fa-solid fa-circle-check" /> {t('p_completed')} · {progress.correct}/{total}</span>;
  }
  return (
    <span className="lm-status inprogress">
      <i className="fa-solid fa-hourglass-half" /> {progress.completionPct||0}% {t('p_in_progress')}
      {remaining !== null ? ` · ${remaining} left` : ''}
    </span>
  );
}

export function LearningModulesGrid({ modules, stepsFor, progressMap, onOpen, t }) {
  if (!modules.length) {
    return <div className="card" style={{textAlign:'center',color:'var(--muted)',fontSize:'13px'}}>{t('p_no_topics_yet')}</div>;
  }
  return (
    <div className="lm-grid">
      {modules.map(m => {
        const id = m['Module ID'];
        // Prefer a count column authored directly on the "Learning Modules"
        // tab (e.g. "Total Questions") — this is what actually keeps this
        // instant/cheap for a 100,000-row class, since it never requires
        // counting (or even fetching) "Learning Steps" rows at all. Falls
        // back to counting from the class's already-loaded summary-mode
        // step data for any chapter that doesn't have the column filled in
        // yet, so nothing breaks for sheets not yet updated.
        const sheetCount = Number(m['Total Questions'] ?? m['Question Count'] ?? m['No of Questions'] ?? m['# Questions'] ?? '');
        const total = Number.isFinite(sheetCount) && sheetCount > 0 ? sheetCount : stepsFor(id).length;
        const progress = progressMap[id];
        return (
          <div key={id} className="lm-card" role="button" tabIndex={0}
            onClick={() => onOpen(id)}
            onKeyDown={e => { if (e.key==='Enter' || e.key===' ') { e.preventDefault(); onOpen(id); } }}>
            <div className="lm-icon" style={{background:`${m['Color (Hex)']}22`,color:m['Color (Hex)']}}>
              {m.Emoji || <i className={`fa-solid ${m['Icon (FontAwesome solid)']||'fa-book'}`} />}
            </div>
            <div>
              <div className="lm-subj">{m.Subject}</div>
              <div className="lm-title">{m.Title}</div>
              <p className="lm-teaser">{m.Introduction}</p>
            </div>
            <ModuleStatusBadge progress={progress} total={total} t={t} />
          </div>
        );
      })}
    </div>
  );
}

export function CompletedTopicsTab({ learnProgress, learningModules, subjects, stepsFor, saveLearnProgress, onRetake }) {
  const rows = useMemo(() => {
    return learningModules
      .filter(m => !!learnProgress[m['Module ID']]?.completedAt)
      .map(m => {
        const id        = m['Module ID'];
        const p         = learnProgress[id];
        const secs      = Number(p.timeTakenSeconds) || 0;
        const correct   = p.correct   || 0;
        const attempted = p.attempted || 0;
        const h   = Math.floor(secs / 3600);
        const min = Math.floor((secs % 3600) / 60);
        const sec = secs % 60;
        const timeStr = secs === 0
          ? '—'
          : h > 0
            ? `${h}h ${String(min).padStart(2,'0')}m ${String(sec).padStart(2,'0')}s`
            : `${String(min).padStart(2,'0')}m ${String(sec).padStart(2,'0')}s`;
        const totalSteps    = stepsFor ? stepsFor(id).length : 0;
        const answeredSteps = Object.keys(p.answers || {}).length;
        const hasNewQ       = totalSteps > answeredSteps;
        return {
          moduleId:    id,
          title:       m.Title || id,
          subject:     m.Subject || m.SubjectEN || 'Other',
          completedAt: p.completedAt,
          dateStr:     new Date(p.completedAt).toLocaleDateString(undefined, { day:'numeric', month:'short', year:'numeric' }),
          timeStr,
          scoreStr:    attempted > 0 ? `${correct}/${attempted}` : null,
          hasNewQ,
          newQCount:   hasNewQ ? totalSteps - answeredSteps : 0,
        };
      })
      .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
  }, [learnProgress, learningModules, stepsFor]);

  // ── Group rows by Subject (Issue 3) ───────────────────────────────────────
  // Groups are ordered to match the subject order from the Question Bank
  // (the `subjects` list, when supplied) so the two tabs feel consistent;
  // any subject present in rows but missing from `subjects` (edge case —
  // e.g. a subject later renamed/removed from the sheet) is appended at the
  // end rather than silently dropped.
  const groups = useMemo(() => {
    const bySubject = {};
    rows.forEach(row => {
      if (!bySubject[row.subject]) bySubject[row.subject] = [];
      bySubject[row.subject].push(row);
    });

    const orderedNames = [];
    (subjects || []).forEach(s => { if (bySubject[s.Subject]) orderedNames.push(s.Subject); });
    Object.keys(bySubject).forEach(name => { if (!orderedNames.includes(name)) orderedNames.push(name); });

    return orderedNames.map(name => {
      const meta = (subjects || []).find(s => s.Subject === name) || {};
      return {
        subject: name,
        color:   meta['Color (Hex)'] || '#00c6a7',
        icon:    meta['Icon (FontAwesome solid)'] || 'fa-book',
        emoji:   meta.Emoji || '',
        topics:  bySubject[name],
      };
    });
  }, [rows, subjects]);

  const handleRetake = (row) => {
    // Clear completedAt so the topic leaves Completed Topics and re-enters
    // the Question Bank, then navigate straight into the quiz.
    saveLearnProgress(row.moduleId, {
      startedAt:        new Date().toISOString(),
      completedAt:      null,
      attempted:        0,
      correct:          0,
      incorrect:        0,
      completionPct:    0,
      timeTakenSeconds: 0,
      answers:          {},
    });
    onRetake(row.moduleId, row.subject);
  };

  if (rows.length === 0) {
    return (
      <div className="content">
        <div className="card ct-empty">
          <i className="fa-solid fa-circle-check" />
          <div style={{ fontFamily:'var(--fqh)', fontWeight:800, fontSize:'15px', marginBottom:'6px', color:'rgba(255,255,255,.6)' }}>
            No completed topics yet
          </div>
          <div style={{ fontSize:'12.5px' }}>
            Topics you finish will appear here, grouped by subject, with the date and total time taken.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="content">
      {groups.map(group => (
        <div key={group.subject} className="card ct-group">
          {/* ── Subject group header — same visual language as the Question
              Bank's subject cards (icon/emoji + color) so students recognise
              it as the same subject. ── */}
          <div className="ct-group-hd" style={{ borderColor: group.color+'44' }}>
            <div className="ct-group-icon" style={{ background:`${group.color}18`, color:group.color }}>
              {group.emoji || <i className={`fa-solid ${group.icon}`} />}
            </div>
            <div style={{ flex:1, minWidth:0 }}>
              <div className="ct-group-name">{group.subject}</div>
              <div className="ct-group-count">{group.topics.length} topic{group.topics.length !== 1 ? 's' : ''} completed</div>
            </div>
          </div>

          {group.topics.map(row => (
            <div key={row.moduleId} className="ct-card">
              <div className="ct-icon"><i className="fa-solid fa-book-open-reader" /></div>
              <div className="ct-body">
                <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', gap:'10px', flexWrap:'wrap' }}>
                  <div style={{ minWidth:0, flex:1 }}>
                    <div className="ct-title">{row.title}</div>
                    <div className="ct-meta">
                      <span className="ct-pill date">
                        <i className="fa-solid fa-calendar-check" style={{ fontSize:'11px' }} />
                        {row.dateStr}
                      </span>
                      <span className="ct-pill time">
                        <i className="fa-solid fa-stopwatch" style={{ fontSize:'11px' }} />
                        {row.timeStr}
                      </span>
                      {row.scoreStr && (
                        <span className="ct-pill score">
                          <i className="fa-solid fa-star" style={{ fontSize:'11px' }} />
                          {row.scoreStr} correct
                        </span>
                      )}
                      {row.hasNewQ && (
                        <span className="ct-pill newq">
                          <i className="fa-solid fa-bolt" style={{ fontSize:'11px' }} />
                          {row.newQCount} new question{row.newQCount !== 1 ? 's' : ''} added
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    className="btn-outline ct-retake-btn"
                    onClick={() => handleRetake(row)}
                    title="Reset your progress and retake this topic from the beginning"
                  >
                    <i className="fa-solid fa-rotate-right" /> Retake
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
