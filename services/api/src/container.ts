import type { AnalyticsClient } from './clients/AnalyticsClient.js';
import type {
  PlayerRepository,
  ProjectRepository,
  TaskRepository,
  UserRepository,
} from './repositories/interfaces.js';
import { AuthService } from './services/AuthService.js';
import { InsightsService } from './services/InsightsService.js';
import { PlayerService } from './services/PlayerService.js';
import { ProjectService } from './services/ProjectService.js';
import { TaskService } from './services/TaskService.js';

export interface ContainerDeps {
  users: UserRepository;
  projects: ProjectRepository;
  tasks: TaskRepository;
  player: PlayerRepository;
  analytics: AnalyticsClient;
  jwtSecret: string;
  jwtExpiresIn?: string;
  /** Injectable clock, so tests can check day-based streaks. */
  now?: () => Date;
}

/** Composition root: the one place where concrete classes are wired together. */
export function buildContainer(deps: ContainerDeps) {
  const auth = new AuthService(deps.users, deps.jwtSecret, deps.jwtExpiresIn);
  const projects = new ProjectService(deps.projects);
  const player = new PlayerService(deps.player, deps.tasks, deps.now);
  const tasks = new TaskService(deps.tasks, projects, player);
  const insights = new InsightsService(tasks, deps.analytics);
  return { auth, projects, tasks, insights, player };
}

export type Container = ReturnType<typeof buildContainer>;
