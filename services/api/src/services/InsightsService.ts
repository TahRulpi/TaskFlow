import type { AnalyticsClient } from '../clients/AnalyticsClient.js';
import type { Insights } from '../domain/types.js';
import type { TaskService } from './TaskService.js';

export class InsightsService {
  constructor(
    private readonly tasks: TaskService,
    private readonly analytics: AnalyticsClient,
    private readonly logger: Pick<Console, 'warn'> = console,
  ) {}

  /**
   * Insights come from the analytics microservice. If it is down or slow the
   * rest of the app keeps working: we return null and the UI says so
   * (graceful degradation instead of a cascading failure).
   */
  async forProject(userId: string, projectId: string): Promise<Insights | null> {
    const tasks = await this.tasks.list(userId, projectId); // also enforces ownership
    try {
      return await this.analytics.computeInsights(tasks);
    } catch (error) {
      this.logger.warn(`Analytics unavailable: ${(error as Error).message}`);
      return null;
    }
  }
}
