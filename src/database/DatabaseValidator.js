import { STORE_DEFINITIONS, validateDatabaseConfig } from "./DatabaseConfig.js";

export class DatabaseValidator {
  static validateConfig(config = STORE_DEFINITIONS) {
    return validateDatabaseConfig(config);
  }

  static validateRecord(record) {
    const errors = [];
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      return { valid: false, errors: ["Record must be an object."] };
    }
    if (typeof record.id !== "string" || !record.id.trim()) errors.push("Record id must be a non-empty string.");
    if (typeof record.type !== "string" || !record.type.trim()) errors.push("Record type must be a non-empty string.");
    if (typeof record.createdAt !== "string" || Number.isNaN(Date.parse(record.createdAt))) errors.push("Record createdAt must be a valid date string.");
    if (typeof record.updatedAt !== "string" || Number.isNaN(Date.parse(record.updatedAt))) errors.push("Record updatedAt must be a valid date string.");
    if (record.tags !== undefined && (!Array.isArray(record.tags) || record.tags.some((tag) => typeof tag !== "string"))) {
      errors.push("Record tags must be an array of strings.");
    }
    return { valid: errors.length === 0, errors };
  }
}
