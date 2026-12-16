// Local copy on this device (IndexedDB) – the app works fully offline from this.
import { createStore, get, set, del, keys } from 'idb-keyval';

const dataStore = createStore('11-studio-billing', 'data');
const fileStore = createStore('11-studio-files', 'files');

export const loadLocal = () => get('data', dataStore);
export const saveLocal = (d) => set('data', d, dataStore);
export const loadMeta = async () => (await get('meta', dataStore)) || {};
export const saveMeta = (m) => set('meta', m, dataStore);

export const loadOutbox = async () => (await get('outbox', dataStore)) || [];
export const saveOutbox = (o) => set('outbox', o, dataStore);

/** Original files (uploads) kept on this device until they reach Google Drive. */
export const putFile = (key, blob) => set(key, blob, fileStore);
export const getFile = (key) => get(key, fileStore);
export const delFile = (key) => del(key, fileStore);
export const fileKeys = () => keys(fileStore);
