import { PROJECT_STATUSES_LIST, PROJECT_PROGRESS_MODES, PROJECT_LIFECYCLE_STATES } from "./Project.js";

export class ProjectValidator {
  static validate(project) {
    const errors = [];
    if (!project || typeof project !== "object" || Array.isArray(project)) return { valid: false, errors: ["Project must be an object."] };
    if (typeof project.id !== "string" || !project.id.trim()) errors.push("Project id must be a non-empty string.");
    if (typeof project.name !== "string" || !project.name.trim()) errors.push("Project name must be a non-empty string.");
    if (project.description !== undefined && typeof project.description !== "string") errors.push("Project description must be a string.");
    if (project.parentId !== null && project.parentId !== undefined && (typeof project.parentId !== "string" || !project.parentId.trim())) errors.push("Project parentId must be null or a non-empty string.");
    if (!PROJECT_STATUSES_LIST.includes(project.status)) errors.push("Project status is not supported.");
    if (!PROJECT_PROGRESS_MODES.includes(project.progressMode)) errors.push("Project progressMode is not supported.");
    if (project.progressMode === "AUTO" && project.manualProgress !== null) errors.push("Automatic progress must not store manualProgress.");
    if (project.progressMode === "MANUAL" && (!Number.isFinite(project.manualProgress) || project.manualProgress < 0 || project.manualProgress > 100)) errors.push("Manual progress must be between 0 and 100.");
    if (!Array.isArray(project.tags) || project.tags.some((tag) => typeof tag !== "string" || !tag.trim())) errors.push("Project tags must be an array of non-empty strings.");
    if (project.favorite !== undefined && typeof project.favorite !== "boolean") errors.push("Project favorite must be a boolean.");
    if (!PROJECT_LIFECYCLE_STATES.includes(project.lifecycleState)) errors.push("Project lifecycleState is invalid.");
    for (const field of ["createdAt", "updatedAt"]) if (typeof project[field] !== "string" || Number.isNaN(Date.parse(project[field]))) errors.push(`Project ${field} must be a valid date string.`);
    if (!Number.isInteger(project.version) || project.version < 1) errors.push("Project version must be a positive integer.");
    if (project.color !== undefined && typeof project.color !== "string") errors.push("Project color must be a string.");
    return { valid: errors.length === 0, errors };
  }
  static assertValid(project) {
    const result = this.validate(project);
    if (!result.valid) throw new TypeError(result.errors.join(" "));
    return project;
  }
}
