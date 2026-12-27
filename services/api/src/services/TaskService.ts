import { NotFoundError } from '../domain/errors.js';
import type { Task } from '../domain/types.js';
import { parse, statusFilterSchema, taskInputSchema, taskPatchSchema } from '../domain/validation.js';
import type { Reward } from '../domain/player.js';
import type { TaskRepository } from '../repositories/interfaces.js';
import type { PlayerService } from './PlayerService.js';
import type { ProjectService } from './ProjectService.js';

export class TaskService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectService,
    private readonly player?: PlayerService,
  ) {}

  async list(userId: string, projectId: string, status?: unknown): Promise<Task[]> {
    await this.projects.getOwned(userId, projectId);
    return this.tasks.listByProject(projectId, { status: parse(statusFilterSchema, status) });
  }

  async count(userId: string, projectId: string): Promise<number> {
    await this.projects.getOwned(userId, projectId);
    return this.tasks.countByProject(projectId);
  }

  async create(userId: string, projectId: string, input: unknown): Promise<Task> {
    await this.projects.getOwned(userId, projectId);
    const data = parse(taskInputSchema, input);
    return this.tasks.create({
      projectId,
      title: data.title,
      description: data.description ?? null,
      status: data.status,
      priority: data.priority,
      dueDate: data.dueDate ?? null,
    });
  }

  /**
   * Updates a task. When it moves into "done", the player earns XP and maybe
   * badges; the reward is returned alongside the task (null otherwise).
   */
  async update(userId: string, taskId: string, input: unknown): Promise<Task & { reward: Reward | null }> {
    const before = await this.getOwned(userId, taskId);
    const patch = parse(taskPatchSchema, input);
    const task = await this.tasks.update(taskId, patch);
    const justCompleted = before.status !== 'done' && task.status === 'done';
    const reward = justCompleted && this.player ? await this.player.onTaskCompleted(userId, task) : null;
    return { ...task, reward };
  }

  async remove(userId: string, taskId: string): Promise<void> {
    await this.getOwned(userId, taskId);
    await this.tasks.delete(taskId);
  }

  /** A task is visible only through a project the user owns. */
  private async getOwned(userId: string, taskId: string): Promise<Task> {
    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundError('Task');
    try {
      await this.projects.getOwned(userId, task.projectId);
    } catch {
      throw new NotFoundError('Task');
    }
    return task;
  }
}
