export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';

export const STATUSES: { key: TaskStatus; label: string; icon: string }[] = [
  { key: 'todo', label: 'Available', icon: '♡' },
  { key: 'in_progress', label: 'In progress', icon: '✦' },
  { key: 'done', label: 'Completed', icon: '✿' },
];

/** Priority shown as loot rarity. The plain priority stays in the tooltip and form. */
export const RARITY: Record<TaskPriority, { name: string; hint: string }> = {
  low: { name: 'Common', hint: 'Low priority' },
  medium: { name: 'Rare', hint: 'Medium priority' },
  high: { name: 'Epic', hint: 'High priority' },
};

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  taskCount?: number;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
}

export interface Insights {
  total: number;
  completed: number;
  completionRate: number;
  overdue: number;
  healthScore: number;
  byStatus: Record<TaskStatus, number>;
  byPriority: Record<TaskPriority, number>;
}

export interface Badge {
  id: string;
  name: string;
  icon: string;
  description: string;
  earnedAt: string | null;
}

export interface Player {
  level: number;
  totalXp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  currentStreak: number;
  longestStreak: number;
  questsCompleted: number;
  epicCompleted: number;
  badges: Badge[];
  /** Last 7 days, oldest first. */
  weeklyXp: { day: string; xp: number }[];
  coins: number;
  loadout: Loadout;
}

export interface Loadout {
  theme: string;
  frame: string;
}

export interface Boss {
  name: string;
  icon: string;
  maxHp: number;
  hp: number;
  defeated: boolean;
}

export interface ShopItem {
  id: string;
  category: 'theme' | 'frame';
  name: string;
  icon: string;
  description: string;
  price: number;
  owned: boolean;
  equipped: boolean;
}

export interface Shop {
  coins: number;
  loadout: Loadout;
  items: ShopItem[];
}

export interface QuestPlan {
  source: 'ai' | 'built-in';
  quests: { title: string; priority: TaskPriority; dueDate: string }[];
}

/** Returned by the API when a quest is completed; null if it already paid out. */
export interface Reward {
  xpGained: number;
  totalXp: number;
  level: number;
  leveledUp: boolean;
  newBadges: Badge[];
  bossDefeated: { name: string; icon: string } | null;
}
