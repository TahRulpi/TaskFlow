import { randomUUID } from 'node:crypto';
import type { Loadout, PurchaseResult } from '../../domain/shop.js';
import type { Project, Task, User } from '../../domain/types.js';
import type {
  NewTask,
  NewXpEvent,
  PlayerRepository,
  ProjectRepository,
  ShopRepository,
  TaskRepository,
  TaskUpdate,
  UserRepository,
  XpEvent,
} from '../interfaces.js';

/** In-memory repositories: used by tests and handy for running the API without a database. */

export class InMemoryUserRepository implements UserRepository {
  private users = new Map<string, User>();

  async findById(id: string) {
    return this.users.get(id) ?? null;
  }

  async findByEmail(email: string) {
    return [...this.users.values()].find((u) => u.email === email) ?? null;
  }

  async create(data: { email: string; name: string; passwordHash: string }) {
    const user: User = { id: randomUUID(), createdAt: new Date(), ...data };
    this.users.set(user.id, user);
    return user;
  }
}

export class InMemoryProjectRepository implements ProjectRepository {
  private projects = new Map<string, Project>();

  constructor(private readonly tasks?: InMemoryTaskRepository) {}

  async listByOwner(ownerId: string) {
    return [...this.projects.values()]
      .filter((p) => p.ownerId === ownerId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async findById(id: string) {
    return this.projects.get(id) ?? null;
  }

  async create(data: { ownerId: string; name: string; description: string | null }) {
    const project: Project = { id: randomUUID(), createdAt: new Date(), ...data };
    this.projects.set(project.id, project);
    return project;
  }

  async update(id: string, patch: { name?: string; description?: string | null }) {
    const existing = this.projects.get(id);
    if (!existing) throw new Error(`Project ${id} missing`);
    const updated = { ...existing, ...patch };
    this.projects.set(id, updated);
    return updated;
  }

  async delete(id: string) {
    this.projects.delete(id);
    this.tasks?.deleteByProject(id); // mirrors ON DELETE CASCADE
  }
}

export class InMemoryTaskRepository implements TaskRepository {
  private tasks = new Map<string, Task>();

  async listByProject(projectId: string, filter?: { status?: Task['status'] }) {
    return [...this.tasks.values()]
      .filter((t) => t.projectId === projectId)
      .filter((t) => !filter?.status || t.status === filter.status)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async countByProject(projectId: string) {
    return (await this.listByProject(projectId)).length;
  }

  async findById(id: string) {
    return this.tasks.get(id) ?? null;
  }

  async create(data: NewTask) {
    const now = new Date();
    const task: Task = { id: randomUUID(), createdAt: now, updatedAt: now, ...data };
    this.tasks.set(task.id, task);
    return task;
  }

  async update(id: string, patch: TaskUpdate) {
    const existing = this.tasks.get(id);
    if (!existing) throw new Error(`Task ${id} missing`);
    const updated = { ...existing, ...patch, updatedAt: new Date() };
    this.tasks.set(id, updated);
    return updated;
  }

  async delete(id: string) {
    this.tasks.delete(id);
  }

  deleteByProject(projectId: string) {
    for (const [id, task] of this.tasks) {
      if (task.projectId === projectId) this.tasks.delete(id);
    }
  }
}

export class InMemoryPlayerRepository implements PlayerRepository {
  private events: (XpEvent & { userId: string })[] = [];
  private badges = new Map<string, Map<string, Date>>();

  /** Tests can move the clock to check streaks. */
  constructor(private readonly now: () => Date = () => new Date()) {}

  async recordXp(event: NewXpEvent) {
    if (this.events.some((e) => e.taskId === event.taskId)) return false; // mirrors UNIQUE(task_id)
    this.events.push({ ...event, createdAt: this.now() });
    return true;
  }

  async listXpEvents(userId: string) {
    return this.events
      .filter((e) => e.userId === userId)
      .map(({ userId: _u, ...event }) => event);
  }

  async listBadges(userId: string) {
    return [...(this.badges.get(userId) ?? new Map<string, Date>())].map(([badgeId, earnedAt]) => ({
      badgeId,
      earnedAt,
    }));
  }

  async addBadges(userId: string, badgeIds: string[]) {
    const owned = this.badges.get(userId) ?? new Map<string, Date>();
    for (const id of badgeIds) if (!owned.has(id)) owned.set(id, this.now());
    this.badges.set(userId, owned);
  }
}

export class InMemoryShopRepository implements ShopRepository {
  private purchases = new Map<string, { itemId: string; price: number }[]>();
  private loadouts = new Map<string, Loadout>();

  constructor(private readonly player: PlayerRepository) {}

  async listPurchases(userId: string) {
    return [...(this.purchases.get(userId) ?? [])];
  }

  async purchase(userId: string, itemId: string, price: number): Promise<PurchaseResult> {
    const earned = (await this.player.listXpEvents(userId)).reduce((sum, e) => sum + e.amount, 0);
    // Everything below runs without another await, so no other request can
    // interleave between the balance check and the purchase: it is atomic.
    const owned = this.purchases.get(userId) ?? [];
    if (owned.some((p) => p.itemId === itemId)) return 'owned';
    const spent = owned.reduce((sum, p) => sum + p.price, 0);
    if (earned - spent < price) return 'insufficient';
    this.purchases.set(userId, [...owned, { itemId, price }]);
    return 'ok';
  }

  async getLoadout(userId: string) {
    return this.loadouts.get(userId) ?? null;
  }

  async setLoadout(userId: string, loadout: Loadout) {
    this.loadouts.set(userId, { ...loadout });
  }
}

export function createInMemoryRepositories(now?: () => Date) {
  const tasks = new InMemoryTaskRepository();
  const player = new InMemoryPlayerRepository(now);
  return {
    users: new InMemoryUserRepository(),
    projects: new InMemoryProjectRepository(tasks),
    tasks,
    player,
    shop: new InMemoryShopRepository(player),
  };
}
