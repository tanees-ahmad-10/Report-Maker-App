import { useEffect, useMemo, useState } from 'react';
import { Search, Plus, Pencil, UserRound, UserCheck, UserX, X, Save, ChevronLeft, ChevronRight, CalendarDays, ArrowLeft } from 'lucide-react';
import { saveEmployeeRecord, setEmployeeActive, getCollections, getSubmissions, saveCollection, saveCollectionMember, saveSubmission, saveEmployee, createAutoBackup } from './services/database';

const pad = value => String(value).padStart(2, '0');
const dateKey = date => `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
const sameEmployee = (entry, person) => Boolean(entry && person && (entry.employeeId === person.id || String(entry.employeeNameSnapshot || '').trim().toLocaleLowerCase() === person.name.trim().toLocaleLowerCase()));

export default function EmployeeDirectory({ employees, onRefresh, onNotice }) {
  const [query,setQuery]=useState(''),[name,setName]=useState(''),[pdfLanguage,setPdfLanguage]=useState('urdu'),[editingId,setEditingId]=useState(null),[showForm,setShowForm]=useState(false),[busy,setBusy]=useState(false);
  const [selectedEmployee,setSelectedEmployee]=useState(null),[month,setMonth]=useState(()=>new Date()),[calendarRows,setCalendarRows]=useState([]),[selectedDate,setSelectedDate]=useState('');
  const [calendarBusy,setCalendarBusy]=useState(false),[reportDraft,setReportDraft]=useState(''),[savingReport,setSavingReport]=useState(false);
  const activeCount=employees.filter(person=>person.active!==false).length;
  const filtered=useMemo(()=>employees.filter(person=>person.name.toLowerCase().includes(query.trim().toLowerCase())),[employees,query]);
  function add(){setEditingId(null);setName('');setPdfLanguage('urdu');setShowForm(true)}
  function edit(person){setEditingId(person.id);setName(person.name);setPdfLanguage(person.pdfLanguage||'urdu');setShowForm(true)}
  function close(){setShowForm(false);setEditingId(null);setName('');setPdfLanguage('urdu')}
  async function save(){
    const clean=name.trim().replace(/\s+/g,' ');if(!clean){onNotice('Enter an employee name.');return}
    const id=clean.toLocaleLowerCase();if(employees.some(person=>person.id===id&&person.id!==editingId)){onNotice('An employee with this name already exists.');return}
    setBusy(true);try{const previous=employees.find(person=>person.id===editingId);await saveEmployeeRecord({id,name:clean,active:previous?.active!==false,lastUsedAt:previous?.lastUsedAt||Date.now(),pdfLanguage},editingId);await onRefresh();setSelectedEmployee(null);close();onNotice(editingId?'Employee account updated.':'Employee account added.')}catch(error){onNotice(error.message||'Could not save employee.')}finally{setBusy(false)}
  }
  async function toggle(person){try{await setEmployeeActive(person.id,person.active===false);await onRefresh();if(selectedEmployee?.id===person.id)setSelectedEmployee({...person,active:person.active===false});onNotice(person.active===false?'Employee activated.':'Employee deactivated. Existing reports were preserved.')}catch(error){onNotice(error.message||'Could not update employee status.')}}

  useEffect(()=>{
    if(!selectedEmployee)return;
    let cancelled=false;
    (async()=>{
      setCalendarBusy(true);
      try{
        const collections=await getCollections();
        const rows=await Promise.all(collections.filter(Boolean).map(async collection=>({collection,submissions:(await getSubmissions(collection.id)).filter(Boolean)})));
        if(!cancelled)setCalendarRows(rows);
      }catch(error){if(!cancelled)onNotice(error.message||'Could not load employee report calendar.')}
      finally{if(!cancelled)setCalendarBusy(false)}
    })();
    return()=>{cancelled=true};
  },[selectedEmployee?.id,employees.length]);

  const monthStart=new Date(month.getFullYear(),month.getMonth(),1);
  const daysInMonth=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const offset=(monthStart.getDay()+6)%7;
  const cells=[...Array(offset).fill(null),...Array.from({length:daysInMonth},(_,i)=>i+1)];
  while(cells.length%7)cells.push(null);
  function getDayStatus(key){
    const row=calendarRows.find(item=>item?.collection?.reportDate===key);
    if(!row)return 'none';
    const submission=(row.submissions||[]).find(item=>sameEmployee(item,selectedEmployee));
    if(submission)return 'received';
    const member=(row.collection.members||[]).filter(Boolean).find(item=>item.status!=='removed'&&(item.employeeId===selectedEmployee.id||String(item.employeeNameSnapshot||'').trim().toLocaleLowerCase()===selectedEmployee.name.trim().toLocaleLowerCase()));
    if(member?.status==='pending')return 'pending';
    return selectedEmployee.active===false?'none':'missing';
  }
  const selectedRow=calendarRows.find(item=>item?.collection?.reportDate===selectedDate);
  const selectedSubmission=selectedRow?.submissions.find(item=>sameEmployee(item,selectedEmployee));
  const selectedMember=selectedRow?.collection.members?.filter(Boolean).find(item=>item.status!=='removed'&&(item.employeeId===selectedEmployee.id||String(item.employeeNameSnapshot||'').trim().toLocaleLowerCase()===selectedEmployee.name.trim().toLocaleLowerCase()));

  function chooseCalendarDate(key){
    const row=calendarRows.find(item=>item.collection.reportDate===key);
    const submission=row?.submissions.find(item=>sameEmployee(item,selectedEmployee));
    setSelectedDate(key);
    setReportDraft(submission?.reportText||'');
  }

  async function saveCalendarReport(){
    const report=reportDraft.trim();
    if(!selectedEmployee||!selectedDate||!report){onNotice('Enter the work report before saving.');return}
    setSavingReport(true);
    try{
      let collection=calendarRows.find(item=>item.collection.reportDate===selectedDate)?.collection||null;
      const now=Date.now();
      if(!collection){
        const people=employees.filter(person=>person.active!==false||person.id===selectedEmployee.id);
        const id=(globalThis.crypto?.randomUUID&&globalThis.crypto.randomUUID())||('hr-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
        collection={id,title:'Daily Work Report',reportDate:selectedDate,status:'in_progress',members:people.map(person=>({id:(globalThis.crypto?.randomUUID&&globalThis.crypto.randomUUID())||('member-'+Math.random().toString(36).slice(2)),collectionId:id,employeeId:person.id,employeeNameSnapshot:person.name,status:'pending',addedAt:now})),createdAt:now,updatedAt:now,currentVersion:0};
        await saveCollection(collection);
      }
      const allSubmissions=await getSubmissions(collection.id);
      let member=(collection.members||[]).find(item=>item.status!=='removed'&&(item.employeeId===selectedEmployee.id||String(item.employeeNameSnapshot||'').trim().toLocaleLowerCase()===selectedEmployee.name.trim().toLocaleLowerCase()));
      const previous=allSubmissions.filter(Boolean).find(item=>sameEmployee(item,selectedEmployee));
      if(!member&&previous)member=(collection.members||[]).find(item=>item.id===previous.memberId);
      if(!member)member={id:(globalThis.crypto?.randomUUID&&globalThis.crypto.randomUUID())||('member-'+Math.random().toString(36).slice(2)),collectionId:collection.id,employeeId:selectedEmployee.id,employeeNameSnapshot:selectedEmployee.name,status:'pending',addedAt:now};
      await saveCollectionMember({...member,collectionId:collection.id,employeeId:selectedEmployee.id,employeeNameSnapshot:selectedEmployee.name,status:'pending',updatedAt:now});
      await saveSubmission({id:previous?.id||(collection.id+':'+member.id),collectionId:collection.id,memberId:member.id,employeeId:selectedEmployee.id,employeeNameSnapshot:selectedEmployee.name,reportText:report,submittedAt:previous?.submittedAt||now,updatedAt:now,createdAt:previous?.createdAt||now});
      await saveEmployee(selectedEmployee.name,now);
      await createAutoBackup();
      await onRefresh?.();
      const collections=await getCollections();
      const rows=await Promise.all(collections.filter(Boolean).map(async item=>({collection:item,submissions:(await getSubmissions(item.id)).filter(Boolean)})));
      setCalendarRows(rows);
      setReportDraft(report);
      onNotice(selectedEmployee.name+' report for '+selectedDate+' was saved.');
    }catch(error){onNotice(error.message||'Could not save this daily report.')}
    finally{setSavingReport(false)}
  }

  const counts={received:0,missing:0,pending:0};
  if(selectedEmployee)calendarRows.filter(row=>row?.collection).forEach(row=>{const status=getDayStatus(row.collection.reportDate);if(status!=='none')counts[status]++});

  if(selectedEmployee)return <div className="accounts-page">
    <div className="account-detail-heading">
      <button className="text-action account-back" onClick={()=>{setSelectedEmployee(null);setSelectedDate('')}}><ArrowLeft size={16}/> All accounts</button>
      <div className="account-profile"><div className="account-avatar large"><UserRound size={25}/></div><div><div className="eyebrow">EMPLOYEE REPORT HISTORY</div><h1>{selectedEmployee.name}</h1><p>{selectedEmployee.active===false?'Inactive employee':'Active employee'} · {calendarRows.length} saved report days · PDF language: {(selectedEmployee.pdfLanguage||'urdu')==='roman'?'Roman Urdu':'Urdu'}</p></div></div>
      <button className="secondary-button" onClick={()=>edit(selectedEmployee)}><Pencil size={15}/> Edit account</button>
    </div>
    <div className="stats-row account-calendar-stats"><div className="stat-card"><span>Received</span><strong>{counts.received}</strong><i className="calendar-dot received"/></div><div className="stat-card"><span>Not received</span><strong>{counts.missing}</strong><i className="calendar-dot missing"/></div><div className="stat-card"><span>Pending</span><strong>{counts.pending}</strong><i className="calendar-dot pending"/></div></div>
    <section className="panel employee-calendar-panel">
      <div className="calendar-header"><div><div className="eyebrow">MONTHLY ATTENDANCE</div><h2>{month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h2></div><div className="calendar-navigation"><button className="icon-button" aria-label="Previous month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}><ChevronLeft size={19}/></button><button className="icon-button" aria-label="Next month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}><ChevronRight size={19}/></button></div></div>
      <div className="calendar-legend"><span><i className="calendar-dot received"/> Report received</span><span><i className="calendar-dot missing"/> Not received</span><span><i className="calendar-dot pending"/> Pending</span></div>
      <div className="employee-calendar-grid">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=><div className="calendar-weekday" key={day}>{day}</div>)}{cells.map((day,index)=>{if(!day)return <div className="calendar-empty" key={`blank-${index}`}/>;const key=dateKey(new Date(month.getFullYear(),month.getMonth(),day));const status=getDayStatus(key);return <button key={key} className={`calendar-day ${status} ${selectedDate===key?'chosen':''}`} onClick={()=>chooseCalendarDate(key)}><span>{day}</span>{status!=='none'&&<i/>}</button>})}</div>
      {calendarBusy&&<p className="calendar-help">Loading employee report history…</p>}
      {!calendarBusy&&<p className="calendar-help">Only dates with a saved Daily Report collection are marked. Tap any date to view its status or add/edit this employee's report.</p>}
    </section>
    {selectedDate&&<section className="panel employee-day-detail"><div className="panel-heading"><div><div className="eyebrow">SELECTED DATE</div><h2>{new Date(`${selectedDate}T00:00:00`).toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</h2></div><span className={`calendar-status-pill ${getDayStatus(selectedDate)}`}>{getDayStatus(selectedDate)==='received'?'Report received':getDayStatus(selectedDate)==='pending'?'Pending':getDayStatus(selectedDate)==='missing'?'Not received':'No record'}</span></div>
      {selectedMember?.status==='pending'&&!selectedSubmission&&<p className="calendar-help">This employee is pending for this day. You can add the report below.</p>}<label className="employee-report-entry-label" htmlFor="employee-calendar-report">DAILY WORK REPORT</label><textarea id="employee-calendar-report" className="simple-report-textarea employee-calendar-report-input" value={reportDraft} onChange={event=>setReportDraft(event.target.value)} placeholder={selectedSubmission?'Edit this employee’s saved report…':'Enter this employee’s work report for this date…'}/>{selectedSubmission&&<span className="submission-time">Previously saved {new Date(selectedSubmission.updatedAt||selectedSubmission.createdAt).toLocaleString()}</span>}<div className="simple-report-actions"><button className="primary-button" disabled={savingReport||!reportDraft.trim()} onClick={saveCalendarReport}><Save size={15}/>{savingReport?'Saving…':selectedSubmission?'Update daily report':'Save daily report'}</button></div><p className="calendar-help">Saving here also updates this date in Daily Reports and the employee’s calendar.</p>
    </section>}
    {showForm&&<div className="account-modal-backdrop" role="presentation" onClick={event=>{if(event.target===event.currentTarget)close()}}><section className="panel account-modal" role="dialog" aria-modal="true"><div className="panel-heading"><div><h2>Edit employee</h2><p>Employee names are kept on this device.</p></div><button className="icon-button" onClick={close}><X size={19}/></button></div><label htmlFor="account-name">EMPLOYEE FULL NAME</label><input id="account-name" className="simple-report-input" autoFocus value={name} onChange={event=>setName(event.target.value)} onKeyDown={event=>{if(event.key==='Enter')save()}}/><label htmlFor="account-language">PDF REPORT LANGUAGE</label><select id="account-language" className="simple-report-input" value={pdfLanguage} onChange={event=>setPdfLanguage(event.target.value)}><option value="urdu">Urdu (original script)</option><option value="roman">Roman Urdu</option></select><p className="calendar-help">This preference is used for this employee in weekly and monthly PDFs. Saved report text stays unchanged.</p><div className="simple-report-actions"><button className="primary-button" disabled={busy} onClick={save}><Save size={15}/>{busy?'Saving…':'Save employee'}</button><button className="secondary-button" onClick={close} disabled={busy}>Cancel</button></div></section></div>}
  </div>;

  return <div className="accounts-page">
    <div className="page-heading"><div><div className="eyebrow">EMPLOYEE DIRECTORY</div><h1>Accounts</h1><p>Manage the permanent employee list used across your reports.</p></div><div className="heading-icon"><UserRound size={25}/></div></div>
    <div className="stats-row account-stats"><div className="stat-card"><span>Total employees</span><strong>{employees.length}</strong><UserRound/></div><div className="stat-card"><span>Active</span><strong>{activeCount}</strong><UserCheck/></div><div className="stat-card"><span>Inactive</span><strong>{employees.length-activeCount}</strong><UserX/></div></div>
    <section className="panel history-panel account-panel"><div className="history-toolbar"><div><h2>Employee accounts</h2><p>{filtered.length} employee{filtered.length===1?'':'s'} found</p></div><div className="search-box"><Search size={17}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search employee name..."/></div></div>
      {filtered.length?<div className="account-list">{filtered.map(person=><article className="account-row account-row-clickable" key={person.id} onClick={()=>{setSelectedEmployee(person);setMonth(new Date());setSelectedDate('')}}><div className="account-avatar"><UserRound size={18}/></div><div className="account-person"><strong>{person.name}</strong><span>{person.active===false?'Inactive account':'Active account'}</span></div><span className={`account-status ${person.active===false?'inactive':'active'}`}>{person.active===false?'Inactive':'Active'}</span><div className="account-actions"><button className="icon-button" title="Edit employee" onClick={event=>{event.stopPropagation();edit(person)}}><Pencil size={16}/></button><button className="text-action" onClick={event=>{event.stopPropagation();toggle(person)}}>{person.active===false?'Activate':'Deactivate'}</button><ChevronRight size={17}/></div></article>)}</div>:<div className="empty-state"><div><UserRound size={28}/></div><strong>{query?'No employees found':'No employee accounts yet'}</strong><p>{query?'Try a different name.':'Add your first employee to start building the directory.'}</p><button className="primary-button" onClick={add}><Plus size={16}/> Add employee</button></div>}
    </section>
    <button className="account-add-fab" onClick={add} aria-label="Add employee"><Plus size={22}/></button>
    {showForm&&<div className="account-modal-backdrop" role="presentation" onClick={event=>{if(event.target===event.currentTarget)close()}}><section className="panel account-modal" role="dialog" aria-modal="true" aria-labelledby="account-form-title"><div className="panel-heading"><div><h2 id="account-form-title">{editingId?'Edit employee':'Add employee'}</h2><p>Employee names are kept on this device.</p></div><button className="icon-button" onClick={close}><X size={19}/></button></div><label htmlFor="account-name">EMPLOYEE FULL NAME</label><input id="account-name" className="simple-report-input" autoFocus value={name} onChange={event=>setName(event.target.value)} onKeyDown={event=>{if(event.key==='Enter')save()}} placeholder="Enter full name"/><label htmlFor="account-language">PDF REPORT LANGUAGE</label><select id="account-language" className="simple-report-input" value={pdfLanguage} onChange={event=>setPdfLanguage(event.target.value)}><option value="urdu">Urdu (original script)</option><option value="roman">Roman Urdu</option></select><p className="calendar-help">This preference is used for this employee in weekly and monthly PDFs. Saved report text stays unchanged.</p><div className="simple-report-actions"><button className="primary-button" disabled={busy} onClick={save}><Save size={15}/>{busy?'Saving…':'Save employee'}</button><button className="secondary-button" onClick={close} disabled={busy}>Cancel</button></div></section></div>}
  </div>;
}
