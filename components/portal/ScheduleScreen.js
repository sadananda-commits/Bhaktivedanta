
export default function ScheduleScreen({ t, SCHED }) {
  return (
    <>
              <div className="main-top"><div><div className="pg-h">{t('p_schedule_title')}</div><div className="pg-s">{t('p_schedule_subtitle')}</div></div></div>
              <div className="content">
                <div className="card">
                  <div className="card-t"><i className="fa-solid fa-calendar-days" /> {t('p_schedule_card_title')}</div>
                  {SCHED.map((u,i)=>(
                    <div key={i} className="sch-item">
                      <div className="sch-color" style={{background:u['Color (Hex)']}} />
                      <div className="sch-body"><div className="sch-subj">{u.Subject}</div><div className="sch-meta"><i className="fa-solid fa-user" style={{fontSize:'11px',marginRight:4}} />{u.Teacher}</div></div>
                      <div className="sch-right">
                        <div className="sch-time">{u.Time}</div><div className="sch-date">{u.Date}</div>
                        <span style={{fontSize:'11px',fontWeight:700,padding:'2px 8px',borderRadius:'100px',marginTop:4,display:'inline-block',
                          background:u.Mode==='Physical'?'rgba(34,197,94,.12)':u.Mode==='Online'?'rgba(59,130,246,.12)':'rgba(168,85,247,.12)',
                          color:u.Mode==='Physical'?'#4ade80':u.Mode==='Online'?'#60a5fa':'#c084fc'}}>{t(`sched_mode_${u.Mode.toLowerCase()}`)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
  );
}
