import { NotFoundError } from '../domain/errors.js';
import type { Project } from '../domain/types.js';
import { parse, projectInputSchema, projectPatchSchema } from '../domain/validation.js';
import type { ProjectRepository } from '../repositories/interfaces.js';

export class ProjectService {
  constructor(private readonly projects: ProjectRepository) {}

  list(userId: string): Promise<Project[]> {
    return this.projects.listByOwner(userId);
  }

  /**
   * Loads a project the user owns. A project owned by someone else gives
   * 404, not 403, so ids of other users' projects can't be probed.
   */
  async getOwned(userId: string, projectId: string): Promise<Project> {
    const project = await this.projects.findById(projectId);
    if (!project || project.ownerId !== userId) throw new NotFoundError('Project');
    return project;
  }

  async create(userId: string, input: unknown): Promise<Project> {
    const data = parse(projectInputSchema, input);
    return this.projects.create({
      ownerId: userId,
      name: data.name,
      description: data.description ?? null,
    });
  }

  async update(userId: string, projectId: string, input: unknown): Promise<Project> {
    await this.getOwned(userId, projectId);
    const patch = parse(projectPatchSchema, input);
    return this.projects.update(projectId, patch);
  }

  async remove(userId: string, projectId: string): Promise<void> {
    await this.getOwned(userId, projectId);
    await this.projects.delete(projectId);
  }
}
