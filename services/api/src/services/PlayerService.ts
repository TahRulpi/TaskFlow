import { bossFor } from '../domain/boss.js';
import {
  addDays,
  BADGES,
  computeStreaks,
  levelFromXp,
  utcDay,
  XP_BY_PRIORITY,
  type BadgeView,
  type PlayerFacts,
  type PlayerProfile,
  type Reward,
} from '../domain/player.js';
import type { Task } from '../domain/types.js';
import type { PlayerRepository, TaskRepository, XpEvent } from '../repositories/interfaces.js';

const MIN_TASKS_FOR_PERFECT_PROJECT = 3;

export class PlayerService {
  constructor(
    private readonly player: PlayerRepository,
    private readonly tasks: TaskRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Called by TaskService when a quest moves into "done". XP is decided here,
   * on the server, from the stored task: the client never says how much XP it
   * earned, so it can't cheat. Returns null if this quest already paid out.
   */
  async onTaskCompleted(userId: string, task: Task): Promise<Reward | null> {
    const before = levelFromXp(this.totalXp(await this.player.listXpEvents(userId)));
    const today = utcDay(this.now());
    const amount = XP_BY_PRIORITY[task.priority];

    const recorded = await this.player.recordXp({
      userId,
      taskId: task.id,
      projectId: task.projectId,
      priority: task.priority,
      onTime: task.dueDate === null || today <= task.dueDate,
      amount,
    });
    if (!recorded) return null;

    const events = await this.player.listXpEvents(userId);
    const totalXp = this.totalXp(events);
    const after = levelFromXp(totalXp);

    const projectTasks = await this.tasks.listByProject(task.projectId);
    const boss = bossFor(task.projectId, projectTasks);
    const newBadges = await this.awardBadges(userId, {
      ...this.factsFrom(events),
      projectsCleared: this.isPerfect(projectTasks) ? 1 : 0,
    });

    return {
      xpGained: amount,
      totalXp,
      level: after.level,
      leveledUp: after.level > before.level,
      newBadges,
      bossDefeated: boss.defeated ? { name: boss.name, icon: boss.icon } : null,
    };
  }

  async getProfile(userId: string): Promise<PlayerProfile> {
    const events = await this.player.listXpEvents(userId);
    const totalXp = this.totalXp(events);
    const facts = this.factsFrom(events);
    const streaks = computeStreaks(events.map((e) => utcDay(e.createdAt)), utcDay(this.now()));
    const earned = new Map((await this.player.listBadges(userId)).map((b) => [b.badgeId, b.earnedAt]));

    return {
      ...levelFromXp(totalXp),
      totalXp,
      currentStreak: streaks.current,
      longestStreak: streaks.longest,
      questsCompleted: facts.questsCompleted,
      epicCompleted: facts.epicCompleted,
      badges: BADGES.map((rule) => this.toView(rule.id, earned.get(rule.id) ?? null)),
      weeklyXp: this.weeklyXp(events),
    };
  }

  private weeklyXp(events: XpEvent[]) {
    const today = utcDay(this.now());
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    const byDay = new Map(days.map((d) => [d, 0]));
    for (const e of events) {
      const day = utcDay(e.createdAt);
      if (byDay.has(day)) byDay.set(day, byDay.get(day)! + e.amount);
    }
    return days.map((day) => ({ day, xp: byDay.get(day)! }));
  }

  private async awardBadges(userId: string, facts: PlayerFacts): Promise<BadgeView[]> {
    const owned = new Set((await this.player.listBadges(userId)).map((b) => b.badgeId));
    const unlocked = BADGES.filter((rule) => !owned.has(rule.id) && rule.isEarned(facts)).map((r) => r.id);
    if (unlocked.length === 0) return [];
    await this.player.addBadges(userId, unlocked);
    const now = this.now();
    return unlocked.map((id) => this.toView(id, now));
  }

  private isPerfect(tasks: Task[]): boolean {
    return tasks.length >= MIN_TASKS_FOR_PERFECT_PROJECT && tasks.every((t) => t.status === 'done');
  }

  private factsFrom(events: XpEvent[]): PlayerFacts {
    const streaks = computeStreaks(events.map((e) => utcDay(e.createdAt)), utcDay(this.now()));
    return {
      questsCompleted: events.length,
      epicCompleted: events.filter((e) => e.priority === 'high').length,
      onTimeCompleted: events.filter((e) => e.onTime).length,
      currentStreak: streaks.current,
      projectsCleared: 0,
    };
  }

  private totalXp(events: XpEvent[]): number {
    return events.reduce((sum, e) => sum + e.amount, 0);
  }

  private toView(id: string, earnedAt: Date | null): BadgeView {
    const rule = BADGES.find((b) => b.id === id)!;
    return {
      id: rule.id,
      name: rule.name,
      icon: rule.icon,
      description: rule.description,
      earnedAt: earnedAt ? earnedAt.toISOString() : null,
    };
  }
}
