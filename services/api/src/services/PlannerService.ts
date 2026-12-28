import { z } from 'zod';
import type { PlannedQuest, QuestPlanner } from '../clients/QuestPlanner.js';
import { addDays, utcDay } from '../domain/player.js';
import { TASK_PRIORITIES, type TaskPriority } from '../domain/types.js';
import { parse } from '../domain/validation.js';

const goalSchema = z.object({ goal: z.string().trim().min(3, 'Describe your goal in a few words').max(300) });

// AI output is untrusted input: these rules are checked on every quest,
// whatever the model returned, before anything reaches the player.
const CONTROL_CHARS = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g;
const questSchema = z.object({
  title: z
    .string()
    .transform((t) => t.replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(1).max(120)),
  priority: z.enum(TASK_PRIORITIES),
  dueInDays: z.number().int().min(0).max(60),
});
const planSchema = z.array(questSchema).min(1).max(8);

export interface SuggestedQuest {
  title: string;
  priority: TaskPriority;
  dueDate: string;
}

export interface QuestPlan {
  source: 'ai' | 'built-in';
  quests: SuggestedQuest[];
}

export class PlannerService {
  constructor(
    private readonly fallback: QuestPlanner,
    private readonly ai: QuestPlanner | null = null,
    private readonly now: () => Date = () => new Date(),
    private readonly log: (message: string) => void = console.warn,
  ) {}

  get aiEnabled(): boolean {
    return this.ai !== null;
  }

  /** Suggests quests for a goal. Never saves anything: the player picks what to add. */
  async plan(input: unknown): Promise<QuestPlan> {
    const { goal } = parse(goalSchema, input);
    if (this.ai) {
      try {
        const checked = planSchema.safeParse(await this.ai.plan(goal));
        if (checked.success) return this.toPlan('ai', checked.data);
        this.log('AI plan failed validation; using the built-in planner');
      } catch (error) {
        // Timeouts, rate limits, refusals: the feature degrades, it doesn't break.
        this.log(`AI planner unavailable (${(error as Error).message}); using the built-in planner`);
      }
    }
    return this.toPlan('built-in', planSchema.parse(await this.fallback.plan(goal)));
  }

  private toPlan(source: QuestPlan['source'], quests: PlannedQuest[]): QuestPlan {
    const today = utcDay(this.now());
    return {
      source,
      quests: quests.map((q) => ({ title: q.title, priority: q.priority, dueDate: addDays(today, q.dueInDays) })),
    };
  }
}
