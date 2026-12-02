import { useEffect, useMemo, useState } from 'react';
import { Archive, CalendarDays, CheckCircle2, Clock3, FileDown, Plus, RefreshCw, Save, UserPlus, Users, XCircle } from 'lucide-react';
import {
  getCollections, getEmployees, saveEmployee, setEmployeeActive, saveCollection,
  saveCollectionMember, saveSubmission, getSubmissions, savePdfVersion, getPdfVersions
} from './services/database';
import { createCollectionPdf, openPdf } from './services/pdfService';

const localToday = () => {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
};
const uid = () => crypto.randomUUID();

export default function DailyCollections({ onNotice }) {
  const [collections, setCollections] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [versions, setVersions] = useState([]);
  const [title, setTitle] = useState('Daily Work Report');
  const [reportDate, setReportDate] = useState(localToday());
  const [newEmployeeName, setNewEmployeeName] = useState('');
  const [addEmployeeId, setAddEmployeeId] = useState('');
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [reportText, setReportText] = useState('');
  const [busy, setBusy] = useState(false);

  const selected = collections.find(item => item.id === selectedId) || null;
  const activeMembers = selected?.members?.filter(member => member.status !== 'removed') || [];
  const receivedCount = activeMembers.filter(member => member.status === 'received').length;
  const pendingCount = Math.max(0, activeMembers.length - receivedCount);
  const progress = activeMembers.length ? Math.round(receivedCount / activeMembers.length * 100) : 0;
  const activeEmployees = useMemo(() => employees.filter(person => person.active !== false), [employees]);

  async function refresh() {
    const [allCollections, allEmployees] = await Promise.all([getCollections(), getEmployees()]);
    setCollections(allCollections);
    setEmployees(allEmployees);
    if (selectedId && !allCollections.some(item => item.id === selectedId)) setSelectedId(null);
  }
  async function openCollection(id) {
    setSelectedId(id);
    setEditingMemberId(null);
    setReportText('');
    const [all, subs, pdfs] = await Promise.all([getCollections(), getSubmissions(id), getPdfVersions(id)]);
    setCollections(all);
    setSubmissions(subs);
    setVersions(pdfs);
  }
  useEffect(() => { refresh().catch(() => onNotice('Could not load daily collections.')); }, []);
  useEffect(() => {
    if (!selectedId) return;
    Promise.all([getSubmissions(selectedId), getPdfVersions(selectedId)]).then(([subs, pdfs]) => {
      setSubmissions(subs); setVersions(pdfs);
    }).catch(() => onNotice('Could not load collection details.'));
  }, [selectedId]);

  async function createCollection() {
    if (!reportDate) { onNotice('Choose a reporting date first.'); return; }
    const sameDate = collections.find(item => item.reportDate === reportDate);
    if (sameDate) {
      if (sameDate.status !== 'finalized' && confirm('A collection for this date already exists. Resume it?')) {
        await openCollection(sameDate.id);
        return;
      }
      if (!confirm('A collection for this date already exists. Create another separate collection?')) return;
    }
    const now = Date.now();
    const members = activeEmployees.map(person => ({
      id: uid(), employeeId: person.id, employeeNameSnapshot: person.name,
      status: 'pending', addedAt: now
    }));
    const collection = {
      id: uid(), title: title.trim() || 'Daily Work Report', reportDate,
      status: members.length ? 'in_progress' : 'completed',
      members, createdAt: now, updatedAt: now, currentVersion: 0
    };
    await saveCollection(collection);
    await createAutoBackup();
    await refresh();
    await openCollection(collection.id);
    onNotice(`Collection created with ${members.length} active employees. You can add reports as they arrive.`);
  }

  async function addRegularEmployee() {
    const saved = await saveEmployee(newEmployeeName);
    if (!saved) { onNotice('Enter an employee name.'); return; }
    setNewEmployeeName('');
    await createAutoBackup();
    await refresh();
    onNotice(`${saved.name} added to the regular employee directory.`);
  }
  async function toggleEmployee(person) {
    await setEmployeeActive(person.id, person.active === false);
    await createAutoBackup();
    await refresh();
  }
  async function addMember() {
    if (!selected) return;
    let person = employees.find(item => item.id === addEmployeeId);
    if (!person) {
      onNotice('Choose an employee to add.');
      return;
    }
    if (activeMembers.some(member => member.employeeId === person.id)) {
      onNotice('This employee is already expected in this collection.');
      return;
    }
    const member = { id: uid(), employeeId: person.id, employeeNameSnapshot: person.name, status: 'pending', addedAt: Date.now() };
    await saveCollectionMember({ ...member, collectionId: selected.id });
    await createAutoBackup();
    setAddEmployeeId('');
    await refresh();
    await openCollection(selected.id);
    onNotice(`${person.name} added as Pending.`);
  }
  async function addOneDayEmployee() {
    const name = String(newEmployeeName || '').trim().replace(/\s+/g, ' ');
    if (!name || !selected) { onNotice('Enter a valid employee name.'); return; }
    if (activeMembers.some(member => member.employeeNameSnapshot.toLowerCase() === name.toLowerCase())) { onNotice('This employee is already in this collection.'); return; }
    const member = { id: uid(), collectionId: selected.id, employeeId: `one-day-${uid()}`, employeeNameSnapshot: name, status: 'pending', addedAt: Date.now(), oneDayOnly: true };
    await saveCollectionMember(member);
    await createAutoBackup();
    setNewEmployeeName('');
    await refresh();
    await openCollection(selected.id);
    onNotice(`${name} added to this collection as Pending. They were not added to the regular directory.`);
  }
  async function removeMember(member) {
    if (!confirm(`Remove ${member.employeeNameSnapshot} from this day's expected list? Their employee record and any saved submission will be preserved.`)) return;
    await saveCollectionMember({ ...member, collectionId: selected.id, status: 'removed', removedAt: Date.now() });
    await createAutoBackup();
    await refresh();
    await openCollection(selected.id);
    onNotice('Employee removed from this collection only. Historical data was preserved.');
  }
  function beginEdit(member) {
    const existing = submissions.find(item => item.memberId === member.id);
    setEditingMemberId(member.id);
    setReportText(existing?.reportText || '');
  }
  async function saveReport(member) {
    const clean = reportText.trim();
    if (!clean) { onNotice('Enter the employee work report before saving.'); return; }
    setBusy(true);
    try {
      const existing = submissions.find(item => item.memberId === member.id);
      const now = Date.now();
      await saveSubmission({
        id: existing?.id || `${selected.id}:${member.id}`,
        collectionId: selected.id,
        memberId: member.id,
        employeeId: member.employeeId,
        employeeNameSnapshot: member.employeeNameSnapshot,
        reportText: clean,
        submittedAt: existing?.submittedAt || now,
        updatedAt: now,
        createdAt: existing?.createdAt || now
      });
      await createAutoBackup();
      await refresh();
      await openCollection(selected.id);
      setEditingMemberId(null);
      setReportText('');
      onNotice(`${member.employeeNameSnapshot}'s report was saved locally.`);
    } catch (error) {
      onNotice(`Could not save report: ${error.message || 'Storage error'}`);
    } finally { setBusy(false); }
  }
  async function generatePdf(status) {
    if (!selected) return;
    const currentMembers = selected.members.filter(member => member.status !== 'removed');
    const currentSubs = await getSubmissions(selected.id);
    const pending = currentMembers.filter(member => !currentSubs.some(sub => sub.memberId === member.id));
    if (status === 'final' && pending.length) {
      onNotice(`Final PDF is not available yet. ${pending.length} employee(s) are still pending.`);
      return;
    }
    if (status === 'final' && !confirm('All expected employees have submitted. Finalize this collection and create its final PDF?')) return;
    const blob = createCollectionPdf(selected, currentSubs, status);
    const pdfs = await getPdfVersions(selected.id);
    const versionNumber = (Math.max(0, ...pdfs.map(item => item.versionNumber || 0))) + 1;
    const version = {
      id: uid(), collectionId: selected.id, versionNumber,
      documentStatus: status, generatedAt: Date.now(), blob
    };
    await savePdfVersion(version);
    await createAutoBackup();
    await refresh();
    await openCollection(selected.id);
    await openPdf(blob, `${selected.reportDate}-${status}-daily-report-v${versionNumber}.pdf`);
    onNotice(status === 'final' ? 'Collection finalized and final PDF generated.' : 'Draft PDF generated. Pending employees are listed in the PDF.');
  }
  async function reopenForRevision() {
    if (!selected || !confirm('Reopen this finalized collection for revision? Previous final PDF versions will be preserved.')) return;
    const updated = { ...selected, status: 'in_progress', reopenedAt: Date.now(), updatedAt: Date.now() };
    await saveCollection(updated);
    await createAutoBackup();
    await refresh();
    await openCollection(selected.id);
    onNotice('Collection reopened. Previous PDF versions remain in history.');
  }

  return (
    <div className="collection-page">
      <div className="page-heading">
        <div><div className="eyebrow">INCREMENTAL DAILY REPORTS</div><h1>Daily Report Collections</h1>
          <p>Enter reports as employees send them. Close the app and resume the same collection later.</p></div>
        <div className="heading-icon"><Users size={25} /></div>
      </div>

      {!selected && <div className="collection-grid">
        <section className="panel collection-create-panel">
          <div className="panel-heading"><div><h2>Create a daily collection</h2><p>All active regular employees are added automatically.</p></div><span className="step">01</span></div>
          <label>COLLECTION TITLE</label>
          <input value={title} onChange={event => setTitle(event.target.value)} placeholder="Daily Work Report" />
          <label>REPORTING DATE</label>
          <input type="date" value={reportDate} onChange={event => setReportDate(event.target.value)} />
          <div className="collection-selection-note"><Users size={17} /><span><strong>{activeEmployees.length} active regular employees</strong> will be added as Pending. You can add extra members or remove members for this date.</span></div>
          <button className="primary-button collection-main-action" onClick={createCollection}><Plus size={17} /> Create / Resume Collection</button>
        </section>
        <section className="panel directory-panel">
          <div className="panel-heading"><div><h2>Regular employee directory</h2><p>Active employees are automatically included in new collections.</p></div><span className="step">02</span></div>
          <div className="directory-add"><input value={newEmployeeName} onChange={event => setNewEmployeeName(event.target.value)} placeholder="Add regular employee name" /><button className="secondary-button small" onClick={addRegularEmployee}><UserPlus size={15} /> Add</button></div>
          <div className="directory-list">
            {employees.map(person => <div className="directory-row" key={person.id}>
              <span>{person.name}</span><button className={`text-action ${person.active === false ? 'muted' : ''}`} onClick={() => toggleEmployee(person)}>{person.active === false ? 'Inactive — Activate' : 'Active — Deactivate'}</button>
            </div>)}
            {!employees.length && <p className="collection-empty">No employees yet. Add your regular employees here.</p>}
          </div>
        </section>
        <section className="panel collection-history-panel">
          <div className="panel-heading"><div><h2>Saved collections</h2><p>Resume any collection at any time, even after closing the app.</p></div><Archive size={19} /></div>
          {collections.length ? <div className="collection-list">
            {collections.map(item => {
              const members = (item.members || []).filter(member => member.status !== 'removed');
              const received = members.filter(member => member.status === 'received').length;
              const pending = members.length - received;
              return <button className="collection-list-row" key={item.id} onClick={() => openCollection(item.id)}>
                <span className="collection-list-date"><CalendarDays size={15} />{item.reportDate}</span>
                <strong>{item.title}</strong>
                <span className="collection-list-meta">{received}/{members.length} received · {pending} pending</span>
                <span className={`collection-status ${item.status}`}>{item.status.replace('_', ' ')}</span>
              </button>;
            })}
          </div> : <div className="collection-empty">No collections yet. Create one to start collecting employee reports.</div>}
        </section>
      </div>}

      {selected && <div className="collection-detail">
        <div className="collection-detail-top">
          <button className="text-action" onClick={() => { setSelectedId(null); setEditingMemberId(null); }}>← All collections</button>
          <span className={`collection-status ${selected.status}`}>{selected.status.replace('_', ' ')}</span>
        </div>
        <div className="panel collection-progress-panel">
          <div className="collection-title-line"><div><div className="eyebrow">{selected.reportDate}</div><h2>{selected.title}</h2></div><CalendarDays size={22} /></div>
          <div className="collection-stats">
            <div><strong>{activeMembers.length}</strong><span>Expected</span></div>
            <div><strong className="received-number">{receivedCount}</strong><span>Received</span></div>
            <div><strong className="pending-number">{pendingCount}</strong><span>Pending</span></div>
            <div><strong>{progress}%</strong><span>Complete</span></div>
          </div>
          <div className="collection-progress-track"><div style={{ width: `${progress}%` }} /></div>
          <div className="collection-progress-caption">{receivedCount} of {activeMembers.length} reports received. Your progress is saved on this device.</div>
        </div>

        {selected.status === 'finalized' && <div className="collection-finalized-note"><CheckCircle2 size={17} /> This collection is finalized. Reopen it explicitly to make revisions.</div>}

        {selected.status !== 'finalized' && <section className="panel collection-add-panel">
          <div className="panel-heading"><div><h2>Add a member over time</h2><p>New members start as Pending. Existing directory employees can be selected, or add a one-day member.</p></div><UserPlus size={20} /></div>
          <div className="directory-add">
            <select value={addEmployeeId} onChange={event => setAddEmployeeId(event.target.value)}>
              <option value="">Select an employee from directory…</option>
              {employees.filter(person => !activeMembers.some(member => member.employeeId === person.id)).map(person => <option key={person.id} value={person.id}>{person.name}{person.active === false ? ' (inactive)' : ''}</option>)}
            </select>
            <button className="secondary-button small" onClick={addMember}><Plus size={15} /> Add selected</button>
          </div>
          <div className="directory-add one-day-add"><input value={newEmployeeName} onChange={event => setNewEmployeeName(event.target.value)} placeholder="Or enter an additional employee name" /><button className="secondary-button small" onClick={addOneDayEmployee}><Plus size={15} /> Add name</button></div>
        </section>}

        <section className="panel collection-members-panel">
          <div className="panel-heading"><div><h2>Employee submissions</h2><p>Save each report when it arrives. You can leave and return later.</p></div><span className="step">03</span></div>
          <div className="collection-member-list">
            {activeMembers.map((member, index) => {
              const submission = submissions.find(item => item.memberId === member.id);
              const editing = editingMemberId === member.id;
              return <div className="collection-member-card" key={member.id}>
                <div className="collection-member-heading">
                  <div><span className="member-index">{String(index + 1).padStart(2, '0')}</span><strong>{member.employeeNameSnapshot}</strong></div>
                  <span className={`member-status ${submission ? 'received' : 'pending'}`}>{submission ? 'Received' : 'Pending'}</span>
                </div>
                {submission && !editing && <p className="saved-report-preview">{submission.reportText}</p>}
                {editing && <div className="submission-editor">
                  <textarea value={reportText} onChange={event => setReportText(event.target.value)} placeholder="Enter this employee's work completed today…" />
                  <div className="submission-editor-actions"><button className="primary-button small" disabled={busy} onClick={() => saveReport(member)}><Save size={14} /> {busy ? 'Saving…' : 'Save report'}</button><button className="text-action" onClick={() => { setEditingMemberId(null); setReportText(''); }}>Cancel</button></div>
                </div>}
                {!editing && <div className="collection-member-actions">
                  {selected.status !== 'finalized' && <button className="secondary-button small" onClick={() => { beginEdit(member); }}><FileDown size={14} /> {submission ? 'Edit report' : 'Enter report'}</button>}
                  {selected.status !== 'finalized' && <button className="text-action muted" onClick={() => removeMember(member)}>Remove for this day</button>}
                  {submission && <span className="submission-time">Saved {new Date(submission.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
                </div>}
              </div>;
            })}
            {!activeMembers.length && <div className="collection-empty">No expected employees. Add members above.</div>}
          </div>
        </section>

        <section className="panel collection-pdf-panel">
          <div className="panel-heading"><div><h2>Consolidated PDF</h2><p>Generate a draft at any time, or finalize once all expected reports arrive.</p></div><FileDown size={20} /></div>
          <div className="collection-pdf-actions">
            <button className="secondary-button" onClick={() => generatePdf('draft')}><FileDown size={16} /> Generate draft PDF</button>
            <button className="primary-button" disabled={pendingCount > 0 || !activeMembers.length || selected.status === 'finalized'} onClick={() => generatePdf('final')}><CheckCircle2 size={16} /> Finalize & generate PDF</button>
          </div>
          {pendingCount > 0 && <p className="pdf-pending-hint">{pendingCount} employee(s) are still pending. Final PDF becomes available when all expected reports are saved.</p>}
          {selected.status === 'finalized' && <button className="secondary-button collection-reopen" onClick={reopenForRevision}><RefreshCw size={15} /> Reopen for revision</button>}
          {!!versions.length && <div className="pdf-version-list"><strong>PDF versions</strong>{versions.map(version => <div key={version.id}><span>Version {version.versionNumber} · {version.documentStatus} · {new Date(version.generatedAt).toLocaleString()}</span>{version.blob ? <button className="text-action" onClick={() => openPdf(version.blob, `${selected.reportDate}-${version.documentStatus}-v${version.versionNumber}.pdf`)}>Open PDF</button> : <span>PDF file not included in this on-device snapshot</span>}</div>)}</div>}
        </section>
      </div>}
    </div>
  );
}
