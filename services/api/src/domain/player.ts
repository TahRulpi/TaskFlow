import type { TaskPriority } from './types.js';

/*
 * Player progression rules. Pure functions and data only: no I/O, so they are
 * trivial to unit test and are shared by every storage backend.
 */

export const XP_BY_PRIORITY: Record<TaskPriority, number> = { low: 10, medium: 25, high: 50 };

/** XP needed to go from level L to L+1 is 100 × L: Lv2 at 100, Lv3 at 300, Lv4 at 600... */
export function levelFromXp(totalXp: number) {
  let level = 1;
  let floor = 0; // total XP at which the current level started
  while (totalXp >= floor + 100 * level) {
    floor += 100 * level;
    level += 1;
  }
  return { level, xpIntoLevel: totalXp - floor, xpForNextLevel: 100 * level };
}

/** 'YYYY-MM-DD' in UTC. Days are counted in UTC so every server agrees. */
export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return utcDay(d);
}

/**
 * Streaks from the days on which at least one quest was completed.
 * The current streak stays alive until the end of the day after the last
 * active day, so a player isn't reset in the morning before they've played.
 */
export function computeStreaks(activeDays: string[], today: string) {
  const days = [...new Set(activeDays)].sort();
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const day of days) {
    run = prev !== null && addDays(prev, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = day;
  }
  const last = days.at(-1);
  const alive = last === today || last === addDays(today, -1);
  return { current: alive ? run : 0, longest };
}

export interface PlayerFacts {
  questsCompleted: number;
  epicCompleted: number;
  onTimeCompleted: number;
  currentStreak: number;
  projectsCleared: number;
}

/**
 * A badge is a rule (Strategy pattern). Adding a badge means adding one entry
 * here; nothing else in the codebase changes (Open/Closed principle).
 */
export interface BadgeRule {
  id: string;
  name: string;
  icon: string;
  description: string;
  isEarned(facts: PlayerFacts): boolean;
}

export const BADGES: BadgeRule[] = [
  {
    id: 'first-quest',
    name: 'First Quest',
    icon: '✿',
    description: 'Complete your first quest.',
    isEarned: (f) => f.questsCompleted >= 1,
  },
  {
    id: 'epic-hunter',
    name: 'Epic Hunter',
    icon: '💜',
    description: 'Complete 5 Epic quests.',
    isEarned: (f) => f.epicCompleted >= 5,
  },
  {
    id: 'perfect-project',
    name: 'Perfect Project',
    icon: '🌸',
    description: 'Clear every quest in a project of 3 or more.',
    isEarned: (f) => f.projectsCleared >= 1,
  },
  {
    id: 'never-late',
    name: 'Never Late',
    icon: '⏰',
    description: 'Complete 10 quests on or before their due date.',
    isEarned: (f) => f.onTimeCompleted >= 10,
  },
  {
    id: 'on-fire',
    name: 'On Fire',
    icon: '🔥',
    description: 'Complete a quest 7 days in a row.',
    isEarned: (f) => f.currentStreak >= 7,
  },
];

export interface BadgeView {
  id: string;
  name: string;
  icon: string;
  description: string;
  earnedAt: string | null;
}

export interface PlayerProfile {
  level: number;
  totalXp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  currentStreak: number;
  longestStreak: number;
  questsCompleted: number;
  epicCompleted: number;
  badges: BadgeView[];
  /** XP earned on each of the last 7 days (UTC), oldest first, ending today. */
  weeklyXp: { day: string; xp: number }[];
}

export interface Reward {
  xpGained: number;
  totalXp: number;
  level: number;
  leveledUp: boolean;
  newBadges: BadgeView[];
  /** Set when this quest dealt the final blow to its project's boss. */
  bossDefeated: { name: string; icon: string } | null;
}
