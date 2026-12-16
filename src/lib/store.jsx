import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { emptyData, normaliseData, nowIso, newId, byId } from './model.js';
import { mergeData, fingerprint } from './merge.js';
import * as local from './localdb.js';
import * as drive from './drive.js';
import { fyStartYear, fyLabel, monthName } from './fy.js';
import { invoiceDoc, pdfFileName } from './pdfDocs.js';
import { pdfBlob } from './browserPdf.js';

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

const DATA_FILE = 'data.json';

export function StoreProvider({ children }) {
  const [data, setData] = useState(null);
  const [sync, setSync] = useState({ state: 'idle', message: '', lastSync: null, signedIn: drive.hasToken(), email: drive.signedInEmail(), pending: 0,
    // true once Drive has been checked (or there is nothing to check), so a new device doesn't ask for setup too early
    checked: !drive.hasToken() });
  const dataRef = useRef(null);
  const metaRef = useRef({});
  const editCount = useRef(0);
  const syncing = useRef(false);
  const timer = useRef(null);

  // ---- load from this device ----
  useEffect(() => {
    (async () => {
      const [d, meta, outbox] = await Promise.all([local.loadLocal(), local.loadMeta(), local.loadOutbox()]);
      metaRef.current = meta;
      const nd = normaliseData(d || emptyData());
      dataRef.current = nd;
      setData(nd);
      setSync((s) => ({ ...s, lastSync: meta.lastSync || null, pending: outbox.length }));
    })();
  }, []);

  const persist = useCallback(async (nd) => {
    dataRef.current = nd;
    setData(nd);
    await local.saveLocal(nd);
  }, []);

  const saveMeta = useCallback(async (patch) => {
    metaRef.current = { ...metaRef.current, ...patch };
    await local.saveMeta(metaRef.current);
  }, []);

  // ---- outbox: files waiting to go to Google Drive ----
  const addToOutbox = useCallback(async (job) => {
    const ob = await local.loadOutbox();
    const next = [...ob.filter((j) => !(job.kind === 'invoicePdf' && j.kind === 'invoicePdf' && j.invoiceId === job.invoiceId)), { id: newId('job_'), ...job }];
    await local.saveOutbox(next);
    setSync((s) => ({ ...s, pending: next.length }));
  }, []);

  const runOutbox = useCallback(async () => {
    let ob = await local.loadOutbox();
    for (const job of [...ob]) {
      try {
        const d = dataRef.current;
        if (job.kind === 'invoicePdf') {
          const inv = byId(d.invoices, job.invoiceId);
          if (inv) {
            const blob = await pdfBlob(invoiceDoc(inv, d));
            const name = pdfFileName(inv, d);
            let res;
            if (inv.pdfFileId) {
              try { res = await drive.updateFile(inv.pdfFileId, blob, 'application/pdf', name); } catch (e) { if (e instanceof drive.AuthError) throw e; res = null; }
            }
            if (!res) {
              const [y, m] = inv.date.split('-');
              const folder = await drive.folderFor(['Invoices', y, `${m}-${monthName(m)}`]);
              res = await drive.createFile(name, folder, blob, 'application/pdf');
            }
            const cur = byId(dataRef.current.invoices, inv.id);
            if (cur && cur.pdfFileId !== res.id) {
              await persist({ ...dataRef.current, invoices: dataRef.current.invoices.map((i) => (i.id === inv.id ? { ...i, pdfFileId: res.id, updatedAt: nowIso() } : i)) });
              editCount.current++;
            }
          }
        } else if (job.kind === 'file') {
          const blob = await local.getFile(job.fileKey);
          if (blob) {
            const folder = await drive.folderFor(job.folder);
            const res = await drive.createFile(job.name, folder, blob, job.mimeType || blob.type || 'application/octet-stream');
            const coll = job.collection;
            const d2 = dataRef.current;
            await persist({
              ...d2,
              [coll]: d2[coll].map((r) => (r.id !== job.recordId ? r : {
                ...r,
                updatedAt: nowIso(),
                files: (r.files || []).map((f) => (f.key === job.fileKey ? { ...f, driveId: res.id } : f)),
              })),
            });
            editCount.current++;
          }
        }
        ob = (await local.loadOutbox()).filter((j) => j.id !== job.id);
        await local.saveOutbox(ob);
        setSync((s) => ({ ...s, pending: ob.length }));
      } catch (e) {
        if (e instanceof drive.AuthError) throw e;
        console.warn('Upload failed, will retry', e);
      }
    }
  }, [persist]);

  // ---- sync with Google Drive ----
  const syncNow = useCallback(async () => {
    if (syncing.current || !dataRef.current) return;
    if (!drive.hasToken()) { setSync((s) => ({ ...s, signedIn: false, checked: true })); return; }
    if (!navigator.onLine) { setSync((s) => ({ ...s, state: 'offline', message: 'Offline – changes are saved on this device', checked: true })); return; }
    syncing.current = true;
    setSync((s) => ({ ...s, state: 'syncing', message: 'Saving to Google Drive…', signedIn: true }));
    try {
      const folder = await drive.folderFor([]);
      let fileId = metaRef.current.fileId;
      if (fileId) {
        try { const m = await drive.getMeta(fileId); if (m.trashed) fileId = null; } catch (e) { if (e instanceof drive.AuthError) throw e; fileId = null; }
      }
      if (!fileId) {
        const found = await drive.findFile(DATA_FILE, folder);
        fileId = found?.id || null;
        await saveMeta({ fileId, version: null });
      }
      const startEdits = editCount.current;
      if (!fileId) {
        const res = await drive.createFile(DATA_FILE, folder, new Blob([JSON.stringify(dataRef.current)], { type: 'application/json' }), 'application/json');
        await saveMeta({ fileId: res.id, version: res.version, dirty: false });
      } else {
        const meta = await drive.getMeta(fileId);
        let toUpload = null;
        if (String(meta.version) !== String(metaRef.current.version)) {
          const remote = normaliseData(await drive.downloadJson(fileId));
          const merged = mergeData(dataRef.current, remote);
          await persist(merged);
          if (fingerprint(merged) !== fingerprint(remote)) toUpload = merged;
          else await saveMeta({ version: meta.version, dirty: false });
        } else if (metaRef.current.dirty) {
          toUpload = dataRef.current;
        }
        if (toUpload) {
          const res = await drive.updateFile(fileId, new Blob([JSON.stringify(toUpload)], { type: 'application/json' }), 'application/json');
          await saveMeta({ version: res.version, dirty: editCount.current !== startEdits });
        }
      }
      await runOutbox();
      // Weekly safety copy in Drive/Backups
      const today = new Date().toISOString().slice(0, 10);
      if (!metaRef.current.lastBackup || today.slice(0, 7) + Math.floor(Number(today.slice(8)) / 7) !== metaRef.current.lastBackup) {
        const bf = await drive.folderFor(['Backups']);
        await drive.createFile(`backup ${today}.json`, bf, new Blob([JSON.stringify(dataRef.current)], { type: 'application/json' }), 'application/json');
        await saveMeta({ lastBackup: today.slice(0, 7) + Math.floor(Number(today.slice(8)) / 7) });
      }
      const lastSync = new Date().toISOString();
      await saveMeta({ lastSync });
      setSync((s) => ({ ...s, state: 'ok', message: 'Saved to Google Drive', lastSync, signedIn: true, email: drive.signedInEmail() }));
    } catch (e) {
      if (e instanceof drive.AuthError) {
        setSync((s) => ({ ...s, state: 'auth', message: 'Google sign-in expired – tap "Connect" to continue saving to Drive', signedIn: false }));
      } else {
        setSync((s) => ({ ...s, state: 'error', message: e.message || String(e) }));
      }
    } finally {
      syncing.current = false;
      setSync((s) => (s.checked ? s : { ...s, checked: true }));
      if (metaRef.current.dirty && editCount.current) schedule(3000);
    }
  }, [persist, runOutbox, saveMeta]); // eslint-disable-line react-hooks/exhaustive-deps

  const schedule = useCallback((ms = 2000) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => syncNow(), ms);
  }, [syncNow]);

  useEffect(() => {
    if (!data) return undefined;
    if (drive.hasToken()) syncNow();
    const onOnline = () => syncNow();
    const onVisible = () => { if (document.visibilityState === 'visible') syncNow(); };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    const iv = setInterval(() => syncNow(), 5 * 60 * 1000);
    return () => { window.removeEventListener('online', onOnline); document.removeEventListener('visibilitychange', onVisible); clearInterval(iv); };
  }, [data === null]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- changing data ----
  const commit = useCallback(async (nd) => {
    editCount.current++;
    await persist(nd);
    await saveMeta({ dirty: true });
    schedule();
  }, [persist, saveMeta, schedule]);

  const api = useMemo(() => ({
    /** Add or update a record in a collection. Returns the saved record. */
    async save(collection, record) {
      const d = dataRef.current;
      const ts = nowIso();
      const rec = { ...record, id: record.id || newId(collection.slice(0, 3) + '_'), createdAt: record.createdAt || ts, updatedAt: ts };
      const exists = d[collection].some((r) => r.id === rec.id);
      await commit({ ...d, [collection]: exists ? d[collection].map((r) => (r.id === rec.id ? rec : r)) : [...d[collection], rec] });
      return rec;
    },
    async saveMany(changes) {
      // changes: { clients: [...], projects: [...], ... }
      const d = { ...dataRef.current };
      const ts = nowIso();
      for (const [coll, recs] of Object.entries(changes)) {
        const map = new Map(d[coll].map((r) => [r.id, r]));
        for (const r of recs) map.set(r.id, { createdAt: ts, ...r, updatedAt: ts });
        d[coll] = [...map.values()];
      }
      await commit(d);
    },
    /** Delete (kept as a hidden marker so the deletion also syncs to other devices). */
    async remove(collection, id) {
      const d = dataRef.current;
      await commit({ ...d, [collection]: d[collection].map((r) => (r.id === id ? { id: r.id, deleted: true, updatedAt: nowIso() } : r)) });
    },
    async setBusiness(patch) {
      const d = dataRef.current;
      await commit({ ...d, business: { ...d.business, ...patch, updatedAt: nowIso() } });
    },
    async replaceAll(nd) {
      await commit(normaliseData(nd));
    },
    async apply(fn) {
      await commit(fn(dataRef.current));
    },
    queuePdf: (invoiceId) => addToOutbox({ kind: 'invoicePdf', invoiceId }),
    /** Keep an uploaded original on this device and queue it for Drive. Returns the file entry. */
    async keepFile(file, { collection, recordId, folder }) {
      const key = newId('file_');
      await local.putFile(key, file);
      await addToOutbox({ kind: 'file', fileKey: key, name: file.name, mimeType: file.type, folder, collection, recordId });
      return { key, name: file.name, size: file.size, type: file.type };
    },
    getLocalFile: (key) => local.getFile(key),
    syncNow,
    async connect() {
      await drive.signIn({ interactive: true });
      setSync((s) => ({ ...s, signedIn: true, email: drive.signedInEmail() }));
      await syncNow();
    },
    disconnect() {
      drive.signOut();
      saveMeta({ fileId: null, version: null });
      setSync((s) => ({ ...s, signedIn: false, email: '', state: 'idle', message: '' }));
    },
  }), [commit, syncNow, addToOutbox, saveMeta]);

  const value = useMemo(() => ({ data, sync, ...api }), [data, sync, api]);
  if (!data) return <div className="boot">Loading…</div>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export { fyStartYear, fyLabel };
