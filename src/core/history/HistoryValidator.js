export class HistoryValidator {
  static validate(entry) {
    const errors = [];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return { valid: false, errors: ["History entry must be an object."] };
    for (const field of ["id", "targetId", "targetType", "action", "source"]) {
      if (typeof entry[field] !== "string" || !entry[field].trim()) errors.push(`History ${field} must be a non-empty string.`);
    }
    if (typeof entry.createdAt !== "string" || Number.isNaN(Date.parse(entry.createdAt))) errors.push("History createdAt must be a valid date string.");
    if (!Array.isArray(entry.changedFields) || entry.changedFields.some((field) => typeof field !== "string")) errors.push("History changedFields must be an array of strings.");
    for (const field of ["before", "after"]) {
      const value = entry[field];
      if (value !== null && value !== undefined && (!value || typeof value !== "object" || Array.isArray(value))) errors.push(`History ${field} must be an object or null.`);
    }
    if (entry.reason !== undefined && typeof entry.reason !== "string") errors.push("History reason must be a string.");
    return { valid: errors.length === 0, errors };
  }
  static assertValid(entry) {
    const result = this.validate(entry);
    if (!result.valid) throw new TypeError(result.errors.join(" "));
    return entry;
  }
}
