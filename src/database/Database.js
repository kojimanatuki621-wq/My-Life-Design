import { DATABASE_NAME, DATABASE_VERSION, STORE_DEFINITIONS, validateDatabaseConfig } from "./DatabaseConfig.js";

export class Database {
  #indexedDB;
  #name;
  #version;
  #stores;
  #connection = null;
  #opening = null;

  constructor({ indexedDB = globalThis.indexedDB, name = DATABASE_NAME, version = DATABASE_VERSION, stores = STORE_DEFINITIONS } = {}) {
    if (!indexedDB) throw new Error("IndexedDB is not available in this environment.");
    if (!Number.isInteger(version) || version < 1) throw new TypeError("Database version must be a positive integer.");
    validateDatabaseConfig(stores);
    this.#indexedDB = indexedDB;
    this.#name = name;
    this.#version = version;
    this.#stores = stores;
  }

  get name() { return this.#name; }
  get version() { return this.#version; }
  get isOpen() { return this.#connection !== null; }

  open() {
    if (this.#connection) return Promise.resolve(this.#connection);
    if (this.#opening) return this.#opening;
    this.#opening = new Promise((resolve, reject) => {
      const request = this.#indexedDB.open(this.#name, this.#version);
      request.onupgradeneeded = (event) => {
        const db = request.result;
        for (const [storeName, definition] of Object.entries(this.#stores)) {
          const store = db.objectStoreNames.contains(storeName)
            ? request.transaction.objectStore(storeName)
            : db.createObjectStore(storeName, { keyPath: definition.keyPath });
          for (const index of definition.indexes) {
            if (!store.indexNames.contains(index.name)) {
              store.createIndex(index.name, index.keyPath, { unique: Boolean(index.unique), multiEntry: Boolean(index.multiEntry) });
            }
          }
        }
      };
      request.onsuccess = () => {
        this.#connection = request.result;
        this.#connection.onversionchange = () => this.close();
        resolve(this.#connection);
      };
      request.onerror = () => reject(request.error ?? new Error("Unable to open IndexedDB."));
      request.onblocked = () => reject(new Error("Database upgrade is blocked by another open tab."));
    }).finally(() => { this.#opening = null; });
    return this.#opening;
  }

  async transaction(storeNames, mode, callback) {
    const db = await this.open();
    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
    if (!names.length || names.some((name) => !db.objectStoreNames.contains(name))) {
      throw new Error("Transaction references an unknown or empty store list.");
    }
    if (!["readonly", "readwrite"].includes(mode)) throw new TypeError("Transaction mode must be readonly or readwrite.");
    const tx = db.transaction(names, mode);
    let callbackResult;
    try {
      callbackResult = callback(tx);
    } catch (error) {
      tx.abort();
      throw error;
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      tx.oncomplete = () => { if (!settled) { settled = true; resolve(callbackResult); } };
      tx.onabort = () => { if (!settled) { settled = true; reject(tx.error ?? new Error("Database transaction aborted.")); } };
      tx.onerror = () => { /* onabort supplies the final transaction error */ };
      Promise.resolve(callbackResult).catch((error) => {
        if (!settled) {
          try { tx.abort(); } catch { /* transaction may already be inactive */ }
          settled = true;
          reject(error);
        }
      });
    });
  }

  close() {
    this.#connection?.close();
    this.#connection = null;
  }
}
