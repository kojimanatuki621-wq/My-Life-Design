export const DATABASE_NAME = "my-life-design";
export const DATABASE_VERSION = 1;

const commonIndexes = [
  { name: "by-created-at", keyPath: "createdAt" },
  { name: "by-updated-at", keyPath: "updatedAt" }
];

export const STORE_DEFINITIONS = Object.freeze({
  records: { keyPath: "id", indexes: [...commonIndexes, { name: "by-type", keyPath: "type" }, { name: "by-status", keyPath: "status" }] },
  projects: { keyPath: "id", indexes: [...commonIndexes, { name: "by-status", keyPath: "status" }] },
  relations: { keyPath: "id", indexes: [{ name: "by-source", keyPath: "sourceId" }, { name: "by-target", keyPath: "targetId" }, { name: "by-type", keyPath: "type" }] },
  history: { keyPath: "id", indexes: [{ name: "by-target", keyPath: "targetId" }, { name: "by-created-at", keyPath: "createdAt" }, { name: "by-action", keyPath: "action" }] },
  tags: { keyPath: "id", indexes: [{ name: "by-name", keyPath: "name", unique: true }] },
  attachments: { keyPath: "id", indexes: [{ name: "by-record", keyPath: "recordIds", multiEntry: true }, { name: "by-created-at", keyPath: "createdAt" }] },
  settings: { keyPath: "key", indexes: [] },
  notifications: { keyPath: "id", indexes: [{ name: "by-created-at", keyPath: "createdAt" }, { name: "by-read", keyPath: "read" }] },
  templates: { keyPath: "id", indexes: [{ name: "by-scope", keyPath: "scope" }] },
  system: { keyPath: "key", indexes: [] }
});

export function validateDatabaseConfig(config = STORE_DEFINITIONS) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new TypeError("Database store configuration must be an object.");
  }
  for (const [storeName, definition] of Object.entries(config)) {
    if (!storeName.trim() || !definition || typeof definition.keyPath !== "string" || !definition.keyPath.trim()) {
      throw new TypeError(`Invalid database store definition: ${storeName}`);
    }
    if (!Array.isArray(definition.indexes)) throw new TypeError(`Indexes for ${storeName} must be an array.`);
    const names = new Set();
    for (const index of definition.indexes) {
      if (!index || typeof index.name !== "string" || !index.name.trim() ||
          typeof index.keyPath !== "string" || !index.keyPath.trim() || names.has(index.name)) {
        throw new TypeError(`Invalid or duplicate index in store: ${storeName}`);
      }
      names.add(index.name);
    }
  }
  return true;
}
