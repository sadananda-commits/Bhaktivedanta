
export default function ProfileScreen({ t, setProfileEdit, profileEdit, profile, S, CLASS_LEVELS, PFIELDS, saving, setSaving, setProfile }) {
  return (
    <>
              <div className="main-top">
                <div><div className="pg-h">{t('p_profile_title')}</div><div className="pg-s">{t('p_profile_subtitle')}</div></div>
                <button className="btn-outline" onClick={()=>setProfileEdit(!profileEdit)}>
                  <i className={`fa-solid ${profileEdit?'fa-xmark':'fa-pen'}`} /> {profileEdit?t('p_cancel'):t('p_edit_profile')}
                </button>
              </div>
              <div className="content">
                {/* ── Account details card ── */}
                <div className="card" style={{marginBottom:'20px'}}>
                  <div style={{display:'flex',alignItems:'center',gap:'20px',marginBottom:'28px',paddingBottom:'20px',borderBottom:'1px solid var(--border)'}}>
                    <div style={{width:'72px',height:'72px',borderRadius:'20px',background:'linear-gradient(135deg,var(--teal),#0099cc)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'28px',color:'#fff',flexShrink:0}}>
                      <i className="fa-solid fa-user-graduate" />
                    </div>
                    <div>
                      <div style={{fontFamily:'var(--fd)',fontSize:'22px',fontWeight:900,color:'#fff',marginBottom:'4px'}}>{profile.name}</div>
                      <div style={{fontSize:'13px',color:'var(--muted)',marginBottom:'6px'}}>{profile.id} · {profile.classLevel}</div>
                      <div style={{display:'inline-flex',alignItems:'center',gap:'6px',fontSize:'12px',fontWeight:700,padding:'4px 12px',borderRadius:'100px',background:'rgba(0,198,167,.1)',color:'var(--teal)',border:'1px solid rgba(0,198,167,.2)'}}>
                        <i className="fa-solid fa-circle" style={{fontSize:'11px'}} /> {S.EnrolmentStatus} {t('p_student_suffix')}
                      </div>
                    </div>
                  </div>
                  <div className="card-t"><i className="fa-solid fa-id-card" /> {t('p_account_details')}</div>

                  {/* Profile fields — controlled inputs when editing */}
                  {profileEdit ? (
                    <div>
                      <div className="prof-g">
                        {/* Class Level dropdown */}
                        <div className="prof-field">
                          <span className="prof-label">Class Level</span>
                         <select
  id="pf-ClassLevel"
  defaultValue={profile.classLevel}
  className="prof-inp"
>
  {CLASS_LEVELS.map(c => (
    <option key={c.Class} value={c.Class}>
      {c.Label || c.Class}{c.Age ? ` (${c.Age})` : ''}
    </option>
  ))}
</select>
                        </div>
                        {/* Email */}
                        <div className="prof-field">
                          <span className="prof-label">Email</span>
                          <input id="pf-Email" type="email" className="prof-inp"
                            defaultValue={PFIELDS.find(f=>f['Field Key']==='email')?.Value||''}
                            placeholder="email@example.com" />
                        </div>
                        {/* Phone */}
                        <div className="prof-field">
                          <span className="prof-label">Phone</span>
                          <input id="pf-Phone" type="tel" className="prof-inp"
                            defaultValue={PFIELDS.find(f=>f['Field Key']==='phone')?.Value||''}
                            placeholder="+91 98765 43210" />
                        </div>
                        {/* Address */}
                        <div className="prof-field">
                          <span className="prof-label">Address</span>
                          <input id="pf-Address" className="prof-inp"
                            defaultValue={PFIELDS.find(f=>f['Field Key']==='address')?.Value||''}
                            placeholder="Your address" />
                        </div>
                      </div>
                      <div style={{marginTop:'20px',display:'flex',gap:'10px',flexWrap:'wrap'}}>
                        <button
                          className="btn-t"
                          disabled={saving==='profile'}
                          onClick={async () => {
                            const classLevelEl = document.getElementById('pf-ClassLevel');
                            const emailEl      = document.getElementById('pf-Email');
                            const phoneEl      = document.getElementById('pf-Phone');
                            const addressEl    = document.getElementById('pf-Address');
                            const updates = {
                              studentId:  profile.id,
                              classLevel: classLevelEl?.value,
                              email:      emailEl?.value,
                              phone:      phoneEl?.value,
                              address:    addressEl?.value,
                            };
                            setSaving('profile');
                            try {
                              const r = await fetch('/api/student/profile', {
                                method:  'POST',
                                headers: {'Content-Type':'application/json'},
                                body:    JSON.stringify(updates),
                              });
                              const data = await r.json();
                              if (data.success) {
                                // Update React state AND localStorage immediately
                                const newClass = classLevelEl?.value;
                                setProfile(p => {
                                  const updated = { ...p, classLevel: newClass || p.classLevel };
                                  try { localStorage.setItem('vedanta_profile', JSON.stringify(updated)); } catch {}
                                  return updated;
                                });
                                setProfileEdit(false);
                                alert('Profile saved successfully!');
                              } else {
                                alert('Save failed: ' + (data.message || 'Unknown error'));
                              }
                            } catch (err) {
                              alert('Save failed: ' + err.message);
                            } finally {
                              setSaving(null);
                            }
                          }}
                        >
                          {saving==='profile'
                            ? <><i className="fa-solid fa-circle-notch fa-spin" /> Saving…</>
                            : <><i className="fa-solid fa-check" /> {t('p_save_changes')}</>}
                        </button>
                        <button className="btn-outline" style={{padding:'11px 18px'}} onClick={()=>setProfileEdit(false)}>
                          <i className="fa-solid fa-xmark" /> {t('p_cancel')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Read-only display */
                    <div className="prof-g">
                      <div className="prof-field"><span className="prof-label">{t('p_full_name')}</span><span className="prof-val">{profile.name}</span></div>
                      <div className="prof-field"><span className="prof-label">{t('p_student_id')}</span><span className="prof-val">{profile.id}</span></div>
                      <div className="prof-field"><span className="prof-label">Class Level</span><span className="prof-val">{profile.classLevel}</span></div>
                      {PFIELDS.filter(f=>f.Visible!==false&&f['Field Key']!=='class_level').map((f,i)=>(
                        <div key={i} className="prof-field">
                          <span className="prof-label">{f.Label}</span>
                          <span className="prof-val">{f.Value||'—'}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* ── Password change card ── */}
                <div className="card">
                  <div className="card-t"><i className="fa-solid fa-lock" /> {t('p_change_password')}</div>
                  <div className="prof-g">
                    <div className="prof-field">
                      <span className="prof-label">{t('p_current_password')}</span>
                      <input id="pw-current" type="password" className="prof-inp" placeholder="••••••••" />
                    </div>
                    <div className="prof-field">
                      <span className="prof-label">{t('p_new_password')}</span>
                      <input id="pw-new" type="password" className="prof-inp" placeholder="Min. 6 characters" />
                    </div>
                    <div className="prof-field">
                      <span className="prof-label">{t('p_confirm_password')}</span>
                      <input id="pw-confirm" type="password" className="prof-inp" placeholder="Repeat new password" />
                    </div>
                  </div>
                  <div style={{marginTop:'20px'}}>
                    <button
                      className="btn-t"
                      disabled={saving==='password'}
                      onClick={async () => {
                        const curr    = document.getElementById('pw-current')?.value?.trim();
                        const newPw   = document.getElementById('pw-new')?.value?.trim();
                        const confirm = document.getElementById('pw-confirm')?.value?.trim();
                        if (!curr || !newPw || !confirm) { alert('Please fill in all three password fields.'); return; }
                        if (newPw !== confirm)            { alert('New passwords do not match.');               return; }
                        if (newPw.length < 6)             { alert('New password must be at least 6 characters.'); return; }
                        setSaving('password');
                        try {
                          const r = await fetch('/api/student/profile', {
                            method:  'POST',
                            headers: {'Content-Type':'application/json'},
                            body:    JSON.stringify({
                              studentId:       profile.id,
                              currentPassword: curr,
                              newPassword:     newPw,
                            }),
                          });
                          const data = await r.json();
                          if (data.success) {
                            document.getElementById('pw-current').value = '';
                            document.getElementById('pw-new').value     = '';
                            document.getElementById('pw-confirm').value = '';
                            alert('Password changed successfully! Use your new password next time you log in.');
                          } else {
                            alert('Password change failed: ' + (data.message || 'Unknown error'));
                          }
                        } catch (err) {
                          alert('Password change failed: ' + err.message);
                        } finally {
                          setSaving(null);
                        }
                      }}
                    >
                      {saving==='password'
                        ? <><i className="fa-solid fa-circle-notch fa-spin" /> Updating…</>
                        : <><i className="fa-solid fa-key" /> {t('p_update_password')}</>}
                    </button>
                  </div>
                </div>
              </div>
            </>
  );
}
