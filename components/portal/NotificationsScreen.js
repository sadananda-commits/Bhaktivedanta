
export default function NotificationsScreen({ t, unreadCount, setNotifs, notifs, notifStyle }) {
  return (
    <>
              <div className="main-top">
                <div><div className="pg-h">{t('p_notifications_title')}</div><div className="pg-s">{unreadCount} {unreadCount===1?t('p_unread_messages_one'):t('p_unread_messages_many')}</div></div>
                {unreadCount>0 && <button className="btn-outline" onClick={()=>setNotifs(n=>n.map(x=>({...x,Unread:false})))}><i className="fa-solid fa-check-double" /> {t('p_mark_all_read')}</button>}
              </div>
              <div className="content">
                <div className="card">
                  {notifs.map((n,i)=>{
                    const ns=notifStyle(n.Type);
                    return (
                      <div key={i} className={`notif-item${n.Unread?' unread':''}`}>
                        <div className="notif-ic" style={{background:ns.bg,color:ns.cl}}><i className={`fa-solid ${n.Icon}`} /></div>
                        <div style={{flex:1}}>
                          <div className="notif-title">{n.Title}</div>
                          <div className="notif-body">{n.Body}</div>
                          <div className="notif-time">{n.Timestamp}</div>
                        </div>
                        {n.Unread && <div className="unread-dot" />}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
  );
}
