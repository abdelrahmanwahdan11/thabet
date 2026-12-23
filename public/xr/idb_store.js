/**
 * THABIT (ثابت) — IndexedDB Local-First Persistence Adapter
 * Schema v1. Keeps structured metadata and binary Blobs (source images & GLBs)
 * out of localStorage (SSOT Section 19 & 40).
 */
(function () {
  if (window.ThabitIDB) return;

  const DB_NAME = 'thabit_ar_local_db';
  const DB_VERSION = 1;
  const STORES = [
    'kv_records',   // key -> JSON string (projects, models, jobs, scenes, consents, audit, memory, qa)
    'blobs',        // key -> { data: ArrayBuffer, mimeType, size, updatedAt }
  ];

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        return reject(new Error('IndexedDB unavailable'));
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name);
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
    });
    return dbPromise;
  }

  async function putJson(key, jsonString) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('kv_records', 'readwrite');
      tx.objectStore('kv_records').put(String(jsonString), String(key));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getJson(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('kv_records', 'readonly');
      const req = tx.objectStore('kv_records').get(String(key));
      req.onsuccess = () => resolve(req.result === undefined ? null : String(req.result));
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteKey(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['kv_records', 'blobs'], 'readwrite');
      tx.objectStore('kv_records').delete(String(key));
      tx.objectStore('blobs').delete(String(key));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function putBlobBase64(key, base64, mimeType) {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('blobs', 'readwrite');
      tx.objectStore('blobs').put({
        data: bytes.buffer,
        mimeType: mimeType || 'application/octet-stream',
        size: bytes.byteLength,
        updatedAt: new Date().toISOString(),
      }, String(key));
      tx.oncomplete = () => resolve(bytes.byteLength);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getBlobUrl(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('blobs', 'readonly');
      const req = tx.objectStore('blobs').get(String(key));
      req.onsuccess = () => {
        const rec = req.result;
        if (!rec || !rec.data) return resolve(null);
        const blob = new Blob([rec.data], { type: rec.mimeType || 'application/octet-stream' });
        resolve(URL.createObjectURL(blob));
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function getBlobBase64(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('blobs', 'readonly');
      const req = tx.objectStore('blobs').get(String(key));
      req.onsuccess = () => {
        const rec = req.result;
        if (!rec || !rec.data) return resolve(null);
        const bytes = new Uint8Array(rec.data);
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        resolve(JSON.stringify({
          base64: btoa(binary),
          mimeType: rec.mimeType,
          size: rec.size,
        }));
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function getStorageEstimate() {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      return JSON.stringify({
        usageBytes: est.usage || 0,
        quotaBytes: est.quota || 0,
      });
    }
    return JSON.stringify({ usageBytes: 0, quotaBytes: 0 });
  }

  async function clearAll() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['kv_records', 'blobs'], 'readwrite');
      tx.objectStore('kv_records').clear();
      tx.objectStore('blobs').clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  window.ThabitIDB = {
    putJson,
    getJson,
    deleteKey,
    putBlobBase64,
    getBlobUrl,
    getBlobBase64,
    getStorageEstimate,
    clearAll,
  };
})();
