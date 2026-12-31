import { calculateProgress } from "./ProjectProgress.js";

export class ProjectProgressService {
  constructor({ databaseManager } = {}) {
    if (!databaseManager?.repositories?.projects || !databaseManager?.repositories?.records) throw new TypeError("A DatabaseManager instance is required.");
    this.projects = databaseManager.repositories.projects;
    this.records = databaseManager.repositories.records;
  }

  async getProgress(projectId, options = {}) {
    if (typeof projectId !== "string" || !projectId.trim()) throw new TypeError("Project id is required.");
    const [project, projects, records] = await Promise.all([this.projects.get(projectId), this.projects.getAll(), this.records.getAll()]);
    if (!project) throw new Error(`Project not found: ${projectId}`);
    return calculateProgress({ project, projects, records, ...options });
  }
}