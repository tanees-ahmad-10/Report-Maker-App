import { useEffect, useState } from 'react';
import { Archive, CalendarDays, FileDown, Plus, Save, Users } from 'lucide-react';
import {
  createAutoBackup, getCollections, getEmployees, getPdfVersions, getSubmissions, saveDocument, saveEmployee,
  saveCollection, saveCollectionMember, savePdfVersion, saveSubmission
} from './services/database';
import { createPdf, openPdf } from './services/pdfService';
import { toRomanUrdu } from './services/urdu';

const localToday = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};
const uid = () => {
  try { if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID(); } catch { /* older Android WebViews */ }
  return `hr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
};
const cleanName = name => String(name || '').trim().replace(/\s+/g, ' ');
const dateLabel = date => new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
  weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
});

export default function DailyCollections({ onNotice, onRefreshDirectory }) {
  const [collections, setCollections] = useState([]);
  const [directoryEmployees, setDirectoryEmployees] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [versions, setVersions] = useState([]);
  const [reportDate, setReportDate] = useState(localToday());
  const [personName, setPersonName] = useState('');
  const [personMode, setPersonMode] = useState('account');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [reportText, setReportText] = useState('');
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pdfLanguage, setPdfLanguage] = useState('urdu');

  const selected = collections.find(item => item.id === selectedId) || null;

  async function refresh() {
    const [savedCollections, people] = await Promise.all([getCollections(), getEmployees()]);
    setCollections(savedCollections);
    setDirectoryEmployees(people.filter(person => person.active !== false));
  }

  async function openCollection(id) {
    const [allCollections, savedSubmissions, savedVersions] = await Promise.all([
      getCollections(), getSubmissions(id), getPdfVersions(id)
    ]);
    setCollections(allCollections);
    setSubmissions(savedSubmissions);
    setVersions(savedVersions);
    setSelectedId(id);
    setEditingMemberId(null);
    setPersonName('');
    setSelectedEmployeeId('');
    setPersonMode('account');
    setReportText('');
  }

  useEffect(() => {
    refresh().catch(() => onNotice('Could not load saved daily reports.'));
  }, []);

  async function startDay() {
    if (!reportDate) {
      onNotice('Choose a date first.');
      return;
    }

    const existing = collections.find(item => item.reportDate === reportDate);
    if (existing) {
      await openCollection(existing.id);
      return;
    }

    const now = Date.now();
    const activePeople = (await getEmployees()).filter(person => person.active !== false);
    setDirectoryEmployees(activePeople);
    const expectedMembers = activePeople.map(person => ({ id: uid(), collectionId: null, employeeId: person.id, employeeNameSnapshot: person.name, status: 'pending', addedAt: now }));
    const collection = {
      id: uid(),
      title: 'Daily Work Report',
      reportDate,
      status: 'in_progress',
      members: expectedMembers,
      createdAt: now,
      updatedAt: now,
      currentVersion: 0
    };

    collection.members = collection.members.map(member => ({ ...member, collectionId: collection.id }));
    try {
      await saveCollection(collection);
      await createAutoBackup();
      await openCollection(collection.id);
      onNotice(`Daily report started for ${dateLabel(reportDate)}.`);
    } catch (error) {
      onNotice(`Could not start daily report: ${error.message || 'Storage error'}`);
    }
  }

  function editReport(submission) {
    setEditingMemberId(submission.memberId);
    setPersonName(submission.employeeNameSnapshot || '');
    setSelectedEmployeeId(submission.employeeId || '');
    setPersonMode('manual');
    setReportText(submission.reportText || '');
  }

  function cancelEdit() {
    setEditingMemberId(null);
    setPersonName('');
    setSelectedEmployeeId('');
    setPersonMode('account');
    setReportText('');
  }

  async function saveReport() {
    if (!selected) return;
    const selectedPerson = directoryEmployees.find(person => person.id === selectedEmployeeId);
    const name = cleanName(personMode === 'account' ? selectedPerson?.name : personName);
    const report = reportText.trim();
    if (!name || !report) {
      onNotice('Enter both the person’s name and their report.');
      return;
    }

    const duplicate = submissions.find(item =>
      item.memberId !== editingMemberId &&
      cleanName(item.employeeNameSnapshot).toLocaleLowerCase() === name.toLocaleLowerCase()
    );
    if (duplicate) {
      onNotice('A report for this person is already saved today. Choose Edit on that report to change it.');
      return;
    }

    setBusy(true);
    try {
      const existingMember = selected.members?.find(member => member.id === editingMemberId);
      const reusableMember = !editingMemberId && selected.members?.find(member =>
        member.status !== 'removed' &&
        cleanName(member.employeeNameSnapshot).toLocaleLowerCase() === name.toLocaleLowerCase() &&
        !submissions.some(item => item.memberId === member.id)
      );
      const member = existingMember || reusableMember || {
        id: uid(),
        collectionId: selected.id,
        employeeId: selectedPerson?.id || directoryEmployees.find(person => person.name.toLocaleLowerCase() === name.toLocaleLowerCase())?.id || `daily-${uid()}`,
        employeeNameSnapshot: name,
        status: 'pending',
        addedAt: Date.now()
      };
      const existingSubmission = submissions.find(item => item.memberId === member.id);
      const now = Date.now();

      await saveCollectionMember({
        ...member,
        collectionId: selected.id,
        employeeNameSnapshot: name,
        status: existingSubmission ? 'received' : 'pending',
        updatedAt: now
      });
      setEditingMemberId(member.id);
      await saveSubmission({
        id: existingSubmission?.id || `${selected.id}:${member.id}`,
        collectionId: selected.id,
        memberId: member.id,
        employeeId: member.employeeId,
        employeeNameSnapshot: name,
        reportText: report,
        submittedAt: existingSubmission?.submittedAt || now,
        updatedAt: now,
        createdAt: existingSubmission?.createdAt || now
      });
      await saveEmployee(name);
      await onRefreshDirectory?.();
      await refresh();
      await createAutoBackup();
      await openCollection(selected.id);
      onNotice(`${name}'s report was saved. Add another person or generate the combined PDF when ready.`);
    } catch (error) {
      onNotice(`Could not save report: ${error.message || 'Storage error'}`);
    } finally {
      setBusy(false);
    }
  }

  async function generatePdf() {
    if (!selected || !submissions.length) {
      onNotice('Save at least one person’s report before generating the PDF.');
      return;
    }

    try {
      const record = {
        name: selected.title || 'Daily Work Report',
        date: selected.reportDate,
        employees: submissions.map(item => ({
          name: item.employeeNameSnapshot,
          report: item.reportText
        }))
      };
      const pdfRecord = { ...record, employees: record.employees.map(person => ({ ...person, name: pdfLanguage === 'roman' ? toRomanUrdu(person.name) : person.name, report: pdfLanguage === 'roman' ? toRomanUrdu(person.report) : person.report })) };
      const blob = await createPdf(pdfRecord);
      const savedVersions = await getPdfVersions(selected.id);
      const versionNumber = Math.max(0, ...savedVersions.map(item => item.versionNumber || 0)) + 1;
      const version = {
        id: uid(),
        collectionId: selected.id,
        versionNumber,
        documentStatus: 'final',
        generatedAt: Date.now(),
        blob
      };

      await savePdfVersion(version);
      await saveDocument({ id: `daily-${selected.id}-v${versionNumber}`, name: `${selected.title || 'Daily Work Report'} — ${selected.reportDate}`, category: 'Daily HR Report', date: selected.reportDate, reportType: 'daily-collection', collectionId: selected.id, versionNumber, employees: record.employees, createdAt: version.generatedAt, blob });
      await createAutoBackup();
      await openCollection(selected.id);
      await openPdf(blob, `${selected.reportDate}-daily-work-report-v${versionNumber}.pdf`);
      onNotice(`Combined PDF generated with ${submissions.length} saved report${submissions.length === 1 ? '' : 's'}.`);
    } catch (error) {
      onNotice(`Could not generate PDF: ${error.message || 'Storage error'}`);
    }
  }

  return (
    <div className="collection-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">SAVE AS REPORTS ARRIVE</div>
          <h1>Daily Reports</h1>
          <p>Add each person and their report, save it, then create one combined PDF when you are ready.</p>
        </div>
        <div className="heading-icon"><Users size={25} /></div>
      </div>

      {!selected && <div className="simple-daily-page">
        <section className="panel simple-day-start">
          <div className="panel-heading">
            <div><h2>Start or continue a day</h2><p>Choose the report date. You can add reports one at a time.</p></div>
            <CalendarDays size={20} />
          </div>
          <label htmlFor="daily-report-date">REPORT DATE</label>
          <div className="simple-day-controls">
            <input id="daily-report-date" type="date" value={reportDate} onChange={event => setReportDate(event.target.value)} />
            <button className="primary-button" onClick={startDay}><Plus size={16} /> Open day</button>
          </div>
        </section>

        <section className="panel simple-day-history">
          <div className="panel-heading">
            <div><h2>Saved days</h2><p>Open a day to add or edit reports and generate its combined PDF.</p></div>
            <Archive size={19} />
          </div>
          {collections.length ? <div className="collection-list">
            {collections.map(item => {
              const savedCount = (item.members || []).filter(member => member.status === 'received').length;
              return <button className="collection-list-row" key={item.id} onClick={() => openCollection(item.id).catch(() => onNotice('Could not open this daily report.'))}>
                <span className="collection-list-date"><CalendarDays size={15} />{item.reportDate}</span>
                <strong>{item.title || 'Daily Work Report'}</strong>
                <span className="collection-list-meta">{savedCount} saved</span>
                <span className="text-action">Open</span>
              </button>;
            })}
          </div> : <div className="collection-empty">No saved days yet. Choose a date above to start.</div>}
        </section>
      </div>}

      {selected && <div className="collection-detail">
        <div className="collection-detail-top">
          <button className="text-action" onClick={() => setSelectedId(null)}>← Saved days</button>
          <span className="collection-list-meta">{submissions.length} report{submissions.length === 1 ? '' : 's'} saved</span>
        </div>

        <section className="panel simple-day-start">
          <div className="panel-heading">
            <div><div className="eyebrow">{dateLabel(selected.reportDate)}</div><h2>Add a person’s report</h2>
              <p>Save each report as it arrives. Nothing is generated until you press the button below.</p></div>
            <Users size={20} />
          </div>
          <label htmlFor="daily-person-mode">EMPLOYEE</label>
          <select id="daily-person-mode" className="simple-report-input" value={personMode === 'manual' ? '__manual__' : selectedEmployeeId} onChange={event => {
            if (event.target.value === '__manual__') { setPersonMode('manual'); setSelectedEmployeeId(''); setPersonName(''); }
            else { setPersonMode('account'); setSelectedEmployeeId(event.target.value); setPersonName(''); }
          }}>
            <option value="">Select an employee account…</option>
            {directoryEmployees.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
            <option value="__manual__">＋ Enter a name manually</option>
          </select>
          {personMode === 'manual' && <>
            <label htmlFor="daily-person-name">ENTER NAME</label>
            <input id="daily-person-name" className="simple-report-input" value={personName} onChange={event => setPersonName(event.target.value)} placeholder="Enter employee name" />
          </>}
          <label htmlFor="daily-person-report">WORK REPORT</label>
          <textarea id="daily-person-report" className="simple-report-textarea" value={reportText} onChange={event => setReportText(event.target.value)} placeholder="Enter the work they completed..." />
          <div className="simple-report-actions">
            <button className="primary-button" disabled={busy} onClick={saveReport}><Save size={15} /> {busy ? 'Saving…' : editingMemberId ? 'Save changes' : 'Save report'}</button>
            {editingMemberId && <button className="secondary-button" disabled={busy} onClick={cancelEdit}>Cancel</button>}
          </div>
        </section>

        <section className="panel simple-day-history">
          <div className="panel-heading">
            <div><h2>Employee status for this day</h2><p>Green = report received · Gray = pending · Red = no report recorded.</p></div>
            <span className="step">{submissions.length}/{(selected.members || []).filter(member => member.status !== 'removed').length}</span>
          </div>
          <div className="collection-member-list">
            {(selected.members || []).filter(member => member.status !== 'removed').map(member => {
              const submission = submissions.find(item => item.memberId === member.id);
              const status = submission ? 'received' : member.status === 'pending' ? 'pending' : 'missing';
              return <article className={`collection-member-card daily-status-card status-${status}`} key={member.id}>
                <div className="collection-member-heading">
                  <strong>{member.employeeNameSnapshot}</strong>
                  <span className={`calendar-status-pill ${status}`}>{status === 'received' ? 'Report received' : status === 'pending' ? 'Pending' : 'Not received'}</span>
                  {submission && <button className="text-action" onClick={() => editReport(submission)}>Edit</button>}
                </div>
                {submission ? <><p className="saved-report-preview">{submission.reportText}</p><span className="submission-time">Saved {new Date(submission.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></> : <p className="saved-report-preview">{status === 'pending' ? 'Waiting for this employee’s report.' : 'No report was recorded for this employee on this date.'}</p>}
              </article>;
            })}
            {!(selected.members || []).filter(member => member.status !== 'removed').length && <div className="collection-empty">No employees were scheduled for this day. Add a report using an account or a manual name.</div>}
            {submissions.filter(submission => !(selected.members || []).some(member => member.id === submission.memberId)).map(submission => <article className="collection-member-card status-received" key={submission.memberId}><div className="collection-member-heading"><strong>{submission.employeeNameSnapshot}</strong><span className="calendar-status-pill received">Report received</span><button className="text-action" onClick={() => editReport(submission)}>Edit</button></div><p className="saved-report-preview">{submission.reportText}</p></article>)}
            {directoryEmployees.filter(person => !(selected.members || []).some(member => member.status !== 'removed' && (member.employeeId === person.id || cleanName(member.employeeNameSnapshot).toLocaleLowerCase() === person.name.toLocaleLowerCase())) && !submissions.some(item => item.employeeId === person.id || cleanName(item.employeeNameSnapshot).toLocaleLowerCase() === person.name.toLocaleLowerCase())).map(person => <article className="collection-member-card status-missing" key={`missing-${person.id}`}><div className="collection-member-heading"><strong>{person.name}</strong><span className="calendar-status-pill missing">Not received</span></div><p className="saved-report-preview">No report was recorded for this employee on this date.</p></article>)}
          </div>
        </section>

        <section className="panel simple-day-history">
          <div className="panel-heading">
            <div><h2>Combined daily report</h2><p>When all the reports you need are saved, generate one PDF for this day.</p></div>
            <FileDown size={20} />
          </div>
          <label className="pdf-language-field daily-pdf-language">PDF TEXT OUTPUT
            <select value={pdfLanguage} onChange={event => setPdfLanguage(event.target.value)}>
              <option value="urdu">Keep original Urdu / English</option>
              <option value="roman">Convert Urdu to Roman Urdu (approximate)</option>
            </select>
            <small>Original saved report text is unchanged. Roman Urdu conversion is approximate.</small>
          </label>
          <button className="primary-button" disabled={!submissions.length || busy} onClick={generatePdf}>
            <FileDown size={16} /> Generate combined PDF
          </button>
          {!!versions.length && <div className="pdf-version-list">
            <strong>Previously generated PDFs</strong>
            {versions.map(version => <div key={version.id}>
              <span>Version {version.versionNumber} · {new Date(version.generatedAt).toLocaleString()}</span>
              {version.blob && <button className="text-action" onClick={() => openPdf(version.blob, `${selected.reportDate}-daily-work-report-v${version.versionNumber}.pdf`)}>Open PDF</button>}
            </div>)}
          </div>}
        </section>
      </div>}
    </div>
  );
}
