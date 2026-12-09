import { useMemo, useState } from 'react';
import { Search, Plus, Pencil, UserRound, UserCheck, UserX, X, Save } from 'lucide-react';
import { saveEmployeeRecord, setEmployeeActive } from './services/database';

export default function EmployeeDirectory({ employees, onRefresh, onNotice }) {
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const activeCount = employees.filter(person => person.active !== false).length;
  const filtered = useMemo(() => employees.filter(person => person.name.toLowerCase().includes(query.trim().toLowerCase())), [employees, query]);
  function startAdd() { setEditingId(null); setName(''); setShowForm(true); }
  function startEdit(person) { setEditingId(person.id); setName(person.name); setShowForm(true); }
  function closeForm() { setShowForm(false); setEditingId(null); setName(''); }
  async function save() {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!clean) { onNotice('Enter an employee name.'); return; }
    const id = clean.toLocaleLowerCase();
    if (employees.some(person => person.id === id && person.id !== editingId)) { onNotice('An employee with this name already exists.'); return; }
    setBusy(true);
    try {
      const previous = employees.find(person => person.id === editingId);
      await saveEmployeeRecord({ id, name: clean, active: previous?.active !== false, lastUsedAt: previous?.lastUsedAt || Date.now() }, editingId);
      await onRefresh(); closeForm(); onNotice(editingId ? 'Employee account updated.' : 'Employee account added.');
    } catch (error) { onNotice(error.message || 'Could not save employee.'); }
    finally { setBusy(false); }
  }
  async function toggle(person) {
    try {
      await setEmployeeActive(person.id, person.active === false); await onRefresh();
      onNotice(person.active === false ? 'Employee activated.' : 'Employee deactivated. Existing reports were preserved.');
    } catch (error) { onNotice(error.message || 'Could not update employee status.'); }
  }
  return <div className="accounts-page">
    <div className="page-heading"><div><div className="eyebrow">EMPLOYEE DIRECTORY</div><h1>Accounts</h1><p>Manage the permanent employee list used across your reports.</p></div><div className="heading-icon"><UserRound size={25}/></div></div>
    <div className="stats-row account-stats">
      <div className="stat-card"><span>Total employees</span><strong>{employees.length}</strong><UserRound/></div>
      <div className="stat-card"><span>Active</span><strong>{activeCount}</strong><UserCheck/></div>
      <div className="stat-card"><span>Inactive</span><strong>{employees.length-activeCount}</strong><UserX/></div>
    </div>
    <section className="panel history-panel account-panel">
      <div className="history-toolbar"><div><h2>Employee accounts</h2><p>{filtered.length} employee{filtered.length === 1 ? '' : 's'} found</p></div><div className="search-box"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search employee name..."/></div></div>
      {filtered.length ? <div className="account-list">{filtered.map(person => <article className="account-row" key={person.id}>
        <div className="account-avatar"><UserRound size={18}/></div><div className="account-person"><strong>{person.name}</strong><span>{person.active === false ? 'Inactive account' : 'Active account'}</span></div>
        <span className={`account-status ${person.active === false ? 'inactive' : 'active'}`}>{person.active === false ? 'Inactive' : 'Active'}</span>
        <div className="account-actions"><button className="icon-button" title="Edit employee" onClick={() => startEdit(person)}><Pencil size={16}/></button><button className="text-action" onClick={() => toggle(person)}>{person.active === false ? 'Activate' : 'Deactivate'}</button></div>
      </article>)}</div> : <div className="empty-state"><div><UserRound size={28}/></div><strong>{query ? 'No employees found' : 'No employee accounts yet'}</strong><p>{query ? 'Try a different name.' : 'Add your first employee to start building the directory.'}</p><button className="primary-button" onClick={startAdd}><Plus size={16}/> Add employee</button></div>}
    </section>
    <button className="account-add-fab" onClick={startAdd} aria-label="Add employee"><Plus size={22}/></button>
    {showForm && <div className="account-modal-backdrop" role="presentation" onClick={event => { if (event.target === event.currentTarget) closeForm(); }}>
      <section className="panel account-modal" role="dialog" aria-modal="true" aria-labelledby="account-form-title">
        <div className="panel-heading"><div><h2 id="account-form-title">{editingId ? 'Edit employee' : 'Add employee'}</h2><p>Employee names are kept on this device.</p></div><button className="icon-button" onClick={closeForm}><X size={19}/></button></div>
        <label htmlFor="account-name">EMPLOYEE FULL NAME</label><input id="account-name" className="simple-report-input" autoFocus value={name} onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') save(); }} placeholder="Enter full name"/>
        <div className="simple-report-actions"><button className="primary-button" disabled={busy} onClick={save}><Save size={15}/>{busy ? 'Saving…' : 'Save employee'}</button><button className="secondary-button" onClick={closeForm} disabled={busy}>Cancel</button></div>
      </section>
    </div>}
  </div>;
}
