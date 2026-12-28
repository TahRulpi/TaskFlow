import { XP_BY_PRIORITY } from './player.js';
import type { Task } from './types.js';

/*
 * Boss battles. Every project is a boss; its HP is the total XP of its quests,
 * and each finished quest deals that quest's XP as damage. Derived from the
 * tasks on every read, so there is no extra state that could drift.
 */

const BOSSES = [
  { name: 'Procrastination Dragon', icon: '🐉' },
  { name: 'Deadline Hydra', icon: '🐍' },
  { name: 'Chaos Kraken', icon: '🦑' },
  { name: 'Bug Golem', icon: '🗿' },
  { name: 'Burnout Wraith', icon: '👻' },
  { name: 'Scope-Creep Slime', icon: '🦠' },
] as const;

export interface Boss {
  name: string;
  icon: string;
  maxHp: number;
  hp: number;
  defeated: boolean;
}

/** Same project, same boss: a stable pick from the project id. */
function pick(projectId: string) {
  let hash = 0;
  for (const ch of projectId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return BOSSES[hash % BOSSES.length];
}

export function bossFor(projectId: string, tasks: Pick<Task, 'priority' | 'status'>[]): Boss {
  const maxHp = tasks.reduce((sum, t) => sum + XP_BY_PRIORITY[t.priority], 0);
  const damage = tasks.filter((t) => t.status === 'done').reduce((sum, t) => sum + XP_BY_PRIORITY[t.priority], 0);
  const hp = maxHp - damage;
  return { ...pick(projectId), maxHp, hp, defeated: tasks.length > 0 && hp === 0 };
}
