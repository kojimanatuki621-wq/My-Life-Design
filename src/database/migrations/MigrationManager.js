/**
 * IndexedDB schema changes must run synchronously inside onupgradeneeded.
 * This registry documents ordered application-data migrations; migrations
 * must be deterministic and must never silently discard user data.
 */
export class MigrationManager {
  #migrations = new Map();

  register(version, migration) {
    if (!Number.isInteger(version) || version < 1) throw new TypeError("Migration version must be a positive integer.");
    if (typeof migration !== "function") throw new TypeError("Migration must be a function.");
    if (this.#migrations.has(version)) throw new Error(`Migration already registered: ${version}`);
    this.#migrations.set(version, migration);
    return this;
  }

  getPending(currentVersion, targetVersion) {
    if (!Number.isInteger(currentVersion) || !Number.isInteger(targetVersion) || currentVersion > targetVersion) {
      throw new RangeError("Invalid migration version range.");
    }
    return [...this.#migrations.keys()].filter((version) => version > currentVersion && version <= targetVersion).sort((a, b) => a - b);
  }

  async run(currentVersion, targetVersion, context) {
    const pending = this.getPending(currentVersion, targetVersion);
    for (const version of pending) await this.#migrations.get(version)(context);
    return pending;
  }
}
