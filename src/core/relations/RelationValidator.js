export const RELATION_TYPES = Object.freeze([
  "PURPOSE_MEANS",
  "PARENT_CHILD",
  "CAUSE_RESULT",
  "REFERENCE",
  "DEVELOPMENT",
  "ASSOCIATION"
]);

export class RelationValidator {
  static validate(relation) {
    const errors = [];
    if (!relation || typeof relation !== "object" || Array.isArray(relation)) return { valid: false, errors: ["Relation must be an object."] };
    for (const field of ["id", "sourceId", "targetId"]) {
      if (typeof relation[field] !== "string" || !relation[field].trim()) errors.push(`Relation ${field} must be a non-empty string.`);
    }
    if (relation.sourceId && relation.sourceId === relation.targetId) errors.push("A record cannot be related to itself.");
    if (!RELATION_TYPES.includes(relation.type)) errors.push("Relation type is not supported.");
    if (typeof relation.reason !== "string") errors.push("Relation reason must be a string.");
    if (relation.strength !== undefined && (!Number.isFinite(relation.strength) || relation.strength < 0 || relation.strength > 1)) errors.push("Relation strength must be between 0 and 1.");
    for (const field of ["createdAt", "updatedAt"]) {
      if (typeof relation[field] !== "string" || Number.isNaN(Date.parse(relation[field]))) errors.push(`Relation ${field} must be a valid date string.`);
    }
    if (!Number.isInteger(relation.version) || relation.version < 1) errors.push("Relation version must be a positive integer.");
    return { valid: errors.length === 0, errors };
  }

  static assertValid(relation) {
    const result = this.validate(relation);
    if (!result.valid) throw new TypeError(result.errors.join(" "));
    return relation;
  }
}
