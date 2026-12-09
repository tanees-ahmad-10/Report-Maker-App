const DB_NAME = 'text-to-pdf-manager';
const STORE = 'documents';
const EMPLOYEE_STORE = 'employees';
const BACKUP_STORE = 'backups';
const COLLECTION_STORE = 'collections';
const SUBMISSION_STORE = 'submissions';
const PDF_VERSION_STORE = 'pdfVersions';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 4);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt');
        store.createIndex('category', 'category');
      }
      if (!db.objectStoreNames.contains(EMPLOYEE_STORE)) {
        db.createObjectStore(EMPLOYEE_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(BACKUP_STORE)) {
        const backups = db.createObjectStore(BACKUP_STORE, { keyPath: 'id' });
        backups.createIndex('createdAt', 'createdAt');
      }
      if (!db.objectStoreNames.contains(COLLECTION_STORE)) {
        const collections = db.createObjectStore(COLLECTION_STORE, { keyPath: 'id' });
        collections.createIndex('reportDate', 'reportDate');
        collections.createIndex('status', 'status');
      }
      if (!db.objectStoreNames.contains(SUBMISSION_STORE)) {
        const submissions = db.createObjectStore(SUBMISSION_STORE, { keyPath: 'id' });
        submissions.createIndex('collectionId', 'collectionId');
        submissions.createIndex('employeeId', 'employeeId');
      }
      if (!db.objectStoreNames.contains(PDF_VERSION_STORE)) {
        const versions = db.createObjectStore(PDF_VERSION_STORE, { keyPath: 'id' });
        versions.createIndex('collectionId', 'collectionId');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getAllFrom(db, storeName) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveDocument(document) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(document);
    tx.oncomplete = () => resolve(document);
    tx.onerror = () => reject(tx.error);
  });
}
export async function getDocuments() {
  const db = await openDatabase();
  const docs = await getAllFrom(db, STORE);
  return docs.sort((a, b) => b.createdAt - a.createdAt);
}
export async function deleteDocument(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}
export async function getEmployees() {
  const db = await openDatabase();
  return (await getAllFrom(db, EMPLOYEE_STORE)).sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
}
export async function saveEmployee(name, lastUsedAt = Date.now()) {
  const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
  if (!cleanName) return null;
  const db = await openDatabase();
  const id = cleanName.toLocaleLowerCase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EMPLOYEE_STORE, 'readwrite');
    const store = tx.objectStore(EMPLOYEE_STORE);
    const request = store.get(id);
    let saved;
    request.onsuccess = () => {
      const existing = request.result;
      saved = { id, name: existing?.name || cleanName, lastUsedAt: Math.max(existing?.lastUsedAt || 0, lastUsedAt), active: existing?.active !== false };
      store.put(saved);
    };
    tx.oncomplete = () => resolve(saved);
    tx.onerror = () => reject(tx.error);
  });
}
export async function setEmployeeActive(id, active) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EMPLOYEE_STORE, 'readwrite');
    const store = tx.objectStore(EMPLOYEE_STORE);
    const request = store.get(id);
    request.onsuccess = () => { if (request.result) store.put({ ...request.result, active: Boolean(active) }); };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveCollection(collection) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(COLLECTION_STORE, 'readwrite');
    tx.objectStore(COLLECTION_STORE).put(collection);
    tx.oncomplete = () => resolve(collection);
    tx.onerror = () => reject(tx.error);
  });
}
export async function getCollections() {
  const db = await openDatabase();
  return (await getAllFrom(db, COLLECTION_STORE)).sort((a, b) => (b.reportDate || '').localeCompare(a.reportDate || '') || (b.updatedAt || 0) - (a.updatedAt || 0));
}
export async function getCollectionById(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(COLLECTION_STORE, 'readonly').objectStore(COLLECTION_STORE).get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}
export async function saveCollectionMember(member) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(COLLECTION_STORE, 'readwrite');
    const request = tx.objectStore(COLLECTION_STORE).get(member.collectionId);
    request.onsuccess = () => {
      const collection = request.result;
      if (!collection) {
        tx.abort();
        return;
      }
      const members = collection.members || [];
      const existingIndex = members.findIndex(item => item.id === member.id);
      if (existingIndex >= 0) members[existingIndex] = member;
      else members.push(member);
      collection.members = members;
      const activeMembers = members.filter(item => item.status !== 'removed');
      if (collection.status !== 'finalized') {
        collection.status = activeMembers.every(item => item.status === 'received') ? 'completed' : 'in_progress';
      }
      collection.updatedAt = Date.now();
      tx.objectStore(COLLECTION_STORE).put(collection);
    };
    tx.oncomplete = () => resolve(member);
    tx.onerror = () => reject(tx.error || new Error('Could not save collection member.'));
    tx.onabort = () => reject(tx.error || new Error('Collection was not found.'));
  });
}
export async function saveSubmission(submission) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([SUBMISSION_STORE, COLLECTION_STORE], 'readwrite');
    const collectionRequest = tx.objectStore(COLLECTION_STORE).get(submission.collectionId);
    collectionRequest.onsuccess = () => {
      const collection = collectionRequest.result;
      const member = collection?.members?.find(item => item.id === submission.memberId);
      if (!collection || !member || member.status === 'removed') {
        tx.abort();
        return;
      }
      tx.objectStore(SUBMISSION_STORE).put(submission);
      collection.members = collection.members.map(item => item.id === submission.memberId
        ? { ...item, status: 'received', submittedAt: submission.submittedAt, updatedAt: submission.updatedAt }
        : item);
      const active = collection.members.filter(item => item.status !== 'removed');
      collection.status = active.every(item => item.status === 'received') ? 'completed' : 'in_progress';
      collection.updatedAt = Date.now();
      tx.objectStore(COLLECTION_STORE).put(collection);
    };
    tx.oncomplete = () => resolve(submission);
    tx.onerror = () => reject(tx.error || new Error('Could not save submission.'));
    tx.onabort = () => reject(tx.error || new Error('Collection member is unavailable.'));
  });
}
export async function getSubmissions(collectionId) {
  const db = await openDatabase();
  const all = await getAllFrom(db, SUBMISSION_STORE);
  return all.filter(item => item.collectionId === collectionId).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}
export async function savePdfVersion(version) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([PDF_VERSION_STORE, COLLECTION_STORE], 'readwrite');
    tx.objectStore(PDF_VERSION_STORE).put(version);
    const req = tx.objectStore(COLLECTION_STORE).get(version.collectionId);
    req.onsuccess = () => {
      const collection = req.result;
      if (collection) {
        collection.currentVersion = Math.max(collection.currentVersion || 0, version.versionNumber || 1);
        collection.updatedAt = Date.now();
        tx.objectStore(COLLECTION_STORE).put(collection);
      }
    };
    tx.oncomplete = () => resolve(version);
    tx.onerror = () => reject(tx.error);
  });
}
export async function getPdfVersions(collectionId) {
  const db = await openDatabase();
  return (await getAllFrom(db, PDF_VERSION_STORE)).filter(item => item.collectionId === collectionId).sort((a, b) => b.versionNumber - a.versionNumber);
}

function blobToDataUrl(blob) {
  if (!blob) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
function dataUrlToBlob(dataUrl) {
  if (!dataUrl) return null;
  const [meta, data] = dataUrl.split(',');
  const mime = meta.match(/data:(.*?);base64/)?.[1] || 'application/octet-stream';
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function buildBackupPayload(includePdfFiles = true) {
  const db = await openDatabase();
  const [documents, employees, collections, submissions, pdfVersions] = await Promise.all([
    getAllFrom(db, STORE), getAllFrom(db, EMPLOYEE_STORE), getAllFrom(db, COLLECTION_STORE),
    getAllFrom(db, SUBMISSION_STORE), getAllFrom(db, PDF_VERSION_STORE)
  ]);
  const portableDocuments = await Promise.all(documents.map(async doc => ({ ...doc, blob: includePdfFiles ? await blobToDataUrl(doc.blob) : null })));
  const portableVersions = await Promise.all(pdfVersions.map(async version => ({ ...version, blob: includePdfFiles ? await blobToDataUrl(version.blob) : null })));
  return {
    format: 'hr-daily-report-manager-backup',
    version: 2,
    createdAt: Date.now(),
    documents: portableDocuments,
    employees,
    collections,
    submissions,
    pdfVersions: portableVersions
  };
}
export async function createAutoBackup() {
  const payload = await buildBackupPayload(false);
  const db = await openDatabase();
  const backup = {
    id: `auto-${payload.createdAt}`,
    createdAt: payload.createdAt,
    kind: 'automatic',
    documentCount: payload.documents.length,
    employeeCount: payload.employees.length,
    collectionCount: payload.collections.length,
    payload
  };
  await new Promise((resolve, reject) => {
    const tx = db.transaction(BACKUP_STORE, 'readwrite');
    const store = tx.objectStore(BACKUP_STORE);
    store.put(backup);
    const request = store.getAll();
    request.onsuccess = () => {
      const old = request.result.filter(item => item.kind === 'automatic').sort((a, b) => b.createdAt - a.createdAt).slice(5);
      old.forEach(item => store.delete(item.id));
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  return backup;
}
export async function getBackupSnapshots() {
  const db = await openDatabase();
  return (await getAllFrom(db, BACKUP_STORE)).sort((a, b) => b.createdAt - a.createdAt);
}
export async function restoreBackupPayload(payload) {
  if (!payload || payload.format !== 'hr-daily-report-manager-backup' || !Array.isArray(payload.documents) || !Array.isArray(payload.employees)) {
    throw new Error('This file is not a valid HR Manager backup.');
  }
  const db = await openDatabase();
  const docs = await Promise.all(payload.documents.map(async doc => ({ ...doc, blob: dataUrlToBlob(doc.blob) })));
  const versions = await Promise.all((payload.pdfVersions || []).map(async item => ({ ...item, blob: dataUrlToBlob(item.blob) })));
  const collections = Array.isArray(payload.collections) ? payload.collections : [];
  const submissions = Array.isArray(payload.submissions) ? payload.submissions : [];
  await new Promise((resolve, reject) => {
    const tx = db.transaction([STORE, EMPLOYEE_STORE, COLLECTION_STORE, SUBMISSION_STORE, PDF_VERSION_STORE], 'readwrite');
    const docStore = tx.objectStore(STORE), employeeStore = tx.objectStore(EMPLOYEE_STORE);
    docStore.clear(); employeeStore.clear();
    tx.objectStore(COLLECTION_STORE).clear(); tx.objectStore(SUBMISSION_STORE).clear(); tx.objectStore(PDF_VERSION_STORE).clear();
    docs.forEach(doc => docStore.put(doc));
    payload.employees.forEach(person => employeeStore.put(person));
    collections.forEach(item => tx.objectStore(COLLECTION_STORE).put(item));
    submissions.forEach(item => tx.objectStore(SUBMISSION_STORE).put(item));
    versions.forEach(item => tx.objectStore(PDF_VERSION_STORE).put(item));
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Restore was cancelled.'));
  });
  await createAutoBackup();
}

export async function saveEmployeeRecord(person, previousId = null) {
  const cleanName = String(person?.name || '').trim().replace(/\s+/g, ' ');
  if (!cleanName) throw new Error('Employee name is required.');
  const id = cleanName.toLocaleLowerCase();
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(EMPLOYEE_STORE, 'readwrite');
    const store = tx.objectStore(EMPLOYEE_STORE);
    if (previousId && previousId !== id) store.delete(previousId);
    const request = store.get(id);
    let saved;
    request.onsuccess = () => {
      const existing = request.result;
      saved = { ...existing, ...person, id, name: cleanName, active: person.active !== false,
        lastUsedAt: Math.max(existing?.lastUsedAt || 0, person.lastUsedAt || 0) };
      store.put(saved);
    };
    tx.oncomplete = () => resolve(saved);
    tx.onerror = () => reject(tx.error || new Error('Could not save employee.'));
  });
}
