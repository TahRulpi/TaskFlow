import type { Loadout, PurchaseResult } from '../domain/shop.js';
import type { Project, Task, TaskPriority, TaskStatus, User } from '../domain/types.js';

/**
 * Repository interfaces (Dependency Inversion): services depend on these,
 * not on PostgreSQL. Tests plug in the in-memory versions.
 */

export interface UserRepository {
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  create(data: { email: string; name: string; passwordHash: string }): Promise<User>;
}

export interface ProjectRepository {
  listByOwner(ownerId: string): Promise<Project[]>;
  findById(id: string): Promise<Project | null>;
  create(data: { ownerId: string; name: string; description: string | null }): Promise<Project>;
  update(id: string, patch: { name?: string; description?: string | null }): Promise<Project>;
  delete(id: string): Promise<void>;
}

export interface NewTask {
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
}

export type TaskUpdate = Partial<Omit<NewTask, 'projectId'>>;

export interface XpEvent {
  taskId: string | null;
  projectId: string | null;
  priority: TaskPriority;
  onTime: boolean;
  amount: number;
  createdAt: Date;
}

export interface NewXpEvent {
  userId: string;
  taskId: string;
  projectId: string;
  priority: TaskPriority;
  onTime: boolean;
  amount: number;
}

export interface PlayerRepository {
  /** Records XP for a quest. Returns false if that quest has already paid XP. */
  recordXp(event: NewXpEvent): Promise<boolean>;
  listXpEvents(userId: string): Promise<XpEvent[]>;
  listBadges(userId: string): Promise<{ badgeId: string; earnedAt: Date }[]>;
  /** Adds badges the user doesn't have yet; already-earned ones are ignored. */
  addBadges(userId: string, badgeIds: string[]): Promise<void>;
}

export interface ShopRepository {
  listPurchases(userId: string): Promise<{ itemId: string; price: number }[]>;
  /**
   * Buys an item if the user can afford it: coins are all XP earned minus all
   * coins spent. The balance check and the purchase happen atomically, so two
   * requests at once can't spend the same coins twice.
   */
  purchase(userId: string, itemId: string, price: number): Promise<PurchaseResult>;
  getLoadout(userId: string): Promise<Loadout | null>;
  setLoadout(userId: string, loadout: Loadout): Promise<void>;
}

export interface TaskRepository {
  listByProject(projectId: string, filter?: { status?: TaskStatus }): Promise<Task[]>;
  countByProject(projectId: string): Promise<number>;
  findById(id: string): Promise<Task | null>;
  create(data: NewTask): Promise<Task>;
  update(id: string, patch: TaskUpdate): Promise<Task>;
  delete(id: string): Promise<void>;
}
