import { isLifecycleState } from "./Record.js";

export class RecordValidator {
  static validate(record) {
    const errors = [];
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      return { valid: false, errors: ["Record must be an object."] };
    }
    if (!nonEmpty(record.id)) errors.push("Record id must be a non-empty string.");
    if (!nonEmpty(record.type)) errors.push("Record type must be a non-empty string.");
    if (typeof record.title !== "string" || !record.title.trim()) errors.push("Record title must be a non-empty string.");
    for (const field of ["createdAt", "updatedAt"]) {
      if (typeof record[field] !== "string" || Number.isNaN(Date.parse(record[field]))) errors.push(`Record ${field} must be a valid date string.`);
    }
    if (!Number.isInteger(record.version) || record.version < 1) errors.push("Record version must be a positive integer.");
    if (record.summary !== undefined && typeof record.summary !== "string") errors.push("Record summary must be a string.");
    for (const field of ["tags", "projectIds"]) {
      if (!Array.isArray(record[field]) || record[field].some((item) => typeof item !== "string" || !item.trim())) {
        errors.push(`Record ${field} must be an array of non-empty strings.`);
      }
    }
    if (Array.isArray(record.projectIds) && new Set(record.projectIds).size !== record.projectIds.length) errors.push("Record projectIds must not contain duplicates.");
    if (record.favorite !== undefined && typeof record.favorite !== "boolean") errors.push("Record favorite must be a boolean.");
    if (!isLifecycleState(record.lifecycleState)) errors.push("Record lifecycleState is invalid.");
    if (!record.data || typeof record.data !== "object" || Array.isArray(record.data)) errors.push("Record data must be an object.");
    if (record.status !== undefined && typeof record.status !== "string") errors.push("Record status must be a string when provided.");
    return { valid: errors.length === 0, errors };
  }

  static assertValid(record) {
    const result = this.validate(record);
    if (!result.valid) throw new TypeError(result.errors.join(" "));
    return record;
  }
}

function nonEmpty(value) { return typeof value === "string" && value.trim().length > 0; }
