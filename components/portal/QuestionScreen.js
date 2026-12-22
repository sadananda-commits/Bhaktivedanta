import { copyLink } from '../../lib/copyLink';
import { LearningModulePlayer } from '../../components/QuizPlayer';
import { LearningModulesGrid, ExamPlayer } from './shared';

export default function QuestionScreen({ classLevelIsSet, activeAssignmentSubject, t, setTab, CLASS_LEVELS, profile, setProfile, filterLabel, setClassFilter, classFilter, studentAgeGroup, ALL_CLASSES, FILTERED_SUBJECTS, allTopicsForSubjectKey, ageSubjectStats, ASGN, ASGN_SUBJ, setActiveAssignmentSubject, setExpandedSubject, expandedSubject, topicsForSubjectKey, learnProgress, stepsFor, subtopicsFor, setActiveModuleId, S, setUploadName, setUploadDone, uploadName, uploadDone, uploadMsg, activeModuleId, ASSIGN_LMOD, chapterModuleMetaCache, shareCopied, copyPublicQuizLink, chapterStepsCache, chapterStepsLoading, chapterStepsError, loadChapterSteps, moduleClassOverrides, tab, setShareCopied, saveLearnProgress, recordAnswer, cfg }) {
  return (
    <>
              {/* ── AGE-GROUP ASSIGNMENT DASHBOARD ──────────────────────────────
                  Shows content for this student's age group only (derived from
                  profile.classLevel). Each subject is an expandable card showing
                  topics, progress, and quiz modules. Hindi/Computer show a
                  "Coming Soon" state until sheet content is added. ── */}

              {/* ── CLASS NOT SET PROMPT ── */}
              {!classLevelIsSet && !activeAssignmentSubject && (
                <div className="content" style={{paddingTop:'32px'}}>
                  <div className="main-top">
                    <div><div className="pg-h">{t('p_assignments_title')}</div></div>
                  </div>
                  <div className="card" style={{borderColor:'rgba(245,166,35,.4)',textAlign:'center',padding:'40px 30px'}}>
                    <div style={{fontSize:'48px',marginBottom:'16px'}}>🎓</div>
                    <div style={{fontFamily:'var(--fd)',fontSize:'22px',fontWeight:900,color:'#fff',marginBottom:'10px'}}>
                      Your Class Level is Not Set
                    </div>
                    <div style={{fontSize:'14px',color:'var(--muted)',marginBottom:'28px',lineHeight:1.8,maxWidth:'420px',margin:'0 auto 28px'}}>
                      To see your age-appropriate subjects and topics, please set your class level.
                      You can do this in your <strong style={{color:'var(--teal)'}}>Profile</strong> tab.
                    </div>
                    <div style={{display:'flex',gap:'12px',justifyContent:'center',flexWrap:'wrap'}}>
                      <button className="btn-t" onClick={()=>setTab('profile')}>
                        <i className="fa-solid fa-user-pen" /> Go to Profile →  Set Class Level
                      </button>
                    </div>
                    <div style={{marginTop:'28px',padding:'16px',background:'rgba(255,255,255,.04)',borderRadius:'12px',textAlign:'left'}}>
                      <div style={{fontSize:'12px',fontWeight:700,color:'var(--muted)',textTransform:'uppercase',letterSpacing:'.06em',marginBottom:'10px'}}>Quick Set</div>
                      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:'8px'}}>
                        {CLASS_LEVELS.map(c => (
                          <button
                            key={c.Class}
                            onClick={async () => {
                              // Save immediately to the sheet AND update local state
                              const r = await fetch('/api/student/profile', {
                                method: 'POST',
                                headers: {'Content-Type':'application/json'},
                                body: JSON.stringify({ studentId: profile.id, classLevel: c.Class }),
                              });
                              const data = await r.json().catch(() => ({}));
                              // Even if the API call fails, update local state so the UI
                              // still works — the server-side save can be retried later.
                              setProfile(p => {
                                const updated = { ...p, classLevel: c.Class };
                                try { localStorage.setItem('vedanta_profile', JSON.stringify(updated)); } catch {}
                                return updated;
                              });
                              if (!data.success) {
                                console.warn('[portal] Class level save failed, kept locally:', data.message);
                              }
                            }}
                            style={{padding:'10px 14px',borderRadius:'10px',border:'1px solid rgba(255,255,255,.12)',
                              background:'rgba(255,255,255,.04)',color:'rgba(255,255,255,.8)',cursor:'pointer',
                              fontFamily:'var(--fb)',fontWeight:700,fontSize:'13px',textAlign:'center',transition:'all .15s'}}
                            onMouseOver={e=>e.currentTarget.style.background='rgba(0,198,167,.12)'}
                            onMouseOut={e=>e.currentTarget.style.background='rgba(255,255,255,.04)'}
                          >
                            <div>{c.Label || c.Class}</div>
                            <div style={{fontSize:'11px',color:'var(--muted)',fontWeight:400}}>{c.Age}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {classLevelIsSet && (!activeAssignmentSubject ? (
                /* ── HOME VIEW: Filtered subject cards ── */
                <>
                  {/* ── Page header ── */}
                  <div className="main-top">
                    <div>
                      <div className="pg-h">{t('p_assignments_title')}</div>
                      <div className="pg-s">{filterLabel}</div>
                    </div>
                    {/* My Class badge — clicking resets filter to own class */}
                    <button
                      onClick={()=>setClassFilter(null)}
                      style={{flexShrink:0,background: !classFilter?'rgba(0,198,167,.18)':'rgba(255,255,255,.05)',
                        border:`1px solid ${!classFilter?'rgba(0,198,167,.4)':'rgba(255,255,255,.1)'}`,
                        borderRadius:'12px',padding:'8px 16px',textAlign:'center',cursor:'pointer',transition:'all .2s',fontFamily:'var(--fb)'}}
                    >
                      <div style={{fontSize:'11px',fontWeight:700,textTransform:'uppercase',letterSpacing:'.06em',color:!classFilter?'var(--teal)':'var(--muted)'}}>My Class</div>
                      <div style={{fontSize:'17px',fontWeight:900,color:!classFilter?'var(--teal)':'rgba(255,255,255,.6)',fontFamily:'var(--fd)'}}>{profile.classLevel}</div>
                      <div style={{fontSize:'11px',color:'var(--muted)'}}>{studentAgeGroup}</div>
                    </button>
                  </div>
                  <div className="content">

                    {/* ── CLASS FILTER PILLS ───────────────────────────────────
                        Row of pill buttons: My Class | Class 1 | Class 2 | … | All Topics
                        "My Class" is the default and is always pre-selected on login.
                        Additional classes can be toggled on/off individually.
                        "All Topics" shows every class at once.
                    ──────────────────────────────────────────────────────────── */}
                    <div style={{
                      display:'flex',flexWrap:'wrap',gap:'8px',alignItems:'center',
                      marginBottom:'20px',padding:'14px 16px',
                      background:'var(--surf)',border:'1px solid var(--border)',
                      borderRadius:'14px',
                    }}>
                      {/* "My Class" pill — default/reset */}
                      <button
                        onClick={()=>setClassFilter(null)}
                        style={{
                          padding:'6px 14px',borderRadius:'100px',fontFamily:'var(--fb)',
                          fontSize:'13px',fontWeight:700,cursor:'pointer',transition:'all .15s',
                          background: !classFilter ? 'var(--teal)' : 'rgba(255,255,255,.06)',
                          color:      !classFilter ? '#0a0f2c'     : 'rgba(255,255,255,.6)',
                          border:     !classFilter ? '1px solid var(--teal)' : '1px solid rgba(255,255,255,.1)',
                        }}
                      >
                        <i className="fa-solid fa-star" style={{marginRight:'5px',fontSize:'11px'}} />
                        My Class ({profile.classLevel})
                      </button>

                      {/* Divider */}
                      <div style={{width:'1px',height:'22px',background:'var(--border)',margin:'0 2px'}} />

                      {/* Individual class pills */}
                      {ALL_CLASSES.filter(cls=>cls!==profile.classLevel).map(cls=>{
                        const isSet = classFilter instanceof Set && classFilter.has(cls);
                        return (
                          <button
                            key={cls}
                            onClick={()=>{
                              if (classFilter === 'all') {
                                // Coming from "All" — start a fresh Set with just this class
                                setClassFilter(new Set([cls]));
                              } else if (!classFilter) {
                                // Coming from "My Class" default — switch fully to this
                                // class's questions. Own-class subjects must turn off
                                // completely here, not stay merged in alongside it.
                                setClassFilter(new Set([cls]));
                              } else {
                                const next = new Set(classFilter);
                                if (isSet) {
                                  next.delete(cls);
                                  // Nothing left selected → back to "My Class" default
                                  if (next.size === 0) setClassFilter(null);
                                  else setClassFilter(next);
                                } else {
                                  next.add(cls);
                                  setClassFilter(next);
                                }
                              }
                            }}
                            style={{
                              padding:'6px 14px',borderRadius:'100px',fontFamily:'var(--fb)',
                              fontSize:'13px',fontWeight:700,cursor:'pointer',transition:'all .15s',
                              background: isSet ? 'rgba(168,85,247,.18)' : 'rgba(255,255,255,.05)',
                              color:      isSet ? '#c084fc'               : 'rgba(255,255,255,.55)',
                              border:     isSet ? '1px solid rgba(168,85,247,.4)' : '1px solid rgba(255,255,255,.08)',
                            }}
                          >
                            {cls}
                          </button>
                        );
                      })}

                      {/* Divider */}
                      <div style={{width:'1px',height:'22px',background:'var(--border)',margin:'0 2px'}} />

                      {/* "All Topics" pill */}
                      <button
                        onClick={()=>setClassFilter(classFilter==='all' ? null : 'all')}
                        style={{
                          padding:'6px 14px',borderRadius:'100px',fontFamily:'var(--fb)',
                          fontSize:'13px',fontWeight:700,cursor:'pointer',transition:'all .15s',
                          background: classFilter==='all' ? 'rgba(245,166,35,.18)' : 'rgba(255,255,255,.05)',
                          color:      classFilter==='all' ? 'var(--accent)'         : 'rgba(255,255,255,.55)',
                          border:     classFilter==='all' ? '1px solid rgba(245,166,35,.35)' : '1px solid rgba(255,255,255,.08)',
                        }}
                      >
                        <i className="fa-solid fa-layer-group" style={{marginRight:'5px',fontSize:'11px'}} />
                        All Topics
                      </button>

                      {/* Active filter summary label */}
                      {classFilter && (
                        <div style={{marginLeft:'auto',fontSize:'12px',color:'var(--muted)',fontWeight:600,display:'flex',alignItems:'center',gap:'6px'}}>
                          <i className="fa-solid fa-filter" style={{fontSize:'11px'}} />
                          {classFilter==='all' ? 'All classes' : `${[...classFilter].sort().join(' + ')}`}
                          <button
                            onClick={()=>setClassFilter(null)}
                            style={{background:'none',border:'none',color:'var(--muted)',cursor:'pointer',padding:'2px 4px',fontSize:'12px',marginLeft:'2px'}}
                            title="Clear filter"
                          >✕</button>
                        </div>
                      )}
                    </div>

                    {/* ── PROGRESS SUMMARY STRIP ─────────────────────────────── */}
                    {(() => {
                      const totalTopics     = FILTERED_SUBJECTS.reduce((s,subj)=>s+allTopicsForSubjectKey(subj.Subject).length,0);
                      const completedTopics = FILTERED_SUBJECTS.reduce((s,subj)=>s+ageSubjectStats(subj.Subject).completed,0);
                      const pendingAsgns    = ASGN.filter(a=>['Not Started','In Progress','Overdue'].includes(a.Status)).length;
                      const overdueCnt      = ASGN.filter(a=>a.Status==='Overdue').length;
                      return (
                        <div className="asgn-summary-strip" style={{marginBottom:'20px'}}>
                          <div className="asgn-summary-cell">
                            <div className="asgn-summary-val" style={{color:'var(--teal)'}}>{FILTERED_SUBJECTS.length}</div>
                            <div className="asgn-summary-lbl">Subjects</div>
                          </div>
                          <div className="asgn-summary-cell">
                            <div className="asgn-summary-val" style={{color:'#fff'}}>{totalTopics}</div>
                            <div className="asgn-summary-lbl">Topics</div>
                          </div>
                          <div className="asgn-summary-cell">
                            <div className="asgn-summary-val" style={{color:'#22c55e'}}>{completedTopics}</div>
                            <div className="asgn-summary-lbl">Completed</div>
                          </div>
                          <div className="asgn-summary-cell">
                            <div className="asgn-summary-val" style={{color:overdueCnt>0?'#ef4444':'var(--accent)'}}>{pendingAsgns}</div>
                            <div className="asgn-summary-lbl">Pending</div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* ── RECOMMENDED FOCUS AREAS (only for own class) ─────── */}
                    {!classFilter && (() => {
                      const weakSubjects = ASGN_SUBJ.filter(subj => {
                        const stats = ageSubjectStats(subj.Subject);
                        return stats.attempted >= 5 && (stats.correct/stats.attempted) < 0.65;
                      });
                      if (!weakSubjects.length) return null;
                      return (
                        <div className="card" style={{borderColor:'rgba(245,166,35,.3)',marginBottom:'20px'}}>
                          <div className="card-t" style={{color:'var(--accent)'}}>
                            <i className="fa-solid fa-lightbulb" /> Recommended Focus Areas
                          </div>
                          <p style={{fontSize:'13px',color:'rgba(255,255,255,.6)',marginBottom:'14px',lineHeight:1.7}}>
                            Based on your quiz performance, extra practice is recommended in:
                          </p>
                          {weakSubjects.map(subj => {
                            const stats = ageSubjectStats(subj.Subject);
                            const acc = stats.attempted ? Math.round((stats.correct/stats.attempted)*100) : 0;
                            return (
                              <div key={subj.Subject} style={{display:'flex',alignItems:'center',gap:'12px',padding:'11px 0',borderBottom:'1px solid rgba(255,255,255,.06)'}}>
                                <div style={{width:'34px',height:'34px',borderRadius:'9px',background:`${subj['Color (Hex)']}22`,color:subj['Color (Hex)'],display:'flex',alignItems:'center',justifyContent:'center',fontSize:'14px',flexShrink:0}}>
                                  {subj.Emoji || <i className={`fa-solid ${subj['Icon (FontAwesome solid)']||'fa-book'}`} />}
                                </div>
                                <div style={{flex:1}}>
                                  <div style={{fontWeight:700,color:'#fff',fontSize:'14px'}}>{subj.Subject}</div>
                                  <div style={{fontSize:'12px',color:'rgba(255,255,255,.5)'}}>{stats.attempted} questions · {acc}% accuracy</div>
                                </div>
                                <button
                                  className="btn-t"
                                  style={{padding:'6px 12px',fontSize:'12px'}}
                                  onClick={()=>{setActiveAssignmentSubject(subj.Subject);setExpandedSubject(null);}}
                                >
                                  Practice
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {/* ── SUBJECT CARDS ─────────────────────────────────────── */}
                    <div className="sec-divider" style={{marginTop:0}}>
                      {!classFilter ? `Your Subjects — ${profile.classLevel}` : classFilter==='all' ? 'All Subjects (All Classes)' : `Subjects — ${[...classFilter].sort().join(', ')}`}
                    </div>

                    {FILTERED_SUBJECTS.map((subj) => {
                      const subjectName = subj.Subject;
                      const color       = subj['Color (Hex)'] || '#00c6a7';
                      const icon        = subj['Icon (FontAwesome solid)'] || 'fa-book';
                      const emoji       = subj.Emoji || '';
                      const stats       = ageSubjectStats(subjectName);
                      const isExpanded  = expandedSubject === subjectName;
                      const quizTopics  = topicsForSubjectKey(subjectName);

                      return (
                        <div key={subjectName} className="age-subj-card" style={{borderColor: isExpanded ? color+'44' : 'var(--border)'}}>
                          {/* Card header — always visible, click to expand */}
                          <div
                            className="age-subj-header"
                            onClick={() => setExpandedSubject(isExpanded ? null : subjectName)}
                            role="button" tabIndex={0}
                            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setExpandedSubject(isExpanded?null:subjectName);}}}
                          >
                            <div style={{display:'flex',alignItems:'center',gap:'14px',flex:1,minWidth:0}}>
                              <div className="age-subj-icon" style={{background:`${color}18`,color,flexShrink:0}}>
                                {emoji || <i className={`fa-solid ${icon}`} />}
                              </div>
                              <div style={{flex:1,minWidth:0}}>
                                <div style={{display:'flex',alignItems:'center',gap:'8px',flexWrap:'wrap'}}>
                                  <span className="age-subj-name">{subjectName}</span>
                                  {/* Class badge when the sheet has tagged this subject for a specific class */}
                                  {subj.Class && (
                                    <span style={{fontSize:'11px',fontWeight:700,padding:'2px 8px',borderRadius:'100px',
                                      background:'rgba(255,255,255,.06)',color:'var(--muted)',border:'1px solid rgba(255,255,255,.08)'}}>
                                      {subj.Class}
                                    </span>
                                  )}
                                </div>
                                <div style={{fontSize:'12px',color:'var(--muted)',marginTop:'2px'}}>{subj.Tagline}</div>
                              </div>
                            </div>
                            {/* Progress summary */}
                            <div style={{display:'flex',alignItems:'center',gap:'16px',flexShrink:0}}>
                              {stats.total > 0 && (
                                <div style={{textAlign:'right'}}>
                                  <div style={{fontSize:'18px',fontWeight:900,color:stats.pct>=75?'#22c55e':stats.pct>=40?'var(--accent)':'rgba(255,255,255,.6)',fontFamily:'var(--fd)'}}>{stats.pct}%</div>
                                  <div style={{fontSize:'11px',color:'var(--muted)'}}>{stats.completed}/{stats.total} topics</div>
                                </div>
                              )}
                              {/* Quick-open button (shown when collapsed) — only if there's
                                  at least one playable (not-yet-completed) topic. */}
                              {!isExpanded && quizTopics.length > 0 && (
                                <button
                                  className="btn-t"
                                  style={{padding:'6px 12px',fontSize:'12px',flexShrink:0}}
                                  onClick={e=>{e.stopPropagation();setActiveAssignmentSubject(subjectName);setExpandedSubject(null);}}
                                >
                                  Start <i className="fa-solid fa-arrow-right" style={{fontSize:'11px',marginLeft:'4px'}} />
                                </button>
                              )}
                              <i className={`fa-solid fa-chevron-${isExpanded?'up':'down'}`} style={{color:'var(--muted)',fontSize:'13px'}} />
                            </div>
                          </div>

                          {/* Progress bar — visible whenever this subject has any topics at
                              all (including fully completed ones), so a 100%-complete subject
                              still shows its progress rather than disappearing. */}
                          {stats.total > 0 && (
                            <div style={{padding:'0 20px 12px'}}>
                              <div style={{height:'5px',background:'rgba(255,255,255,.07)',borderRadius:'100px',overflow:'hidden'}}>
                                <div style={{height:'100%',width:`${stats.pct}%`,background:stats.pct>=75?'#22c55e':stats.pct>=40?'var(--accent)':color,borderRadius:'100px',transition:'width .6s ease'}} />
                              </div>
                              <div style={{display:'flex',justifyContent:'space-between',marginTop:'4px',fontSize:'11px',color:'var(--muted)'}}>
                                <span>✓ {stats.completed} Completed</span>
                                <span>○ {stats.remaining} Remaining</span>
                              </div>
                            </div>
                          )}

                          {/* Expanded content */}
                          {isExpanded && (
                            <div className="age-subj-expanded">
                              <div style={{padding:'0 20px 6px',borderTop:'1px solid rgba(255,255,255,.06)',marginTop:'4px'}}>

                                {quizTopics.length === 0 ? (
                                  stats.total > 0 ? (
                                    // Issue 3: all topics in this subject are completed (and no new
                                    // questions have been added since) — direct the student to the
                                    // Completed Topics tab rather than implying there's no content.
                                    <div style={{textAlign:'center',padding:'24px 0'}}>
                                      <div style={{fontSize:'32px',marginBottom:'10px'}}>🎉</div>
                                      <div style={{fontWeight:700,color:'#fff',marginBottom:'6px'}}>All {subjectName} topics completed!</div>
                                      <div style={{fontSize:'13px',color:'var(--muted)',lineHeight:1.7}}>
                                        Great work — find your finished topics, scores, and time taken in the <strong>Completed Topics</strong> tab. New topics will appear here as soon as your teacher adds them.
                                      </div>
                                    </div>
                                  ) : (
                                    <div style={{textAlign:'center',padding:'24px 0'}}>
                                      <div style={{fontSize:'32px',marginBottom:'10px'}}>🚧</div>
                                      <div style={{fontWeight:700,color:'#fff',marginBottom:'6px'}}>Content Coming Soon</div>
                                      <div style={{fontSize:'13px',color:'var(--muted)',lineHeight:1.7}}>
                                        Your teacher will add {subjectName} topics shortly.
                                      </div>
                                    </div>
                                  )
                                ) : (
                                  <>
                                    {/* Topic list — each row is one Learning Module from the sheet */}
                                    <div style={{marginTop:'14px'}}>
                                      <div style={{fontSize:'11px',fontWeight:700,textTransform:'uppercase',letterSpacing:'.06em',color:'var(--muted)',marginBottom:'10px'}}>
                                        Topics ({quizTopics.length})
                                      </div>
                                      {quizTopics.map((module) => {
                                        const mid       = module['Module ID'];
                                        const modDone   = !!learnProgress[mid]?.completedAt;
                                        const stepsCount = stepsFor(mid).length;
                                        const subs = subtopicsFor(module);
                                        return (
                                          <div key={mid} style={{marginBottom:'8px',borderRadius:'10px',border:'1px solid rgba(255,255,255,.06)',overflow:'hidden'}}>
                                            <div
                                              style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'10px 14px',background:'rgba(255,255,255,.03)',cursor:'pointer'}}
                                              onClick={()=>{ setActiveAssignmentSubject(subjectName); setActiveModuleId(mid); setExpandedSubject(null); }}
                                            >
                                              <div style={{display:'flex',alignItems:'center',gap:'9px'}}>
                                                <i className="fa-solid fa-folder-open" style={{color,fontSize:'12px'}} />
                                                <span style={{fontWeight:700,color:'rgba(255,255,255,.85)',fontSize:'13px'}}>{module.Title}</span>
                                                {stepsCount > 0 && <span style={{fontSize:'11px',padding:'1px 7px',borderRadius:'100px',background:`${color}22`,color,fontWeight:700}}>{stepsCount} step{stepsCount!==1?'s':''}</span>}
                                              </div>
                                              <div style={{display:'flex',alignItems:'center',gap:'8px'}}>
                                                {modDone && <i className="fa-solid fa-circle-check" style={{color:'#22c55e',fontSize:'13px'}} />}
                                                <i className="fa-solid fa-chevron-right" style={{color:'var(--muted)',fontSize:'11px'}} />
                                              </div>
                                            </div>
                                            {/* Subtopics pills (from Subtopics column in sheet) */}
                                            {subs.length > 0 && (
                                              <div style={{display:'flex',flexWrap:'wrap',gap:'5px',padding:'8px 14px 10px'}}>
                                                {subs.map((st,sti)=>(
                                                  <span key={sti} style={{fontSize:'11px',padding:'2px 9px',background:'rgba(255,255,255,.04)',borderRadius:'100px',color:'var(--muted)',border:'1px solid rgba(255,255,255,.06)'}}>{st}</span>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                    {/* Open all lessons button */}
                                    <div style={{textAlign:'center',padding:'12px 0 6px'}}>
                                      <button
                                        className="btn-t"
                                        style={{fontSize:'13px',padding:'9px 20px'}}
                                        onClick={()=>{setActiveAssignmentSubject(subjectName);setExpandedSubject(null);}}
                                      >
                                        <i className="fa-solid fa-book-open" style={{marginRight:'6px'}} />
                                        Open All {subjectName} Lessons
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* ── PENDING ASSIGNMENTS (compact, collapsible) ─────────── */}
                    {ASGN.filter(a=>['Not Started','In Progress','Overdue'].includes(a.Status)).length > 0 && (
                      <div className="card" style={{marginTop:'8px',marginBottom:'20px',borderColor:'rgba(245,166,35,.2)'}}>
                        <div className="card-t" style={{cursor:'pointer'}}
                          onClick={()=>setExpandedSubject(expandedSubject==='__asgn__'?null:'__asgn__')}>
                          <span><i className="fa-solid fa-list-check" style={{marginRight:'6px'}} />
                          Pending Assignments ({ASGN.filter(a=>['Not Started','In Progress','Overdue'].includes(a.Status)).length})</span>
                          <i className={`fa-solid fa-chevron-${expandedSubject==='__asgn__'?'up':'down'}`} style={{marginLeft:'auto',color:'var(--muted)',fontSize:'12px'}} />
                        </div>
                        {expandedSubject==='__asgn__' && ASGN.filter(a=>['Not Started','In Progress','Overdue'].includes(a.Status)).map(a => {
                          const statusMeta = {
                            'Overdue':     {cls:'overdue',   label:'⚠ Overdue',   dot:'#ef4444'},
                            'Not Started': {cls:'pending',   label:'Not Started', dot:'rgba(255,255,255,.3)'},
                            'In Progress': {cls:'inprogress',label:'In Progress', dot:'var(--accent)'},
                          };
                          const sm = statusMeta[a.Status] || statusMeta['Not Started'];
                          const dueStr = a.DueDate || a['Due Date'] || '';
                          const daysAway = dueStr ? Math.ceil((new Date(dueStr)-new Date())/86400000) : null;
                          const dueColor = a.Status==='Overdue'?'#ef4444':daysAway<=1?'#f97316':daysAway<=3?'var(--accent)':'var(--muted)';
                          return (
                            <div key={a['Assignment ID']||Math.random()} className="asgn-item asgn-item-v2">
                              <div className="asgn-dot" style={{background:sm.dot}} />
                              <div className="asgn-body" style={{flex:1}}>
                                <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:'8px',flexWrap:'wrap'}}>
                                  <div>
                                    <div className="asgn-title">{a.Title}</div>
                                    <div className="asgn-meta">
                                      {a.Subject}
                                      {dueStr && <> · <span style={{color:dueColor,fontWeight:600}}>Due {dueStr}</span></>}
                                    </div>
                                  </div>
                                  <span className={`asgn-badge ${sm.cls}`}>{sm.label}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        {expandedSubject!=='__asgn__' && (
                          <div style={{fontSize:'12px',color:'var(--muted)',padding:'2px 0 8px',display:'flex',gap:'12px',flexWrap:'wrap'}}>
                            {ASGN.filter(a=>a.Status==='Overdue').length>0 && <span style={{color:'#ef4444',fontWeight:700}}><i className="fa-solid fa-circle-exclamation" style={{marginRight:'4px'}} />{ASGN.filter(a=>a.Status==='Overdue').length} Overdue</span>}
                            {ASGN.filter(a=>a.Status==='In Progress').length>0 && <span style={{color:'var(--accent)',fontWeight:700}}><i className="fa-solid fa-spinner" style={{marginRight:'4px'}} />{ASGN.filter(a=>a.Status==='In Progress').length} In Progress</span>}
                            {ASGN.filter(a=>a.Status==='Not Started').length>0 && <span style={{color:'rgba(255,255,255,.5)',fontWeight:600}}>{ASGN.filter(a=>a.Status==='Not Started').length} Not Started</span>}
                          </div>
                        )}
                      </div>
                    )}

                    {/* ── HOMEWORK SUBMISSION ─────────────────────────────────── */}
                    <div className="card">
                      <div className="card-t"><i className="fa-solid fa-cloud-arrow-up" /> {t('p_submit_homework')}</div>
                      <label className="upload-zone" htmlFor="hwFile">
                        <div style={{fontSize:'30px',color:'var(--muted)',marginBottom:'10px'}}><i className="fa-solid fa-cloud-arrow-up" /></div>
                        <p style={{fontSize:'14px',color:'rgba(255,255,255,.6)',marginBottom:'6px'}}>{S.UploadZonePrimary}</p>
                        <p style={{fontSize:'12px',color:'var(--muted)'}}>{S.UploadZoneSub}</p>
                      </label>
                      <input id="hwFile" type="file" style={{display:'none'}} onChange={e=>{setUploadName(e.target.files[0]?.name||'');setUploadDone(false);}} />
                      {uploadName && <p style={{fontSize:'13px',color:'var(--teal)',marginTop:'12px',fontWeight:600}}><i className="fa-solid fa-paperclip" /> {uploadName}</p>}
                      <div style={{textAlign:'center',marginTop:'16px'}}>
                        <button className="btn-t" onClick={()=>{ if(!uploadName){alert(S.UploadValidationError);return;} setUploadDone(true); }}>
                          <i className="fa-solid fa-paper-plane" /> {t('p_submit_assignment')}
                        </button>
                      </div>
                      {uploadDone && <div style={{background:'rgba(34,197,94,.1)',border:'1px solid rgba(34,197,94,.2)',color:'#4ade80',borderRadius:'10px',padding:'13px',fontSize:'13px',fontWeight:600,marginTop:'14px',textAlign:'center'}}>✅ {uploadMsg}</div>}
                    </div>
                  </div>
                </>
              ) : !activeModuleId ? (
                /* ── STEP 2: Topic grid, filtered to the chosen subject ── */
                <div className="content">
                  <div className="asgn-breadcrumb">
                    <span className="asgn-crumb" onClick={()=>{setActiveAssignmentSubject(null);setActiveModuleId(null);setExpandedSubject(null);}}>{t('p_breadcrumb_assignments')}</span>
                    <i className="fa-solid fa-chevron-right asgn-crumb-sep" />
                    <span className="asgn-crumb-current">{activeAssignmentSubject}</span>
                  </div>
                  <button className="lp-back" onClick={()=>setActiveAssignmentSubject(null)}><i className="fa-solid fa-arrow-left" /> Back to Subjects</button>
                  <div className="sec-divider" style={{marginTop:0}}>{activeAssignmentSubject} {t('p_topics_suffix')}</div>
                  <LearningModulesGrid modules={topicsForSubjectKey(activeAssignmentSubject)} stepsFor={stepsFor} progressMap={learnProgress} onOpen={setActiveModuleId} t={t} />
                </div>
              ) : (
                /* ── STEP 3: Introduction → Progressive Learning → Completion ── */
                <>
                  <div className="asgn-breadcrumb">
                    <span className="asgn-crumb" onClick={()=>{setActiveAssignmentSubject(null);setActiveModuleId(null);setExpandedSubject(null);}}>{t('p_breadcrumb_assignments')}</span>
                    <i className="fa-solid fa-chevron-right asgn-crumb-sep" />
                    <span className="asgn-crumb" onClick={()=>setActiveModuleId(null)}>{activeAssignmentSubject}</span>
                    <i className="fa-solid fa-chevron-right asgn-crumb-sep" />
                    <span className="asgn-crumb-current">{(ASSIGN_LMOD.find(m=>m['Module ID']===activeModuleId) || chapterModuleMetaCache[activeModuleId])?.Title}</span>
                    <button className={`asgn-share-btn${shareCopied?' copied':''}`} onClick={copyPublicQuizLink} title="Copy a link anyone can open — no account needed">
                      <i className={`fa-solid ${shareCopied ? 'fa-check' : 'fa-share-nodes'}`} /> {shareCopied ? 'Copied!' : 'Share'}
                    </button>
                  </div>
                  {(() => {
                    const fullSteps = chapterStepsCache[activeModuleId];
                    if (!fullSteps && chapterStepsLoading === activeModuleId) {
                      return <div className="content"><div className="card" style={{textAlign:'center'}}>Loading questions…</div></div>;
                    }
                    if (!fullSteps && chapterStepsError === activeModuleId) {
                      return (
                        <div className="content">
                          <div className="card" style={{textAlign:'center',borderColor:'rgba(239,68,68,.25)'}}>
                            <i className="fa-solid fa-triangle-exclamation" style={{fontSize:'24px',color:'#f87171',marginBottom:'10px',display:'block'}} />
                            Couldn't load this chapter's questions. <button className="lp-back" onClick={()=>loadChapterSteps(moduleClassOverrides[activeModuleId] || profile.classLevel, activeAssignmentSubject, activeModuleId)}>Try again</button>
                          </div>
                        </div>
                      );
                    }
                    if (!fullSteps) return null; // effect hasn't kicked off the fetch yet
                    if (tab === 'qpapers') return <ExamPlayer key={activeModuleId} module={ASSIGN_LMOD.find(m=>m['Module ID']===activeModuleId) || chapterModuleMetaCache[activeModuleId]} steps={fullSteps} studentId={profile.id} onExit={()=>setActiveModuleId(null)} shared={shareCopied} onShare={()=>copyLink(`${window.location.origin}/quiz?${new URLSearchParams({ mode:'paper', moduleId:activeModuleId||'', subject:activeAssignmentSubject||'', classLevel:profile.classLevel||'' })}`, ()=>{ setShareCopied(true); setTimeout(()=>setShareCopied(false),1800); })} />;
                  return (
                      <LearningModulePlayer
                        key={activeModuleId}
                        module={ASSIGN_LMOD.find(m=>m['Module ID']===activeModuleId) || chapterModuleMetaCache[activeModuleId]}
                        steps={fullSteps.filter(x => !/^fillin/.test(String(x['Question Type']||'').toLowerCase().replace(/[\s_-]/g,'')) || x['Option A'])}
                        progress={learnProgress[activeModuleId]}
                        onSave={patch=>saveLearnProgress(activeModuleId, patch)}
                        onAnswer={recordAnswer}
                        onExit={()=>setActiveModuleId(null)}
                        backLabel={`${t('p_back_to')} ${activeAssignmentSubject} ${t('p_topics_suffix')}`}
                        soundConfig={cfg.config || {}}
                        timerConfig={cfg.config || {}}
                        profile={profile}
                        t={t}
                      />
                    );
                  })()}
                </>
              ))}
            </>
  );
}
