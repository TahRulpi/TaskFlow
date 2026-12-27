export const TASK_STATUSES = ['todo', 'in_progress', 'done'] as const;
export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: Date;
}

/** A user as it is safe to send to clients: never includes the password hash. */
export type PublicUser = Omit<User, 'passwordHash'>;

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  createdAt: Date;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  /** ISO date, YYYY-MM-DD */
  dueDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Insights {
  total: number;
  completed: number;
  completionRate: number;
  overdue: number;
  byStatus: Record<TaskStatus, number>;
  byPriority: Record<TaskPriority, number>;
  healthScore: number;
}

export function toPublicUser(user: User): PublicUser {
  const { passwordHash: _omit, ...rest } = user;
  return rest;
}
