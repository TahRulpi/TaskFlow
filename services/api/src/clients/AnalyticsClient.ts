import type { Insights, Task } from '../domain/types.js';

/** Port for the analytics microservice, so services and tests don't depend on HTTP. */
export interface AnalyticsClient {
  computeInsights(tasks: Task[]): Promise<Insights>;
}

export class HttpAnalyticsClient implements AnalyticsClient {
  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs = 2000,
  ) {}

  async computeInsights(tasks: Task[]): Promise<Insights> {
    const response = await fetch(`${this.baseUrl}/insights`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // Send only the fields the service needs: titles and descriptions stay here.
      body: JSON.stringify({
        tasks: tasks.map((t) => ({ id: t.id, status: t.status, priority: t.priority, dueDate: t.dueDate })),
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`Analytics service responded ${response.status}`);
    }
    return (await response.json()) as Insights;
  }
}
