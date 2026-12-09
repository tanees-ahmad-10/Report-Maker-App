import { useEffect, useMemo, useState } from 'react';
import {
  Archive, CalendarDays, FilePlus2, FileText, FolderOpen, Printer,
  Search, Trash2, CheckCircle2, FileDown, Plus, UserRound, Minus, Download, Upload, ShieldCheck, RefreshCw, Users, Home, MoreHorizontal
} from 'lucide-react';
import { getDocuments, saveDocument, deleteDocument, getEmployees, saveEmployee, createAutoBackup, getBackupSnapshots, buildBackupPayload, restoreBackupPayload, getCollections, getSubmissions } from './services/database';
import EmployeeDirectory from './EmployeeDirectory';
import { toRomanUrdu } from './services/urdu';
import { createPdf, createPeriodPdf, openPdf } from './services/pdfService';
import DailyCollections from './DailyCollections';

const today = () => new Date().toISOString().slice(0, 10);
const categories = ['Daily HR Report', 'General', 'Office', 'Operations', 'Sales', 'Other'];
const makeId = () => {
  try { if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID(); } catch { /* older Android WebViews */ }
  return `hr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
};
const blankEmployee = () => ({ id: makeId(), name: '', report: '' });

function App() {
  const [page, setPage] = useState('collections');
  const [periodType, setPeriodType] = useState('weekly');
  const [periodStart, setPeriodStart] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 6); return d.toISOString().slice(0, 10); });
  const [periodEnd, setPeriodEnd] = useState(today());
  const [moreMenu, setMoreMenu] = useState(false);
  const [pdfLanguage, setPdfLanguage] = useState('urdu');
  const [docTitle, setDocTitle] = useState('Daily Work Report');
  const [category, setCategory] = useState('Daily HR Report');
  const [date, setDate] = useState(today());
  const [employees, setEmployees] = useState([blankEmployee()]);
  const [documents, setDocuments] = useState([]);
  const [accountDailyReports, setAccountDailyReports] = useState([]);
  const [periodEntries, setPeriodEntries] = useState([]);
  const [savedEmployees, setSavedEmployees] = useState([]);
  const [activeEmployeeId, setActiveEmployeeId] = useState(null);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [backups, setBackups] = useState([]);
  const [backupBusy, setBackupBusy] = useState(false);

  async function refresh() {
    try {
      const [savedDocs, people] = await Promise.all([getDocuments(), getEmployees()]);
      setDocuments(savedDocs);
      const knownNames = new Set(people.map(person => person.id));
      const legacyNames = new Map();
      savedDocs.forEach(doc => (doc.employees || []).forEach(employee => {
        const cleanName = String(employee.name || '').trim().replace(/\s+/g, ' ');
        const id = cleanName.toLocaleLowerCase();
        if (cleanName && !knownNames.has(id)) {
          const previous = legacyNames.get(id);
          if (!previous || (doc.createdAt || 0) > previous.lastUsedAt) legacyNames.set(id, { name: cleanName, lastUsedAt: doc.createdAt || 0 });
        }
      }));
      if (legacyNames.size) await Promise.all([...legacyNames.values()].map(person => saveEmployee(person.name, person.lastUsedAt)));
      // Migrate names from earlier Daily Reports submissions into the permanent directory.
      const collections = await getCollections();
      const historyEntries = [];
      for (const collection of collections.filter(Boolean)) {
        const submissions = (await getSubmissions(collection.id)).filter(Boolean);
        for (const submission of submissions) {
          const employeeName = String(submission.employeeNameSnapshot || '').trim().replace(/\\s+/g, ' ');
          const reportText = String(submission.reportText || '').trim();
          if (employeeName && reportText) historyEntries.push({
            id: `account-daily-${collection.id}-${submission.id}`,
            name: `${employeeName} — Daily Report`, category: 'Daily HR Report', date: collection.reportDate,
            reportType: 'employee-daily', collectionId: collection.id, memberId: submission.memberId,
            employees: [{ name: employeeName, report: reportText }],
            createdAt: submission.updatedAt || submission.createdAt || collection.updatedAt || collection.createdAt || 0
          });
          const cleanName = String(submission.employeeNameSnapshot || '').trim().replace(/\\s+/g, ' ');
          const id = cleanName.toLocaleLowerCase();
          if (cleanName && !knownNames.has(id)) {
            await saveEmployee(cleanName, submission.updatedAt || submission.createdAt || Date.now());
            knownNames.add(id);
          }
        }
      }
      setAccountDailyReports(historyEntries.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt));
      setSavedEmployees(await getEmployees());
    }
    catch { setNotice('Could not access local document storage. Try a modern browser.'); }
  }
  useEffect(() => {
    (async () => {
      await refresh();
      await loadBackups();
      try { if ((await getBackupSnapshots()).length === 0) await createAutoBackup(); await loadBackups(); } catch { /* backup can be created after the first saved report */ }
    })();
  }, []);

  async function loadBackups() {
    try { setBackups(await getBackupSnapshots()); } catch { /* shown in backup page if storage is unavailable */ }
  }

  const historyDocuments = useMemo(() => {
    const generated = new Set(documents.map(doc => `${doc.collectionId || ''}:${(doc.employees || []).map(person => `${String(person.name || '').trim().toLowerCase()}|${String(person.report || '').trim()}`).join('||')}`));
    const accountEntries = accountDailyReports.filter(entry => !generated.has(`${entry.collectionId || ''}:${(entry.employees || []).map(person => `${String(person.name || '').trim().toLowerCase()}|${String(person.report || '').trim()}`).join('||')}`));
    return [...documents, ...accountEntries].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));
  }, [documents, accountDailyReports]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return historyDocuments;
    return historyDocuments.filter(d => {
      const employeeText = (d.employees || []).map(e => `${e.name} ${e.report}`).join(' ');
      const periodText = (d.periodEntries || []).map(person => `${person.name} ${(person.reports || []).map(entry => entry.report).join(' ')}`).join(' ');
      return [d.name, d.category, d.date, d.dateStart, d.dateEnd, d.content, employeeText, periodText]
        .some(v => String(v || '').toLowerCase().includes(q));
    });
  }, [historyDocuments, query]);

  function updateEmployee(id, field, value) {
    setEmployees(current => current.map(e => e.id === id ? { ...e, [field]: value } : e));
  }
  function addEmployee() {
    const next = blankEmployee();
    setEmployees(current => [...current, next]);
    setActiveEmployeeId(next.id);
  }
  function chooseSavedEmployee(name) {
    const targetId = activeEmployeeId || employees[0]?.id;
    if (!targetId) return;
    updateEmployee(targetId, 'name', name);
  }
  function removeEmployee(id) {
    setEmployees(current => current.length > 1 ? current.filter(e => e.id !== id) : current);
  }

  async function generate(save = true) {
    const validEmployees = employees.filter(e => e.name.trim() || e.report.trim());
    if (!validEmployees.length || validEmployees.some(e => !e.name.trim() || !e.report.trim())) {
      setNotice('Please enter both a person’s name and work report in each used block.');
      return;
    }
    const record = {
      id: crypto.randomUUID(),
      name: docTitle.trim() || 'Daily Work Report',
      category,
      date,
      employees: validEmployees.map(({ name, report }) => ({ name: name.trim(), report: report.trim() })),
      createdAt: Date.now()
    };
    const pdfRecord = { ...record, employees: record.employees.map(person => ({ ...person, name: pdfLanguage === 'roman' ? toRomanUrdu(person.name) : person.name, report: pdfLanguage === 'roman' ? toRomanUrdu(person.report) : person.report })) };
    const blob = await createPdf(pdfRecord);
    if (save) {
      await saveDocument({ ...record, blob });
      await Promise.all(validEmployees.map(e => saveEmployee(e.name)));
      await createAutoBackup();
      await refresh();
      await loadBackups();
      setNotice('Daily report PDF generated and saved to your history.');
    }
    openPdf(blob, `${record.name.replace(/[^a-z0-9-_ ]/gi, '').trim() || 'daily-report'}.pdf`);
  }

  async function reprint(doc) {
    if (doc.blob) await openPdf(doc.blob, `${doc.name || 'daily-report'}.pdf`);
    else if (doc.reportType === 'period') await openPdf(await createPeriodPdf(doc), `${doc.name || 'period-report'}.pdf`);
    else await openPdf(await createPdf(doc), `${doc.name || 'daily-report'}.pdf`);
  }

  async function buildPeriodEntries() {
    const grouped = new Map();
    documents.filter(doc => doc.reportType !== 'daily-collection' && doc.date >= periodStart && doc.date <= periodEnd).forEach(doc => {
      (doc.employees || []).forEach(employee => {
        const name = String(employee.name || '').trim().replace(/\s+/g, ' ');
        if (!name || !employee.report?.trim()) return;
        const key = name.toLocaleLowerCase();
        if (!grouped.has(key)) grouped.set(key, { name, reports: [], pdfLanguage: savedEmployees.find(person => person.name.trim().toLocaleLowerCase() === key)?.pdfLanguage || 'urdu' });
        grouped.get(key).reports.push({ date: doc.date, report: employee.report.trim() });
      });
    });
    const collections = await getCollections();
    for (const collection of collections.filter(item => item.reportDate >= periodStart && item.reportDate <= periodEnd)) {
      const submissions = (await getSubmissions(collection.id)).filter(Boolean);
      for (const submission of submissions) {
        const name = String(submission.employeeNameSnapshot || '').trim();
        const report = String(submission.reportText || '').trim();
        if (!name || !report) continue;
        const key = name.toLocaleLowerCase();
        if (!grouped.has(key)) grouped.set(key, { name, reports: [], pdfLanguage: savedEmployees.find(person => person.name.trim().toLocaleLowerCase() === key)?.pdfLanguage || 'urdu' });
        const duplicate = grouped.get(key).reports.some(entry => entry.date === collection.reportDate && entry.report === report);
        if (!duplicate) grouped.get(key).reports.push({ date: collection.reportDate, report });
      }
    }
    return [...grouped.values()].map(person => ({ ...person, reports: person.reports.sort((a, b) => a.date.localeCompare(b.date)) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  useEffect(() => {
    if (page !== 'period') return undefined;
    let cancelled = false;
    buildPeriodEntries()
      .then(entries => { if (!cancelled) setPeriodEntries(entries); })
      .catch(() => { if (!cancelled) setNotice('Could not load employee reports for this period.'); });
    return () => { cancelled = true; };
  }, [page, periodStart, periodEnd, documents]);

  async function generatePeriodReport() {
    if (!periodStart || !periodEnd || periodStart > periodEnd) { setNotice('Please select a valid start and end date.'); return; }
    const periodEntries = await buildPeriodEntries();
    if (!periodEntries.length) { setNotice('No saved employee reports were found in this date range.'); return; }
    const label = periodType === 'weekly' ? 'Weekly' : 'Monthly';
    const record = { id: crypto.randomUUID(), name: `${label} Employee Work Report`, category: `${label} HR Report`, date: periodEnd, dateStart: periodStart, dateEnd: periodEnd, reportType: 'period', periodEntries, createdAt: Date.now() };
    const pdfRecord = { ...record, periodEntries: record.periodEntries.map(person => { const language = person.pdfLanguage || pdfLanguage; return { ...person, name: language === 'roman' ? toRomanUrdu(person.name) : person.name, reports: person.reports.map(entry => ({ ...entry, report: language === 'roman' ? toRomanUrdu(entry.report) : entry.report })) }; }) };
    const blob = await createPeriodPdf(pdfRecord);
    await saveDocument({ ...record, blob });
    await createAutoBackup();
    await refresh();
    await loadBackups();
    setNotice(`${label} report generated and saved to your history.`);
    openPdf(blob, `${label.toLowerCase()}-employee-report.pdf`);
  }
  async function remove(id) {
    if (!confirm('Delete this saved report?')) return;
    await deleteDocument(id);
    await createAutoBackup();
    await refresh();
    await loadBackups();
    setNotice('Report removed.');
  }

  async function downloadBackup() {
    setBackupBusy(true);
    try {
      const payload = await buildBackupPayload(true);
      const json = JSON.stringify(payload);
      const filename = `hr-manager-backup-${today()}.json`;
      if (window.Capacitor?.isNativePlatform?.()) {
        const [{ Filesystem, Directory }, { Share }] = await Promise.all([
          import('@capacitor/filesystem'), import('@capacitor/share')
        ]);
        const base64 = btoa(unescape(encodeURIComponent(json)));
        const saved = await Filesystem.writeFile({ path: filename, data: base64, directory: Directory.Cache });
        await Share.share({ title: 'HR Manager backup', text: 'Keep this backup file safe or transfer it to your PC.', url: saved.uri, dialogTitle: 'Save or share backup' });
      } else {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
      setNotice('Backup exported. Keep this file somewhere safe.');
    } catch (error) { setNotice(`Backup failed: ${error.message || 'Storage error'}`); }
    finally { setBackupBusy(false); }
  }

  async function restoreFromFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!confirm('Restore this backup? Current local records will be replaced by the backup contents.')) return;
    setBackupBusy(true);
    try {
      const payload = JSON.parse(await file.text());
      await restoreBackupPayload(payload);
      await refresh();
      await loadBackups();
      setNotice('Backup restored successfully. Your reports are ready.');
    } catch (error) { setNotice(`Restore failed: ${error.message || 'Invalid backup file'}`); }
    finally { setBackupBusy(false); }
  }

  async function restoreLocalSnapshot(id) {
    if (!confirm('Restore this on-device snapshot? Current records will be replaced.')) return;
    setBackupBusy(true);
    try {
      const snapshot = (await getBackupSnapshots()).find(item => item.id === id);
      if (!snapshot) throw new Error('Backup snapshot not found.');
      await restoreBackupPayload(snapshot.payload);
      await refresh();
      await loadBackups();
      setNotice('On-device snapshot restored successfully.');
    } catch (error) { setNotice(`Restore failed: ${error.message || 'Storage error'}`); }
    finally { setBackupBusy(false); }
  }

  async function makeManualSnapshot() {
    setBackupBusy(true);
    try {
      await createAutoBackup();
      await loadBackups();
      setNotice('A new on-device backup snapshot has been created. Export a backup file to move it to another device.');
    } catch (error) { setNotice(`Could not create backup: ${error.message || 'Storage error'}`); }
    finally { setBackupBusy(false); }
  }

  return (
    <div className="app-shell">
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Inspectors Report <span>/</span> {page === 'collections' ? 'Daily Reports' : page === 'accounts' ? 'Accounts' : page === 'create' ? 'Create PDF Now' : page === 'period' ? 'Weekly / Monthly Reports' : page === 'history' ? 'Report History' : 'Backup & Restore'}</div>
          <div className="top-date"><CalendarDays size={15} /> {new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
        </header>
        <div className="content">
          {notice && <div className="notice"><CheckCircle2 size={17} /> {notice}<button onClick={() => setNotice('')}>×</button></div>}
          {page === 'collections' ? <DailyCollections onNotice={setNotice} onRefreshDirectory={refresh} /> : page === 'accounts' ? <EmployeeDirectory employees={savedEmployees} onRefresh={refresh} onNotice={setNotice} /> : page === 'create' ? <>
            <div className="page-heading">
              <div><div className="eyebrow">QUICK REPORT</div><h1>Create a report PDF now</h1>
                <p>Enter everyone’s updates and generate a PDF right away. To save reports one at a time, use Daily Reports.</p></div>
              <div className="heading-icon"><FileText size={25} /></div>
            </div>
            <div className="editor-layout">
              <section className="panel editor-panel">
                <div className="panel-heading"><div><h2>Report details</h2><p>Set the report title, date and category.</p></div><span className="step">01</span></div>
                <label>DOCUMENT TITLE</label>
                <input value={docTitle} onChange={e => setDocTitle(e.target.value)} placeholder="Daily Work Report" />
                <div className="field-row">
                  <div className="field"><label>CATEGORY</label>
                    <select value={category} onChange={e => setCategory(e.target.value)}>
                      {categories.map(c => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="field"><label>REPORT DATE</label>
                    <input type="date" value={date} onChange={e => setDate(e.target.value)} />
                  </div>
                </div>
                <div className="pdf-language-field"><label>PDF TEXT OUTPUT</label>
                  <select value={pdfLanguage} onChange={e => setPdfLanguage(e.target.value)}>
                    <option value="urdu">Keep original Urdu / English</option>
                    <option value="roman">Convert Urdu to Roman Urdu (approximate)</option>
                  </select>
                  <small>Original saved text is never changed. Roman Urdu conversion is approximate.</small>
                </div>

                <div className="employee-section-heading">
                  <div><div className="panel-heading text-heading"><div><h2>Employee work reports</h2><p>One block per person, in the order shown below.</p></div><span className="step">02</span></div></div>
                  <span className="employee-count">{employees.length} {employees.length === 1 ? 'person' : 'people'}</span>
                </div>

                {savedEmployees.length > 0 && (
                  <div className="recent-employees">
                    <div className="recent-employees-heading">
                      <div><strong>Recently used employees</strong><span>Names are saved when you save a report. Tap one to reuse it.</span></div>
                      <span className="recent-count">{savedEmployees.length} saved</span>
                    </div>
                    <div className="recent-employee-tools">
                      <div className="recent-search"><Search size={14} /><input value={employeeSearch} onChange={e => setEmployeeSearch(e.target.value)} placeholder="Find a saved employee..." /></div>
                      <div className="recent-name-list">
                        {savedEmployees.filter(person => person.name.toLowerCase().includes(employeeSearch.trim().toLowerCase())).slice(0, 10).map(person => (
                          <button type="button" className="recent-name-chip" key={person.id} onClick={() => chooseSavedEmployee(person.name)}><UserRound size={13} /> {person.name}</button>
                        ))}
                        {savedEmployees.filter(person => person.name.toLowerCase().includes(employeeSearch.trim().toLowerCase())).length === 0 && <span className="no-recent-names">No saved names match.</span>}
                      </div>
                    </div>
                  </div>
                )}

                <div className="employee-blocks">
                  {employees.map((employee, index) => (
                    <div className="employee-entry" key={employee.id}>
                      <div className="employee-entry-top">
                        <div className="employee-label"><span>{String(index + 1).padStart(2, '0')}</span><UserRound size={15} /> Employee report</div>
                        <button className="remove-entry" onClick={() => removeEmployee(employee.id)} disabled={employees.length === 1} title="Remove this person"><Minus size={15} /> Remove</button>
                      </div>
                      <label>PERSON'S NAME</label>
                      <input value={employee.name} onFocus={() => setActiveEmployeeId(employee.id)} onChange={e => { setActiveEmployeeId(employee.id); updateEmployee(employee.id, 'name', e.target.value); }} placeholder="Enter employee full name" />
                      <label className="report-label">DAILY WORK REPORT</label>
                      <textarea className="employee-textarea" value={employee.report}
                        onChange={e => updateEmployee(employee.id, 'report', e.target.value)}
                        placeholder={'Write this person’s completed tasks, progress, pending work, or remarks...'} />
                    </div>
                  ))}
                </div>
                <button className="add-employee-button" onClick={addEmployee}><Plus size={17} /> Add another person</button>
                <div className="action-row">
                  <button className="primary-button" onClick={() => generate(true)}><FileDown size={17} /> Generate & save PDF</button>
                  <button className="secondary-button" onClick={() => generate(false)}><Printer size={17} /> Preview / Print</button>
                </div>
              </section>
              <aside className="side-column">
                <div className="panel paper-panel">
                  <div className="panel-heading"><div><h2>PDF structure</h2><p>Preview of the report layout</p></div><span className="a4-tag">A4</span></div>
                  <div className="paper-wrap"><div className="paper report-paper">
                    <div className="paper-date">{date || today()}</div>
                    <div className="paper-report-title">{docTitle || 'Daily Work Report'}</div>
                    <div className="paper-rule" />
                    {employees.slice(0, 3).map((e, i) => <div className="paper-employee" key={e.id}>
                      <div className="paper-person">{e.name || `Person ${i + 1}`}</div>
                      <div className="paper-work">{e.report || 'Employee work report will appear here.'}</div>
                      <div className="paper-rule" />
                    </div>)}
                    {employees.length > 3 && <div className="paper-work">+ {employees.length - 3} more employee reports</div>}
                    <div className="paper-page">Page 1</div>
                  </div></div>
                  <div className="paper-spec"><span><i /> A4 · Portrait</span><span>One combined PDF</span></div>
                </div>
                <div className="tip-card"><div className="tip-icon"><Archive size={18} /></div><div><strong>One daily report, many people</strong><p>Each person gets a name heading and work section, separated by horizontal rules. Long reports continue onto additional A4 pages.</p></div></div>
              </aside>
            </div>
          </> : page === 'period' ? <>
            <div className="page-heading"><div><div className="eyebrow">CONSOLIDATED REPORTS</div><h1>Weekly / monthly reports</h1><p>Combine saved daily reports into one employee-wise PDF for the selected period.</p></div><div className="heading-icon"><CalendarDays size={25} /></div></div>
            <div className="period-layout">
              <section className="panel period-panel">
                <div className="panel-heading"><div><h2>Choose report period</h2><p>Existing daily reports are grouped automatically by employee.</p></div><span className="step">01</span></div>
                <div className="period-toggle"><button className={periodType === 'weekly' ? 'selected' : ''} onClick={() => { setPeriodType('weekly'); const d = new Date(); setPeriodEnd(d.toISOString().slice(0,10)); d.setDate(d.getDate()-6); setPeriodStart(d.toISOString().slice(0,10)); }}>Weekly report</button><button className={periodType === 'monthly' ? 'selected' : ''} onClick={() => { setPeriodType('monthly'); const d = new Date(); setPeriodEnd(d.toISOString().slice(0,10)); d.setDate(1); setPeriodStart(d.toISOString().slice(0,10)); }}>Monthly report</button></div>
                <div className="field-row period-dates"><div className="field"><label>START DATE</label><input type="date" value={periodStart} onChange={e => setPeriodStart(e.target.value)} /></div><div className="field"><label>END DATE</label><input type="date" value={periodEnd} onChange={e => setPeriodEnd(e.target.value)} /></div></div>
                <div className="period-summary"><strong>{periodEntries.length}</strong><span>employees found in this period</span><strong>{periodEntries.reduce((sum, person) => sum + person.reports.length, 0)}</strong><span>daily entries included</span></div>
                <div className="period-preview"><h3>PDF structure preview</h3>{periodEntries.length ? periodEntries.map(person => <div className="period-person-preview" key={person.name}><strong>{person.name}</strong>{person.reports.map((entry, i) => <div key={`${entry.date}-${i}`}><span>{entry.date}</span><p>{entry.report}</p></div>)}</div>) : <p className="period-empty">No employee reports found for these dates. Save daily reports first.</p>}</div>
                <button className="primary-button period-generate" onClick={generatePeriodReport}><FileDown size={17} /> Generate & save {periodType === 'weekly' ? 'weekly' : 'monthly'} PDF</button>
              </section>
              <aside className="panel period-info"><div className="tip-icon"><Archive size={18} /></div><h2>How consolidation works</h2><ol><li>Reads your saved daily reports within the selected dates.</li><li>Groups all entries under each employee's name.</li><li>Sorts each employee's entries by date.</li><li>Creates one A4 PDF with page numbers, ready to print for the CEO.</li></ol><p>Daily reports are not changed or deleted. The combined PDF is also saved in Report History.</p></aside>
            </div>
          </> : page === 'backups' ? <>
            <div className="page-heading"><div><div className="eyebrow">DATA SAFETY</div><h1>Backup & restore</h1><p>Protect your HR records and move them between your Android phone and PC.</p></div><div className="heading-icon"><ShieldCheck size={25} /></div></div>
            <div className="backup-grid">
              <section className="panel backup-panel"><div className="panel-heading"><div><h2>Manual backup</h2><p>Export a portable copy containing employees, reports and saved PDFs.</p></div><Download size={22} /></div><button className="primary-button backup-action" onClick={downloadBackup} disabled={backupBusy}><Download size={16} /> {backupBusy ? 'Working...' : 'Export backup file'}</button><p className="backup-help">Save the JSON backup somewhere safe, such as Google Drive, a USB drive or your PC. The app itself does not upload it.</p></section>
              <section className="panel backup-panel"><div className="panel-heading"><div><h2>Restore / transfer</h2><p>Import a backup made by this HR Manager on either device.</p></div><Upload size={22} /></div><label className="primary-button backup-action backup-file-label"><Upload size={16} /> Choose backup file<input type="file" accept=".json,application/json" onChange={restoreFromFile} disabled={backupBusy} /></label><p className="backup-help">Restoring replaces the current records on this device. Export a backup first if you want to keep them.</p></section>
              <section className="panel backup-panel backup-wide"><div className="panel-heading"><div><h2>Automatic on-device backups</h2><p>A compact snapshot is saved after report creation, generation and deletion. The latest five snapshots are kept.</p></div><RefreshCw size={22} /></div><button className="secondary-button" onClick={makeManualSnapshot} disabled={backupBusy}><RefreshCw size={15} /> Create snapshot now</button><div className="backup-list">{backups.length ? backups.map(item => <div className="backup-row" key={item.id}><div><strong>{new Date(item.createdAt).toLocaleString()}</strong><span>{item.kind === 'automatic' ? 'Automatic on-device snapshot' : 'Backup'} · {item.documentCount} reports · {item.employeeCount} employees</span></div><button className="text-action" onClick={() => restoreLocalSnapshot(item.id)} disabled={backupBusy}>Restore</button></div>) : <p className="backup-help">No automatic snapshots yet. Save your first report to create one.</p>}</div></section>
            </div>
            <div className="backup-warning"><ShieldCheck size={18} /><span>Automatic snapshots stay on this device. To protect against phone loss, app removal or browser data clearing, export a manual backup regularly and store it somewhere else.</span></div>
          </> : <>
            <div className="page-heading">
              <div><div className="eyebrow">YOUR DAILY REPORTS</div><h1>Report history</h1>
                <p>Find a past report and reopen its saved PDF for printing.</p></div>
              <div className="heading-icon"><Archive size={25} /></div>
            </div>
            <div className="stats-row">
              <div className="stat-card"><span>Total reports</span><strong>{historyDocuments.length}</strong><FileText /></div>
              <div className="stat-card"><span>Categories</span><strong>{new Set(historyDocuments.map(d => d.category)).size}</strong><FolderOpen /></div>
              <div className="stat-card"><span>Created today</span><strong>{historyDocuments.filter(d => d.date === today()).length}</strong><CalendarDays /></div>
            </div>
            <div className="panel history-panel">
              <div className="history-toolbar"><div><h2>Saved reports</h2><p>{filtered.length} record{filtered.length === 1 ? '' : 's'} found</p></div>
                <div className="search-box"><Search size={17} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search title, person, category, date..." /></div>
              </div>
              {filtered.length ? <div className="document-list">
                {filtered.map(doc => <div className="document-row" key={doc.id}>
                  <div className="doc-icon"><FileText size={20} /></div>
                  <div className="doc-info"><strong>{doc.name}</strong><span>{doc.category} <i /> {doc.reportType === 'period' ? `${doc.dateStart} – ${doc.dateEnd}` : doc.date} {doc.reportType === 'period' ? <><i /> {doc.periodEntries?.length || 0} employees</> : doc.employees?.length ? <><i /> {doc.employees.length} people</> : null}</span></div>
                  <div className="doc-actions"><button className="secondary-button small" onClick={() => reprint(doc)}><Printer size={15} /> Reprint</button>
                    {doc.reportType !== 'employee-daily' && <button className="icon-button delete-button" title="Delete report" onClick={() => remove(doc.id)}><Trash2 size={17} /></button>}</div>
                </div>)}
              </div> : <div className="empty-state"><div><FolderOpen size={28} /></div><strong>{query ? 'No matching reports' : 'No reports yet'}</strong><p>{query ? 'Try another search term.' : 'Your generated daily reports will appear here.'}</p>
                {!query && <button className="primary-button" onClick={() => setPage('create')}><FilePlus2 size={16} /> Create your first report</button>}</div>}
            </div>
          </>}
          <footer>Inspectors Report <span>·</span> Offline-first local document history</footer>
        </div>
      </main>
      <nav className="bottom-nav" aria-label="Main navigation">
        <button className={page === 'collections' ? 'active' : ''} onClick={() => { setPage('collections'); setMoreMenu(false); }}><Home size={19}/><span>Daily</span></button>
        <button className={page === 'accounts' ? 'active' : ''} onClick={() => { setPage('accounts'); setMoreMenu(false); }}><Users size={19}/><span>Accounts</span></button>
        <button className={page === 'create' ? 'active' : ''} onClick={() => { setPage('create'); setMoreMenu(false); }}><FilePlus2 size={19}/><span>Create</span></button>
        <button className={page === 'period' ? 'active' : ''} onClick={() => { setPage('period'); setMoreMenu(false); }}><CalendarDays size={19}/><span>Reports</span></button>
        <button className={['history','backups'].includes(page) || moreMenu ? 'active' : ''} onClick={() => setMoreMenu(value => !value)}><MoreHorizontal size={19}/><span>More</span></button>
      </nav>
      {moreMenu && <div className="more-menu">
        <button onClick={() => { setPage('history'); setMoreMenu(false); }}><Archive size={16}/> Report History</button>
        <button onClick={() => { setPage('backups'); setMoreMenu(false); }}><ShieldCheck size={16}/> Backup & Restore</button>
      </div>}
    </div>
  );
}
export default App;
