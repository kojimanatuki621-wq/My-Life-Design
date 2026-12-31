export class Repository {
  constructor({ database, storeName }) {
    if (!database || typeof database.transaction !== "function") throw new TypeError("A Database instance is required.");
    if (typeof storeName !== "string" || !storeName.trim()) throw new TypeError("Store name is required.");
    this.database = database;
    this.storeName = storeName;
  }

  async get(id) {
    return this.database.transaction(this.storeName, "readonly", (tx) =>
      requestResult(tx.objectStore(this.storeName).get(id)));
  }

  async getAll({ index, query, count } = {}) {
    return this.database.transaction(this.storeName, "readonly", (tx) => {
      const store = tx.objectStore(this.storeName);
      const source = index ? store.index(index) : store;
      return requestResult(source.getAll(query ?? null, count));
    });
  }

  async put(value) {
    if (!value || typeof value !== "object") throw new TypeError("Repository value must be an object.");
    return this.database.transaction(this.storeName, "readwrite", (tx) =>
      requestResult(tx.objectStore(this.storeName).put(value)));
  }

  async delete(id) {
    return this.database.transaction(this.storeName, "readwrite", (tx) =>
      requestResult(tx.objectStore(this.storeName).delete(id)));
  }

  async count(query) {
    return this.database.transaction(this.storeName, "readonly", (tx) =>
      requestResult(tx.objectStore(this.storeName).count(query ?? null)));
  }
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}
