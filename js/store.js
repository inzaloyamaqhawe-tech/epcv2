// Browser-local workspace, like the v1 presentation build: no server, no
// database. Records live in IndexedDB on this device. Every write is checked
// against the stored revision, so two open tabs cannot overwrite each other,
// and other tabs are told to reload through a BroadcastChannel.
const DB_NAME = 'bolide-epc-v2', STORE = 'workspace', FILES = 'files', KEY = 'current';
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('bolide-epc-v2') : null;
let dbPromise, state = null, queue = Promise.resolve();
const listeners = new Set();

function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); req.result.createObjectStore(FILES); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}
const request = req => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
const done = tx => new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('Storage write was cancelled')); });

export class ConflictError extends Error { constructor() { super('This workspace changed in another tab. Your view has been refreshed; please repeat the change.'); } }

export async function load(seed) {
  const db = await open();
  state = await request(db.transaction(STORE).objectStore(STORE).get(KEY));
  if (!state) {
    const fresh = await seed();
    const tx = db.transaction([STORE, FILES], 'readwrite');
    for (const [key, blob] of fresh.files || []) tx.objectStore(FILES).put(blob, key);
    delete fresh.files;
    tx.objectStore(STORE).put(fresh, KEY);
    await done(tx);
    state = fresh;
  }
  return state;
}
export const get = () => state;
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const notify = () => listeners.forEach(fn => fn(state));

// Apply a change to a copy and save it. Writes are serialised in this tab and
// rejected if another tab saved first.
export function commit(mutate, opts = {}) {
  const run = async () => {
    const db = await open();
    const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE);
    const stored = await request(store.get(KEY));
    if (stored.revision !== state.revision) { tx.abort(); state = stored; notify(); throw new ConflictError(); }
    const next = structuredClone(stored);
    const result = mutate(next);
    next.revision = stored.revision + 1;
    next.savedAt = new Date().toISOString();
    store.put(next, KEY);
    await done(tx);
    state = next;
    channel?.postMessage({ revision: next.revision });
    if (!opts.silent) notify();
    return result;
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}

export async function putFile(key, blob) { const db = await open(); const tx = db.transaction(FILES, 'readwrite'); tx.objectStore(FILES).put(blob, key); await done(tx); }
export async function getFile(key) { const db = await open(); return request(db.transaction(FILES).objectStore(FILES).get(key)); }
export async function removeFile(key) { const db = await open(); const tx = db.transaction(FILES, 'readwrite'); tx.objectStore(FILES).delete(key); await done(tx); }
export async function allFiles() {
  const db = await open(); const store = db.transaction(FILES).objectStore(FILES);
  const [keys, values] = await Promise.all([request(store.getAllKeys()), request(store.getAll())]);
  return keys.map((k, i) => [k, values[i]]);
}

// Replace the whole workspace (restore or reset). Goes through the same queue.
export function replaceAll(next, files) {
  const run = async () => {
    const db = await open();
    const tx = db.transaction([STORE, FILES], 'readwrite');
    tx.objectStore(FILES).clear();
    for (const [key, blob] of files) tx.objectStore(FILES).put(blob, key);
    next.revision = (state?.revision || 0) + 1;
    tx.objectStore(STORE).put(next, KEY);
    await done(tx);
    state = next; channel?.postMessage({ revision: next.revision }); notify();
  };
  const p = queue.then(run, run); queue = p.catch(() => {}); return p;
}

channel?.addEventListener('message', async () => {
  const db = await open();
  state = await request(db.transaction(STORE).objectStore(STORE).get(KEY));
  notify();
});
