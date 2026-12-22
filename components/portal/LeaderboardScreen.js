
export default function LeaderboardScreen({ t, lbDays, dailyLeaderboard, setLbDays, dailyLeaderboardLoading, SK, profile, leaderboardLoading, leaderboard, ASGN_SUBJ, weightedLeaderboardLoading, weightedLeaderboard }) {
  return (
    <>
              <div className="main-top"><div><div className="pg-h">{t('p_leaderboard_title')}</div><div className="pg-s">{t('p_leaderboard_subtitle')}</div></div></div>
              <div className="content">

                {/* ── TIME FILTER PILLS ───────────────────────────────────── */}
                {/* Rows are fetched already-aggregated for the selected window
                    (see the fetch effects above) — points, unique-question
                    counts and accuracy are all computed server-side per
                    ?days=, so nothing here re-filters or re-derives them. */}
                {(() => {
                  const opts = [
                    { days:1,   label:'Today'    },
                    { days:7,   label:'7 Days'   },
                    { days:30,  label:'30 Days'  },
                    { days:90,  label:'3 Months' },
                    { days:0,   label:'All Time' },
                  ];
                  const periodLabel = lbDays===0?'All time':lbDays===1?'Today':`Last ${lbDays} days`;

                  // ── TODAY'S ACTIVITY — always days=1, independent of the
                  // Period pills, from the dedicated dailyLeaderboard fetch.
                  const dailyRows = dailyLeaderboard.overall
                    .slice()
                    .sort((a,b) => b.pointsScored - a.pointsScored)
                    .slice(0, 20);
                  const todayStr = new Date().toISOString().slice(0,10);

                  return (
                    <>
                      {/* Time filter pills */}
                      <div className="lb-filter-row" style={{marginBottom:'20px'}}>
                        <span style={{fontSize:'11px',fontWeight:700,textTransform:'uppercase',letterSpacing:'.08em',color:'var(--muted)',alignSelf:'center',marginRight:'4px'}}>Period:</span>
                        {opts.map(o => (
                          <button key={o.days} className={`lb-pill${lbDays===o.days?' active':''}`} onClick={()=>setLbDays(o.days)}>
                            {o.label}
                          </button>
                        ))}
                      </div>

                      {/* ── TODAY'S ACTIVITY — POINTS SCORED ── */}
                      <div className="card" style={{marginBottom:'22px'}}>
                        <div className="card-t">
                          <i className="fa-solid fa-bolt" style={{color:'#f5a623'}} /> Today's Activity — Points Scored
                          <span style={{marginLeft:'auto',fontSize:'11px',fontWeight:400,color:'var(--muted)'}}>{todayStr}</span>
                        </div>
                        {dailyLeaderboardLoading ? (
                          <>{[1,2,3].map(i=><div key={i} style={{marginBottom:'8px'}}><SK h="40px" /></div>)}</>
                        ) : !dailyRows.length ? (
                          <div style={{textAlign:'center',color:'var(--muted)',fontSize:'13px',padding:'18px 0'}}>
                            No activity recorded today yet — be the first! 🚀
                          </div>
                        ) : (
                          <>
                            {dailyRows.slice(0,10).map((row,i) => {
                              const rank = i+1;
                              const isMe = row.studentId === profile.id;
                              return (
                                <div key={row.studentId} className={`daily-row${isMe?' me':''}`}>
                                  <div className={`daily-rank${rank<=3?` top${rank}`:''}`}>
                                    {rank<=3 ? <i className="fa-solid fa-bolt" /> : rank}
                                  </div>
                                  <div className="daily-name">
                                    {row.studentName}
                                    {isMe && <span style={{color:'var(--accent)',fontWeight:800,marginLeft:'6px'}}>(You)</span>}
                                  </div>
                                  <div className="daily-stats">
                                    <span style={{fontWeight:700,color:isMe?'var(--accent)':'rgba(255,255,255,.75)'}}>
                                      {row.pointsScored} pts
                                    </span>
                                    <span style={{color:'var(--teal)',fontWeight:700}}>
                                      {row.accuracy}% acc
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </>
                        )}
                      </div>

                      {/* ── OVERALL RANKING (server-filtered by Period) ── */}
                      <div className="card" style={{marginBottom:'22px'}}>
                        <div className="card-t">
                          <i className="fa-solid fa-trophy" /> {t('p_overall_ranking')}
                          <span style={{marginLeft:'auto',fontSize:'11px',fontWeight:400,color:'var(--muted)'}}>
                            {periodLabel}
                          </span>
                        </div>
                        {leaderboardLoading ? (
                          <>{[1,2,3].map(i=><div key={i} style={{marginBottom:'10px'}}><SK h="44px" /></div>)}</>
                        ) : !leaderboard.overall.length ? (
                          <div style={{textAlign:'center',color:'var(--muted)',fontSize:'13px',padding:'20px 0'}}>
                            No activity in this period. Try "All Time" to see all rankings.
                          </div>
                        ) : (
                          <div className="lb-list">
                            {leaderboard.overall.slice(0,20).map((row,i)=>{
                              const rank = i+1;
                              const isMe = row.studentId === profile.id;
                              return (
                                <div key={row.studentId} className={`lb-row${isMe?' me':''}`}>
                                  <div className={`lb-rank${rank<=3?` top${rank}`:''}`}>{rank<=3 ? <i className="fa-solid fa-trophy" /> : rank}</div>
                                  <div className="lb-name">{row.studentName}{isMe && <span className="lb-you">{t('p_you_suffix')}</span>}</div>
                                  <div className="lb-stats">
                                    <span className="lb-correct">{row.pointsScored} pts</span>
                                    <span className="lb-acc">{row.accuracy}% {t('p_accuracy')}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* ── SUBJECT CHAMPIONS (server-filtered by Period) ── */}
                      <div className="sec-divider" style={{marginTop:0}}>
                        {t('p_subject_champions')}
                        <span style={{marginLeft:'8px',fontWeight:400,fontSize:'11px',color:'var(--muted)'}}>
                          {periodLabel}
                        </span>
                      </div>
                      {leaderboardLoading ? (
                        <div className="card"><SK h="80px" /></div>
                      ) : !Object.keys(leaderboard.bySubject).length ? (
                        <div className="card" style={{textAlign:'center',color:'var(--muted)',fontSize:'13px'}}>{t('p_no_subject_rankings')}</div>
                      ) : (
                        <div className="lb-subj-grid">
                          {Object.entries(leaderboard.bySubject).map(([subject, rows]) => {
                            const champ = rows[0];
                            const subjMeta = ASGN_SUBJ.find(s=>s.SubjectEN===subject) || ASGN_SUBJ.find(s=>s.Subject===subject);
                            const subjectDisplay = subjMeta?.Subject || subject;
                            return (
                              <div key={subject} className="card lb-subj-card">
                                <div className="card-t"><i className={`fa-solid ${subjMeta?.['Icon (FontAwesome solid)']||'fa-medal'}`} style={{color:subjMeta?.['Color (Hex)']}} /> {subjectDisplay} {t('p_champion')}</div>
                                {champ ? (
                                  <>
                                    <div className="lb-champ-name">{champ.studentName}</div>
                                    <div className="lb-champ-stats">{champ.pointsScored} pts · {champ.accuracy}% {t('p_accuracy')}</div>
                                    {rows.length>1 && (
                                      <div className="lb-runner-ups">
                                        {rows.slice(1,4).map((r,ri)=>(
                                          <div key={r.studentId} className="lb-runner-row">
                                            <span>{ri+2}. {r.studentName}{r.studentId===profile.id?t('p_you_suffix'):''}</span>
                                            <span>{r.pointsScored} pts</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  <div style={{color:'var(--muted)',fontSize:'13px'}}>
                                    {lbDays > 0 ? `No activity in the last ${lbDays} day${lbDays===1?'':'s'}` : t('p_no_attempts_yet')}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* ── WEIGHTED LEADERBOARD (assignment-scoped, accuracy-ranked) ── */}
                      <div className="sec-divider">
                        Weighted Leaderboard
                        <span style={{marginLeft:'8px',fontWeight:400,fontSize:'11px',color:'var(--muted)'}}>
                          Assigned questions only · min. 50 unique attempted · {periodLabel} · ranked by accuracy
                        </span>
                      </div>
                      <div className="card" style={{marginBottom:'22px'}}>
                        <div className="card-t">
                          <i className="fa-solid fa-star" style={{color:'#f5a623'}} /> Weighted Ranking
                        </div>
                        {weightedLeaderboardLoading ? (
                          <>{[1,2,3].map(i=><div key={i} style={{marginBottom:'10px'}}><SK h="44px" /></div>)}</>
                        ) : !weightedLeaderboard.overall.length ? (
                          <div style={{textAlign:'center',color:'var(--muted)',fontSize:'13px',padding:'20px 0'}}>
                            No students have answered at least 50 unique assigned questions in this period.
                          </div>
                        ) : (
                          <div className="lb-list">
                            {weightedLeaderboard.overall.slice(0,20).map((row,i)=>{
                              const rank = i+1;
                              const isMe = row.studentId === profile.id;
                              return (
                                <div key={row.studentId} className={`lb-row${isMe?' me':''}`}>
                                  <div className={`lb-rank${rank<=3?` top${rank}`:''}`}>{rank<=3 ? <i className="fa-solid fa-star" /> : rank}</div>
                                  <div className="lb-name">{row.studentName}{isMe && <span className="lb-you">{t('p_you_suffix')}</span>}</div>
                                  <div className="lb-stats">
                                    <span className="lb-correct">{row.pointsScored} pts · {row.attempted} unique assigned</span>
                                    <span className="lb-acc">{row.accuracy}% {t('p_accuracy')}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {!weightedLeaderboardLoading && Object.keys(weightedLeaderboard.bySubject).length > 0 && (
                        <div className="lb-subj-grid">
                          {Object.entries(weightedLeaderboard.bySubject).map(([subject, rows]) => {
                            const champ = rows[0];
                            const subjMeta = ASGN_SUBJ.find(s=>s.SubjectEN===subject) || ASGN_SUBJ.find(s=>s.Subject===subject);
                            const subjectDisplay = subjMeta?.Subject || subject;
                            return (
                              <div key={subject} className="card lb-subj-card">
                                <div className="card-t"><i className={`fa-solid ${subjMeta?.['Icon (FontAwesome solid)']||'fa-star'}`} style={{color:subjMeta?.['Color (Hex)']}} /> {subjectDisplay} — Weighted Champion</div>
                                <div className="lb-champ-name">{champ.studentName}</div>
                                <div className="lb-champ-stats">{champ.accuracy}% {t('p_accuracy')} · {champ.pointsScored} pts ({champ.attempted} unique assigned)</div>
                                {rows.length>1 && (
                                  <div className="lb-runner-ups">
                                    {rows.slice(1,4).map((r,ri)=>(
                                      <div key={r.studentId} className="lb-runner-row">
                                        <span>{ri+2}. {r.studentName}{r.studentId===profile.id?t('p_you_suffix'):''}</span>
                                        <span>{r.accuracy}%</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </>
  );
}
